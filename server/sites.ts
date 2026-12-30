/**
 * The sites on disk and what runs of them:
 *
 *     sites/<id>/state.json          current version, list of versions, settings (secrets sealed)
 *     sites/<id>/versions/<n>/…      the files of a version, never changed afterwards
 *     sites/<id>/data/…              what the site writes itself; stays through every version
 *     inbox/                         a ZIP dropped here is taken over; a folder only when somebody asks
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
import {
  ID,
  readManifest,
  safePath,
  type Found,
  type Manifest,
  type RunState,
  type SiteInfo,
  type Version,
} from "../shared/sites.ts";
import { record, size as sizeOf } from "./events.ts";
import { Runner } from "./runner.ts";

const MB = 1024 * 1024;
export const LIMITS = { files: 2000, unpacked: 100 * MB, zip: 50 * MB } as const;
const KEEP = 10;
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

/** How many files are new, different or gone. */
function difference(before: Files, after: Files) {
  let added = 0;
  let changed = 0;
  for (const [path, data] of after) {
    const old = before.get(path);
    if (!old) added += 1;
    else if (Buffer.compare(old, data) !== 0) changed += 1;
  }
  const removed = [...before.keys()].filter((path) => !after.has(path)).length;
  return { added, changed, removed };
}
const firstLine = (e: unknown) => (e instanceof Error ? e.message : String(e)).split("\n")[0] ?? "";

export interface SitesOptions {
  readonly folder: string;
  readonly inbox: string;
  readonly key: ServerKey;
  readonly logger: Logger;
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
  private timer: ReturnType<typeof setInterval> | null = null;
  private looking: Promise<Found[]> | null = null;
  private checking: Promise<Found[]> | null = null;
  private inboxProblem = "";

  constructor(o: SitesOptions) {
    this.o = o;
    mkdirSync(o.folder, { recursive: true });
    mkdirSync(o.inbox, { recursive: true });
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
    const next = (this.queues.get(id) ?? Promise.resolve()).then(work, work);
    this.queues.set(
      id,
      next.catch(() => {}),
    );
    return next;
  }

