/**
 * The sites on disk and what runs of them:
 *
 *     sites/<id>/state.json          current version, list of versions, settings (secrets sealed)
 *     sites/<id>/access.json         where it is published and who may open it there
 *     sites/<id>/versions/<n>/…      the files of a version, never changed afterwards
 *     sites/<id>/data/…              what the site writes itself; stays through every version
 *     inbox/                         a ZIP dropped here goes online or waits, as chosen; a folder always waits
 */
import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { readZip } from "@basis-app/packages";
import { seal, unseal, type ServerKey } from "@basis-app/server";
import type { Logger } from "@basis-app/workbench/server";
import { EVERYONE, NEW_SITE, readAccess, type Access, type Publication } from "../shared/access.ts";
import {
  ID,
  KEEP,
  readManifest,
  safePath,
  type Found,
  type InboxMode,
  type Manifest,
  type RunState,
  type SiteInfo,
  type Version,
  type Waiting,
} from "../shared/sites.ts";
import { record, size as sizeOf } from "./events.ts";
import { Runner } from "./runner.ts";

const MB = 1024 * 1024;
export const LIMITS = { files: 2000, unpacked: 100 * MB, zip: 50 * MB } as const;
/** A ZIP that did not change for this long is copied completely. */
const SETTLE_MS = 1000;

/** Something the person or the assistant can put right; the message may be shown. */
export class SiteError extends Error {
  readonly status: number;
  constructor(message: string, status = 422) {
    super(message);
    this.status = status;
  }
}

export type Files = Map<string, Uint8Array>;

interface State {
  current: number;
  versions: Version[];
  settings: Record<string, string>;
  /** What happens with a ZIP in the inbox; missing: as chosen for all sites. */
  inbox?: InboxMode;
  /** Taken offline by a person: nobody can open it, and nothing but a person puts it online again. */
  offline?: true;
}

/** Files of a ZIP; one folder around everything (as "compress" makes it) is taken off. */
export function unzip(data: Uint8Array): Files {
  let files: Files;
  try {
    files = readZip(data, { files: LIMITS.files, unpacked: LIMITS.unpacked });
  } catch (e) {
    throw new SiteError(`The ZIP file cannot be read: ${e instanceof Error ? e.message : "?"}`);
  }
  // What macOS and Windows add by themselves.
  for (const name of files.keys())
    if (
      /(^|\/)(__MACOSX|\.DS_Store|Thumbs\.db|desktop\.ini)(\/|$)/u.test(name) ||
      name.endsWith("/")
    )
      files.delete(name);
  if (files.has("site.json")) return files;
  const tops = new Set([...files.keys()].map((name) => name.split("/")[0]));
  const [top] = tops;
  if (tops.size !== 1 || !top || !files.has(`${top}/site.json`)) return files;
  return new Map([...files].map(([name, data]) => [name.slice(top.length + 1), data]));
}

function readFolder(folder: string): Files {
  const files: Files = new Map();
  let bytes = 0;
  const walk = (at: string) => {
    for (const entry of readdirSync(at, { withFileTypes: true })) {
      const path = join(at, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.isFile()) {
        bytes += statSync(path).size;
        if (files.size >= LIMITS.files || bytes > LIMITS.unpacked)
          throw new SiteError("Too many or too large files.");
        files.set(relative(folder, path).split(sep).join("/"), readFileSync(path));
      }
    }
  };
  walk(folder);
  return files;
}

/** Which files are new, different or gone. */
function difference(before: Files, after: Files) {
  const added: string[] = [];
  const changed: string[] = [];
  for (const [path, data] of after) {
    const old = before.get(path);
    if (!old) added.push(path);
    else if (Buffer.compare(old, data) !== 0) changed.push(path);
  }
  const removed = [...before.keys()].filter((path) => !after.has(path));
  return { added, changed, removed };
}
const firstLine = (e: unknown) => (e instanceof Error ? e.message : String(e)).split("\n")[0] ?? "";

export interface SitesOptions {
  readonly folder: string;
  readonly inbox: string;
  readonly key: ServerKey;
  readonly logger: Logger;
  /** What happens with a ZIP in the inbox when its site has no choice of its own; default "publish". */
  readonly inboxMode?: () => Promise<InboxMode>;
  /** Runs what happens by itself later, so the log does not name the person who published the site. */
  readonly apart?: (work: () => void) => void;
}

export class Sites {
  private readonly o: SitesOptions;
  private readonly runners = new Map<string, Runner>();
  private readonly logs = new Map<string, string[]>();
  /** One change per site at a time. */
  private readonly queues = new Map<string, Promise<unknown>>();
  private readonly failed = new Set<string>();
  private readonly seen = new Map<string, string>();
  /** Complete ZIP files that wait for a person, by file name. */
  private readonly ready = new Map<
    string,
    { site: string; name: string; description: string; at: number }
  >();
  /** ZIP files that go online right now. */
  private readonly taking = new Set<string>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private looking: Promise<Found[]> | null = null;
  private checking: Promise<Found[]> | null = null;
  private inboxProblem = "";
  /** A backup is being put back: nothing changes meanwhile. */
  private held = false;
  /** Maintenance mode: what lies in the inbox waits there. */
  private paused = false;
  /** The inbox is left alone meanwhile. */
  private quiet = false;

  constructor(o: SitesOptions) {
    this.o = o;
    mkdirSync(o.folder, { recursive: true });
    mkdirSync(o.inbox, { recursive: true });
  }

  get folder(): string {
    return this.o.folder;
  }

  // On disk ----------------------------------------------------------------------------------------

  private at(id: string, ...rest: string[]): string {
    if (!ID.test(id)) throw new SiteError("There is no such site.", 404);
    return join(this.o.folder, id, ...rest);
  }
  private state(id: string): State {
    const path = this.at(id, "state.json");
    if (!existsSync(path)) throw new SiteError("There is no such site.", 404);
    return JSON.parse(readFileSync(path, "utf8")) as State;
  }
  private save(id: string, state: State): void {
    const path = this.at(id, "state.json");
    writeFileSync(`${path}.new`, JSON.stringify(state, null, 2), { mode: 0o600 });
    renameSync(`${path}.new`, path);
  }
  private version(id: string, number: number): string {
    return this.at(id, "versions", String(number));
  }
  manifest(id: string): Manifest {
    return readManifest(
      readFileSync(join(this.version(id, this.state(id).current), "site.json"), "utf8"),
    );
  }
  /** The folder of the files served as they are. */
  publicFolder(id: string): string {
    return join(this.version(id, this.state(id).current), this.manifest(id).files);
  }
  ids(): string[] {
    return readdirSync(this.o.folder)
      .filter((id) => ID.test(id) && existsSync(join(this.o.folder, id, "state.json")))
      .sort();
  }
  has(id: string): boolean {
    return ID.test(id) && existsSync(this.at(id, "state.json"));
  }

  /**
   * Where the site is published and who may open it there. In a file of its own, so a change holds at once, also while a new version starts, and
   * ends with the site. A file that cannot be read opens the site to nobody.
   */
  access(id: string): Access {
    const path = this.at(id, "access.json");
    // Releases up to 0.9 wrote none as long as nobody had decided: open to everyone with an account.
    if (!existsSync(path)) return readAccess({ roles: [EVERYONE] });
    try {
      return readAccess(JSON.parse(readFileSync(path, "utf8")));
    } catch {
      return readAccess(null);
    }
  }
  setAccess(id: string, change: (access: Access) => Access): void {
    this.state(id);
    this.saveAccess(id, change(this.access(id)));
  }
  private saveAccess(id: string, access: Access): void {
    const path = this.at(id, "access.json");
    writeFileSync(`${path}.new`, JSON.stringify(access, null, 2), { mode: 0o600 });
    renameSync(`${path}.new`, path);
  }
  /** A role is gone: no site names it any more. */
  forgetRole(role: string): void {
    for (const id of this.ids()) {
      const { internal, external } = this.access(id);
      if (![internal, external].some((at) => at.roles.includes(role))) continue;
      const without = (at: Publication) => ({ ...at, roles: at.roles.filter((r) => r !== role) });
      this.saveAccess(id, { internal: without(internal), external: without(external) });
    }
  }