  /** A whole new version; the id comes from its `site.json`. The old version keeps running until the new one answers. */
  publish(
    files: Files,
    about: { from: string; note?: string; expect?: string | null },
  ): Promise<SiteInfo> {
    const source = files.get("site.json");
    if (!source) throw new SiteError("site.json is missing at the top of the files.");
    let manifest: Manifest;
    try {
      manifest = readManifest(new TextDecoder().decode(source));
    } catch (e) {
      throw new SiteError((e as Error).message);
    }
    if (about.expect && about.expect !== manifest.id)
      throw new SiteError(`site.json names the site "${manifest.id}", not "${about.expect}".`);
    let bytes = 0;
    for (const [path, data] of files) {
      if (!safePath(path)) throw new SiteError(`The file name "${path}" is not allowed.`);
      bytes += data.byteLength;
    }
    if (files.size > LIMITS.files || bytes > LIMITS.unpacked)
      throw new SiteError("Too many or too large files.");
    if (manifest.start && !files.has(manifest.start))
      throw new SiteError(`site.json starts "${manifest.start}", but that file is missing.`);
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
        await this.change(id, manifest, state, number);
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
      this.save(id, { ...state, current: number, versions: keep });
      record(this.o.logger, "info", state.current ? "published" : "site-new", {
        site: id,
        name: manifest.name,
        version: number,
        ...(state.current ? { before: state.current } : {}),
        from: about.from,
        ...(about.note ? { note: about.note } : {}),
        ...what,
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
    const files: Files = this.has(id)
      ? readFolder(this.version(id, this.state(id).current))
      : new Map();
    for (const path of remove)
      if (!files.delete(path)) throw new SiteError(`There is no file "${path}" to remove.`);
    for (const [path, data] of change) files.set(path, data);
    return this.publish(files, { ...about, expect: id });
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
      await this.change(id, manifest, state, number);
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
    return this.restart(id);
  }

  remove(id: string): Promise<void> {
    return this.inTurn(id, async () => {
      const { name } = this.manifest(id);
      this.runners.get(id)?.stop();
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
      before?.stop();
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
          record(this.o.logger, what === "crashed" ? "error" : "info", what, {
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
      next.stop();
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
    before?.stop();
    this.failed.delete(id);
    this.runners.set(id, next);
    record(this.o.logger, "info", "answers", { ...about, ms: Date.now() - since });
  }

  // Start, inbox, end ------------------------------------------------------------------------------

  async startAll(): Promise<void> {
    await Promise.all(
      this.ids().map(async (id) => {
        try {
          await this.restart(id);
        } catch (e) {
          // Why a site does not start is in the log already; this is for everything else.
          if (!(e instanceof SiteError))
            this.o.logger.error("A site did not start", { site: id, error: String(e) });
        }
      }),
    );
    const sites = this.list();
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

  /** Folders in the inbox that wait for "take over". */
  waiting(): string[] {
    return readdirSync(this.o.inbox, { withFileTypes: true })
      .filter((e) => e.isDirectory() && existsSync(join(this.o.inbox, e.name, "site.json")))
      .map((e) => e.name);
  }
  takeOver(name: string): Promise<SiteInfo> {
    if (!this.waiting().includes(name)) throw new SiteError("This folder is not there.", 404);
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
        published: count("published"),
        refused: count("refused"),
        waiting: count("folder") + count("copying"),
      });
    else record(this.o.logger, "info", "check-nothing", { sites: this.ids().length });
    return all;
  }

  /** Folders in the inbox that differ from what is online. */
  private newFolders(): Found[] {
    const found: Found[] = [];
    for (const file of this.waiting()) {
      try {
        const files = readFolder(join(this.o.inbox, file));
        const { id } = readManifest(new TextDecoder().decode(files.get("site.json")));
        if (this.has(id)) {
          const online = readFolder(this.version(id, this.state(id).current));
          const { added, changed, removed } = difference(online, files);
          if (!added && !changed && !removed) continue;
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

  /** Takes over each ZIP whose size and time did not change since the last look (it is copied completely). One look at a time. */
  checkInbox(): Promise<Found[]> {
    this.looking ??= this.look().finally(() => (this.looking = null));
    return this.looking;
  }
  private async look(): Promise<Found[]> {
    const found: Found[] = [];
    const zips = readdirSync(this.o.inbox, { withFileTypes: true })
      .filter((e) => e.isFile() && /\.zip$/iu.test(e.name) && !e.name.startsWith("."))
      .map((e) => e.name);
    for (const name of this.seen.keys()) if (!zips.includes(name)) this.seen.delete(name);
    for (const name of zips) {
      const file = join(this.o.inbox, name);
      const stat = statSync(file, { throwIfNoEntry: false });
      if (!stat) continue;
      const { size, mtimeMs } = stat;
      const mark = `${size}:${mtimeMs}`;
      if (this.seen.get(name) !== mark) {
        if (!this.seen.has(name)) record(this.o.logger, "info", "zip-found", { file: name });
        this.seen.set(name, mark);
        found.push({ what: "copying", file: name });
        continue;
      }
      this.seen.delete(name);
      let folder = "done";
      let problem = "";
      try {
        if (size > LIMITS.zip) throw new SiteError("The ZIP file is too large.");
        const files = unzip(readFileSync(file));
        record(this.o.logger, "info", "zip-loaded", {
          file: name,
          size: sizeOf(size),
          files: files.size,
        });
        const info = await this.publish(files, { from: "inbox", note: name });
        found.push({ what: "published", file: name, name: info.name, version: info.current });
      } catch (e) {
        folder = "failed";
        problem = e instanceof SiteError ? e.message : "It could not be taken over.";
        const reason = firstLine(problem);
        record(this.o.logger, "error", "refused", {
          file: name,
          reason,
          ...(e instanceof SiteError ? {} : { error: String(e) }),
        });
        found.push({ what: "refused", file: name, reason });
      }
      const target = join(this.o.inbox, folder);
      mkdirSync(target, { recursive: true });
      cpSync(file, join(target, name));
      rmSync(file);
      const why = join(target, `${name}.txt`);
      if (problem) writeFileSync(why, `${problem}\n`);
      else rmSync(join(this.o.inbox, "failed", `${name}.txt`), { force: true });
    }
    return found;
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    for (const runner of this.runners.values()) runner.stop();
    this.runners.clear();
  }
}