  // Reading ------------------------------------------------------------------------------------------

  info(id: string): SiteInfo {
    const state = this.state(id);
    const manifest = this.manifest(id);
    return {
      id,
      name: manifest.name,
      description: manifest.description,
      state: this.runState(id, manifest, state),
      current: state.current,
      inbox: state.inbox ?? null,
      access: this.access(id),
      versions: [...state.versions].sort((a, b) => b.number - a.number),
      settings: manifest.settings.map((s) => ({
        ...s,
        set: state.settings[s.key] !== undefined,
        value: s.secret ? "" : this.open(id, s.key, state.settings[s.key]),
      })),
    };
  }
  list(): SiteInfo[] {
    return this.ids().map((id) => this.info(id));
  }
  private runState(id: string, manifest: Manifest, state: State): RunState {
    if (state.offline) return "offline";
    if (!manifest.start) return "files";
    if (this.missing(manifest, state).length) return "needs-settings";
    return this.runners.get(id)?.state ?? (this.failed.has(id) ? "failed" : "stopped");
  }
  private missing(manifest: Manifest, state: State): string[] {
    return manifest.settings
      .filter((s) => s.required && state.settings[s.key] === undefined)
      .map((s) => s.name);
  }
  files(id: string): { path: string; bytes: number }[] {
    const folder = this.version(id, this.state(id).current);
    return [...readFolder(folder)]
      .map(([path, data]) => ({ path, bytes: data.byteLength }))
      .sort((a, b) => a.path.localeCompare(b.path));
  }
  read(id: string, path: string): Uint8Array {
    const file = join(this.version(id, this.state(id).current), path);
    if (!safePath(path) || !existsSync(file) || !lstatSync(file).isFile())
      throw new SiteError("There is no such file.", 404);
    return readFileSync(file);
  }
  log(id: string): readonly string[] {
    this.state(id);
    return this.logs.get(id) ?? [];
  }
  /** Port of the running site, or null. */
  port(id: string): number | null {
    const runner = this.runners.get(id);
    return runner?.state === "running" ? runner.port : null;
  }

  // Changing -----------------------------------------------------------------------------------------

  private inTurn<T>(id: string, work: () => Promise<T>): Promise<T> {
    if (this.held)
      return Promise.reject(
        new SiteError("A backup is being restored. Please try again in a moment.", 503),
      );
    const next = (this.queues.get(id) ?? Promise.resolve()).then(work, work);
    this.queues.set(
      id,
      next.catch(() => {}),
    );
    return next;
  }

  /** What can be said about the files before anything is stored; throws what is wrong with them. */
  private inspect(files: Files, expect?: string | null): { manifest: Manifest; bytes: number } {
    const source = files.get("site.json");
    if (!source) throw new SiteError("site.json is missing at the top of the files.");
    let manifest: Manifest;
    try {
      manifest = readManifest(new TextDecoder().decode(source));
    } catch (e) {
      throw new SiteError((e as Error).message);
    }
    if (expect && expect !== manifest.id)
      throw new SiteError(`site.json names the site "${manifest.id}", not "${expect}".`);
    let bytes = 0;
    for (const [path, data] of files) {
      if (!safePath(path)) throw new SiteError(`The file name "${path}" is not allowed.`);
      bytes += data.byteLength;
    }
    if (files.size > LIMITS.files || bytes > LIMITS.unpacked)
      throw new SiteError("Too many or too large files.");
    if (manifest.start && !files.has(manifest.start))
      throw new SiteError(`site.json starts "${manifest.start}", but that file is missing.`);
    return { manifest, bytes };
  }

  /** A whole new version; the id comes from its `site.json`. The old version keeps running until the new one answers. */
  async publish(
    files: Files,
    about: { from: string; note?: string; expect?: string | null },
  ): Promise<SiteInfo> {
    const { manifest, bytes } = this.inspect(files, about.expect);
    return this.inTurn(manifest.id, async () => {
      const { id } = manifest;
      const state: State = this.has(id)
        ? this.state(id)
        : { current: 0, versions: [], settings: {} };
      const number = Math.max(0, ...state.versions.map((v) => v.number)) + 1;
      const what = difference(
        state.current ? readFolder(this.version(id, state.current)) : new Map(),
        files,
      );
      const folder = this.version(id, number);
      rmSync(folder, { recursive: true, force: true }); // left over from a start that failed
      try {
        for (const [path, data] of files) {
          const file = join(folder, path);
          mkdirSync(dirname(file), { recursive: true });
          writeFileSync(file, data);
        }
        mkdirSync(this.at(id, "data"), { recursive: true });
        record(this.o.logger, "info", "unpacked", {
          site: id,
          name: manifest.name,
          version: number,
          files: files.size,
          size: sizeOf(bytes),
        });
        if (!state.offline) await this.change(id, manifest, state, number);
      } catch (e) {
        rmSync(folder, { recursive: true, force: true });
        if (!state.current) rmSync(this.at(id), { recursive: true, force: true });
        throw e;
      }
      const versions = [
        ...state.versions,
        {
          number,
          at: Date.now(),
          from: about.from,
          note: (about.note ?? "").trim().slice(0, 200),
          files: files.size,
          bytes,
        },
      ];
      const keep = versions.slice(-KEEP);
      // Before the state: without it there is no site yet, so a new one is never there with the access of an old one.
      if (!state.current) this.saveAccess(id, NEW_SITE);
      this.save(id, { ...state, current: number, versions: keep });
      const event = state.offline ? "version-stored" : state.current ? "published" : "site-new";
      record(this.o.logger, "info", event, {
        site: id,
        name: manifest.name,
        version: number,
        ...(state.current ? { before: state.current } : {}),
        from: about.from,
        ...(about.note ? { note: about.note } : {}),
        added: what.added.length,
        changed: what.changed.length,
        removed: what.removed.length,
      });
      for (const old of versions.slice(0, -KEEP)) {
        rmSync(this.version(id, old.number), { recursive: true, force: true });
        record(this.o.logger, "info", "version-cleared", {
          site: id,
          name: manifest.name,
          version: old.number,
          keep: KEEP,
        });
      }
      return this.info(id);
    });
  }

  /** Some files changed, added or removed; everything else stays. */
  async patch(
    id: string,
    change: Files,
    remove: readonly string[],
    about: { from: string; note?: string },
  ): Promise<SiteInfo> {
    return this.publish(this.patched(id, change, remove).files, { ...about, expect: id });
  }
  private patched(id: string, change: Files, remove: readonly string[]) {
    const before: Files = this.has(id)
      ? readFolder(this.version(id, this.state(id).current))
      : new Map();
    const files: Files = new Map(before);
    for (const path of remove)
      if (!files.delete(path)) throw new SiteError(`There is no file "${path}" to remove.`);
    for (const [path, data] of change) files.set(path, data);
    return { before, files };
  }
  /** What `patch` would do, without doing it; throws what `patch` would refuse before it starts anything. */
  foresee(id: string, change: Files, remove: readonly string[]) {
    const { before, files } = this.patched(id, change, remove);
    const { manifest } = this.inspect(files, id);
    return { name: manifest.name, isNew: !this.has(id), ...difference(before, files) };
  }

  /** Back to a version that is still there. */
  goBack(id: string, number: number): Promise<SiteInfo> {
    return this.inTurn(id, async () => {
      const state = this.state(id);
      if (!state.versions.some((v) => v.number === number))
        throw new SiteError("This version is no longer there.", 404);
      const manifest = readManifest(
        readFileSync(join(this.version(id, number), "site.json"), "utf8"),
      );
      if (!state.offline) await this.change(id, manifest, state, number);
      this.save(id, { ...state, current: number });
      record(this.o.logger, "info", "went-back", {
        site: id,
        name: manifest.name,
        version: number,
        before: state.current,
      });
      return this.info(id);
    });
  }

  restart(id: string): Promise<SiteInfo> {
    return this.inTurn(id, async () => {
      const state = this.state(id);
      if (state.offline)
        throw new SiteError("The site is offline. Only a person can put it online again.", 409);
      const manifest = this.manifest(id);
      await this.change(id, manifest, state, state.current);
      record(this.o.logger, "info", "restarted", {
        site: id,
        name: manifest.name,
        version: state.current,
      });
      return this.info(id);
    });
  }

  /** New values; `null` removes one, what is not named stays. */
  async configure(id: string, values: Record<string, string | null>): Promise<SiteInfo> {
    await this.inTurn(id, async () => {
      const state = this.state(id);
      const manifest = this.manifest(id);
      const known = new Set(manifest.settings.map((s) => s.key));
      const settings = { ...state.settings };
      for (const [key, value] of Object.entries(values)) {
        if (!known.has(key)) throw new SiteError("The site has no such setting.");
        if (value === null || value === "") delete settings[key];
        else
          settings[key] = seal(this.o.key, `site:${id}:${key}`, Buffer.from(value.slice(0, 4000)));
      }
      this.save(id, { ...state, settings });
      // Only which ones, never a value.
      record(this.o.logger, "info", "settings-saved", {
        site: id,
        name: manifest.name,
        settings: Object.keys(values),
      });
    });
    return this.offline(id) ? this.info(id) : this.restart(id);
  }

  /** Did a person take it offline? */
  offline(id: string): boolean {
    return this.state(id).offline === true;
  }
  /**
   * Offline: the server of the site stops and its address answers nobody; versions, data, settings and rights
   * stay. Online: the current version starts; if it does not, the site stays offline.
   */
  setOffline(id: string, offline: boolean): Promise<SiteInfo> {
    return this.inTurn(id, async () => {
      const { offline: was, ...state } = this.state(id);
      if (offline === (was === true)) return this.info(id);
      const manifest = this.manifest(id);
      if (offline) {
        this.save(id, { ...state, offline });
        void this.runners.get(id)?.stop();
        this.runners.delete(id);
        this.failed.delete(id);
      } else {
        await this.change(id, manifest, state, state.current);
        this.save(id, state);
      }
      record(this.o.logger, "info", offline ? "went-offline" : "went-online", {
        site: id,
        name: manifest.name,
        version: state.current,
      });
      return this.info(id);
    });
  }

  /** What happens with a ZIP of this site in the inbox; `null`: as chosen for all sites. */
  setInbox(id: string, mode: InboxMode | null): Promise<SiteInfo> {
    return this.inTurn(id, async () => {
      const { inbox: _, ...state } = this.state(id);
      this.save(id, mode ? { ...state, inbox: mode } : state);
      record(this.o.logger, "info", `site-inbox-${mode ?? "default"}`, {
        site: id,
        name: this.manifest(id).name,
      });
      return this.info(id);
    });
  }
  private async modeOf(id: string): Promise<InboxMode> {
    return (this.has(id) && this.state(id).inbox) || ((await this.o.inboxMode?.()) ?? "publish");
  }

  remove(id: string): Promise<void> {
    return this.inTurn(id, async () => {
      const { name } = this.manifest(id);
      void this.runners.get(id)?.stop();
      this.runners.delete(id);
      this.logs.delete(id);
      rmSync(this.at(id), { recursive: true, force: true });
      record(this.o.logger, "info", "site-removed", { site: id, name });
    });
  }

  private open(id: string, key: string, sealed: string | undefined): string {
    if (sealed === undefined) return "";
    return unseal(this.o.key, `site:${id}:${key}`, sealed).toString("utf8");
  }

  /** Starts `number` beside what runs now and switches only when it answers. */
  private async change(id: string, manifest: Manifest, state: State, number: number) {
    const before = this.runners.get(id);
    const about = { site: id, name: manifest.name, version: number };
    const missing = this.missing(manifest, state);
    if (!manifest.start || missing.length) {
      if (manifest.start)
        record(this.o.logger, "warn", "settings-missing", {
          ...about,
          missing: missing.join(", "),
        });
      void before?.stop();
      this.runners.delete(id);
      return;
    }
    const log = this.logs.get(id) ?? [];
    this.logs.set(id, log);
    const folder = this.version(id, number);
    const env: Record<string, string> = {};
    for (const s of manifest.settings)
      if (state.settings[s.key] !== undefined)
        env[s.key] = this.open(id, s.key, state.settings[s.key]);
    const data = this.at(id, "data");
    mkdirSync(data, { recursive: true });
    const next = new Runner(
      { folder, start: join(folder, manifest.start), data, env },
      log,
      (what, reason) =>
        (this.o.apart ?? ((work) => work()))(() =>
          record(this.o.logger, what === "recovered" ? "info" : "error", what, {
            ...about,
            ...(reason ? { reason } : {}),
          }),
        ),
    );
    const since = Date.now();
    next.note(`Version ${number} starts.`);
    try {
      await next.start();
    } catch (e) {
      void next.stop();
      if (!before) this.failed.add(id);
      record(this.o.logger, "error", before ? "start-failed-old-stays" : "start-failed", {
        ...about,
        reason: firstLine(e),
      });
      const tail = log.slice(-8).join("\n");
      throw new SiteError(
        `${(e as Error).message}${before ? " The version before keeps running." : ""}\n${tail}`,
      );
    }
    void before?.stop();
    this.failed.delete(id);
    this.runners.set(id, next);
    record(this.o.logger, "info", "answers", { ...about, ms: Date.now() - since });
  }

  // Start, inbox, end ------------------------------------------------------------------------------

  async startAll(): Promise<void> {
    await Promise.all(
      this.ids().map(async (id) => {
        try {
          if (this.offline(id)) return;
          await this.restart(id);
        } catch (e) {
          // Why a site does not start is in the log already; this is for everything else.
          if (!(e instanceof SiteError))
            this.o.logger.error("A site did not start", { site: id, error: String(e) });
        }
      }),
    );
    const sites = this.list().filter((s) => s.state !== "offline");
    const ready = sites.filter((s) => s.state === "files" || s.state === "running").length;
    record(this.o.logger, ready < sites.length ? "warn" : "info", "started", {
      ready,
      sites: sites.length,
    });
  }
  /** Looks into the inbox every few seconds. */
  watch(ms = 3000): void {
    this.timer = setInterval(() => {
      if (this.checking) return;
      this.checkInbox().then(
        () => (this.inboxProblem = ""),
        (e: unknown) => {
          // Once, not every few seconds.
          if (this.inboxProblem === String(e)) return;
          this.inboxProblem = String(e);
          record(this.o.logger, "error", "inbox-failed", { error: String(e) });
        },
      );
    }, ms);
    this.timer.unref();
  }

  /** Folders in the inbox; they always wait for a person. */
  private folders(): string[] {
    return readdirSync(this.o.inbox, { withFileTypes: true })
      .filter((e) => e.isDirectory() && existsSync(join(this.o.inbox, e.name, "site.json")))
      .map((e) => e.name);
  }
  /** What waits in the inbox for a person: complete ZIP files, the oldest first, and folders. */
  waiting(): Waiting[] {
    const zips = [...this.ready]
      .filter(([file]) => !this.taking.has(file) && existsSync(join(this.o.inbox, file)))
      .map(([file, about]) => ({ kind: "zip" as const, file, ...about }))
      .sort((a, b) => a.at - b.at);
    return [...zips, ...this.folders().map((file) => ({ kind: "folder" as const, file }))];
  }
  async takeOver(name: string): Promise<SiteInfo> {
    const zip = this.ready.get(name);
    if (zip) {
      // Only what the person has seen: a file copied over it since then is looked at again first.
      if (this.markOf(name)?.mark !== this.seen.get(name))
        throw new SiteError("This file has just changed. Please look again in a moment.", 409);
      const { error } = await this.take(name);
      if (error) throw error;
      return this.info(zip.site);
    }
    if (!this.folders().includes(name)) throw new SiteError("This is no longer there.", 404);
    record(this.o.logger, "info", "folder-taken", { file: name });
    return this.publish(readFolder(join(this.o.inbox, name)), { from: "inbox", note: name });
  }

  /**
   * What a person starts with "look for new versions": looks at once, waits for a ZIP that has just arrived
   * and says what it found. It always leaves an entry in the log, also when there was nothing.
   */
  check(): Promise<Found[]> {
    this.checking ??= this.checkNow().finally(() => (this.checking = null));
    return this.checking;
  }
  private async checkNow(): Promise<Found[]> {
    record(this.o.logger, "info", "check");
    // What the look that runs by itself is just taking over counts too.
    const found = this.looking ? await this.looking : [];
    found.push(...(await this.checkInbox()));
    if (found.some((f) => f.what === "copying")) {
      await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
      found.push(...(await this.checkInbox()));
    }
    // A file seen twice counts with what happened last.
    const last = new Map([...found, ...this.newFolders()].map((f) => [f.file, f]));
    const all = [...last.values()];
    const count = (what: Found["what"]) => all.filter((f) => f.what === what).length;
    if (all.length)
      record(this.o.logger, "info", "check-found", {
        taken: count("published") + count("stored"),
        refused: count("refused"),
        waiting: count("waiting") + count("folder") + count("copying"),
      });
    else record(this.o.logger, "info", "check-nothing", { sites: this.ids().length });
    return all;
  }

  /** Folders in the inbox that differ from what is online. */
  private newFolders(): Found[] {
    const found: Found[] = [];
    for (const file of this.folders()) {
      try {
        const files = readFolder(join(this.o.inbox, file));
        const { id } = readManifest(new TextDecoder().decode(files.get("site.json")));
        if (this.has(id)) {
          const online = readFolder(this.version(id, this.state(id).current));
          const { added, changed, removed } = difference(online, files);
          if (!added.length && !changed.length && !removed.length) continue;
        }
        record(this.o.logger, "info", "folder-found", { file });
        found.push({ what: "folder", file });
      } catch (e) {
        const reason = firstLine(e);
        record(this.o.logger, "warn", "refused", { file, reason });
        found.push({ what: "refused", file, reason });
      }
    }
    return found;
  }

  /**
   * Looks at each ZIP whose size and time did not change since the last look (it is copied completely): it goes
   * online or waits, as chosen for its site. One look at a time.
   */
  checkInbox(): Promise<Found[]> {
    this.looking ??= this.look().finally(() => (this.looking = null));
    return this.looking;
  }
  private markOf(name: string) {
    const stat = statSync(join(this.o.inbox, name), { throwIfNoEntry: false });
    return stat && { size: stat.size, at: stat.mtimeMs, mark: `${stat.size}:${stat.mtimeMs}` };
  }
  private async look(): Promise<Found[]> {
    const found: Found[] = [];
    if (this.quiet || this.paused) return found;
    // The oldest first, so that the newest of several files for one site is online in the end.
    const zips = readdirSync(this.o.inbox, { withFileTypes: true })
      .filter((e) => e.isFile() && /\.zip$/iu.test(e.name) && !e.name.startsWith("."))
      .map((e) => ({ name: e.name, at: this.markOf(e.name)?.at ?? 0 }))
      .sort((a, b) => a.at - b.at || a.name.localeCompare(b.name, "en", { numeric: true }))
      .map((e) => e.name);
    for (const known of [this.seen, this.ready])
      for (const name of known.keys()) if (!zips.includes(name)) known.delete(name);
    for (const name of zips) {
      if (this.quiet) break;
      const now = this.markOf(name);
      if (!now || this.taking.has(name)) continue;
      if (this.seen.get(name) !== now.mark) {
        if (!this.seen.has(name)) record(this.o.logger, "info", "zip-found", { file: name });
        this.seen.set(name, now.mark);
        this.ready.delete(name);
        found.push({ what: "copying", file: name });
        continue;
      }
      let files: Files | undefined;
      let about = this.ready.get(name);
      if (!about) {
        try {
          files = this.load(name);
          const { manifest } = this.inspect(files);
          about = {
            site: manifest.id,
            name: manifest.name,
            description: manifest.description,
            at: now.at,
          };
        } catch (e) {
          found.push(this.refuse(name, e).found);
          continue;
        }
      }
      if ((await this.modeOf(about.site)) === "ask") {
        if (!this.ready.has(name)) {
          this.ready.set(name, about);
          record(this.o.logger, "info", "zip-waiting", {
            site: about.site,
            name: about.name,
            file: name,
          });
        }
        found.push({ what: "waiting", file: name, name: about.name });
        continue;
      }
      if (this.taking.has(name) || !existsSync(join(this.o.inbox, name))) continue;
      found.push((await this.take(name, files)).found);
    }
    return found;
  }

  private load(name: string): Files {
    const data = readFileSync(join(this.o.inbox, name));
    if (data.byteLength > LIMITS.zip) throw new SiteError("The ZIP file is too large.");
    const files = unzip(data);
    record(this.o.logger, "info", "zip-loaded", {
      file: name,
      size: sizeOf(data.byteLength),
      files: files.size,
    });
    return files;
  }
  /** Puts a ZIP of the inbox online and moves it to `done`, or to `failed` with the reason. */
  private async take(name: string, files?: Files): Promise<{ found: Found; error?: SiteError }> {
    if (this.taking.has(name)) {
      const error = new SiteError("This file is being put online already.", 409);
      return { found: { what: "copying", file: name }, error };
    }
    this.taking.add(name);
    try {
      const info = await this.publish(files ?? this.load(name), { from: "inbox", note: name });
      this.moveTo("done", name);
      rmSync(join(this.o.inbox, "failed", `${name}.txt`), { force: true });
      return {
        found: {
          what: info.state === "offline" ? "stored" : "published",
          file: name,
          name: info.name,
          version: info.current,
        },
      };
    } catch (e) {
      return this.refuse(name, e);
    } finally {
      this.taking.delete(name);
    }
  }
  private refuse(name: string, e: unknown): { found: Found; error: SiteError } {
    const error = e instanceof SiteError ? e : new SiteError("It could not be taken over.");
    const reason = firstLine(error);
    record(this.o.logger, "error", "refused", {
      file: name,
      reason,
      ...(e instanceof SiteError ? {} : { error: String(e) }),
    });
    writeFileSync(join(this.moveTo("failed", name), `${name}.txt`), `${error.message}\n`);
    return { found: { what: "refused", file: name, reason }, error };
  }
  private moveTo(folder: "done" | "failed", name: string): string {
    const target = join(this.o.inbox, folder);
    mkdirSync(target, { recursive: true });
    cpSync(join(this.o.inbox, name), join(target, name));
    rmSync(join(this.o.inbox, name));
    this.seen.delete(name);
    this.ready.delete(name);
    return target;
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    void this.halt();
  }

  /** While paused nothing is taken over from the inbox by itself. */
  pauseInbox(paused: boolean): void {
    this.paused = paused;
  }

  // Backup -------------------------------------------------------------------------------------------

  /** From now on nothing changes the sites; resolves once running changes are through. */
  async hold(): Promise<void> {
    this.quiet = true;
    await this.looking;
    this.held = true;
    await Promise.all(this.queues.values());
  }
  release(): void {
    this.held = false;
    this.quiet = false;
  }
  /** Ends the server of every site; resolves once the processes are gone. */
  async halt(): Promise<void> {
    const runners = [...this.runners.values()];
    this.runners.clear();
    await Promise.all(runners.map((runner) => runner.stop()));
  }

  /** The sealed settings of all sites, for a restore with another key. */
  sealed(): { ref: string; purpose: string; value: string; title: string }[] {
    return this.ids().flatMap((id) =>
      Object.entries(this.state(id).settings).map(([key, value]) => ({
        ref: `${id}:${key}`,
        purpose: `site:${id}:${key}`,
        value,
        title: id,
      })),
    );
  }
  reseal(values: readonly { ref: string; before: string; value: string }[]): void {
    for (const { ref, before, value } of values) {
      const [id = "", ...rest] = ref.split(":");
      const key = rest.join(":");
      const state = this.state(id);
      if (state.settings[key] === before)
        this.save(id, { ...state, settings: { ...state.settings, [key]: value } });
    }
  }
}
