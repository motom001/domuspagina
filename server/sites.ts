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
  type Manifest,
  type RunState,
  type SiteInfo,
  type Version,
} from "../shared/sites.ts";
import { Runner } from "./runner.ts";

const MB = 1024 * 1024;
export const LIMITS = { files: 2000, unpacked: 100 * MB, zip: 50 * MB } as const;
const KEEP = 10;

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

export interface SitesOptions {
  readonly folder: string;
  readonly inbox: string;
  readonly key: ServerKey;
  readonly logger: Logger;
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
      const folder = this.version(id, number);
      rmSync(folder, { recursive: true, force: true }); // left over from a start that failed
      try {
        for (const [path, data] of files) {
          const file = join(folder, path);
          mkdirSync(dirname(file), { recursive: true });
          writeFileSync(file, data);
        }
        mkdirSync(this.at(id, "data"), { recursive: true });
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
      for (const old of versions.slice(0, -KEEP))
        rmSync(this.version(id, old.number), { recursive: true, force: true });
      this.o.logger.info("A site has a new version", {
        site: id,
        version: number,
        from: about.from,
      });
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
      this.o.logger.info("A site went back", { site: id, version: number });
      return this.info(id);
    });
  }

  restart(id: string): Promise<SiteInfo> {
    return this.inTurn(id, async () => {
      const state = this.state(id);
      await this.change(id, this.manifest(id), state, state.current);
      return this.info(id);
    });
  }

  /** New values; `null` removes one, what is not named stays. */
  async configure(id: string, values: Record<string, string | null>): Promise<SiteInfo> {
    await this.inTurn(id, async () => {
      const state = this.state(id);
      const known = new Set(this.manifest(id).settings.map((s) => s.key));
      const settings = { ...state.settings };
      for (const [key, value] of Object.entries(values)) {
        if (!known.has(key)) throw new SiteError("The site has no such setting.");
        if (value === null || value === "") delete settings[key];
        else
          settings[key] = seal(this.o.key, `site:${id}:${key}`, Buffer.from(value.slice(0, 4000)));
      }
      this.save(id, { ...state, settings });
    });
    return this.restart(id);
  }

  remove(id: string): Promise<void> {
    return this.inTurn(id, async () => {
      this.state(id);
      this.runners.get(id)?.stop();
      this.runners.delete(id);
      this.logs.delete(id);
      rmSync(this.at(id), { recursive: true, force: true });
      this.o.logger.info("A site was removed", { site: id });
    });
  }

  private open(id: string, key: string, sealed: string | undefined): string {
    if (sealed === undefined) return "";
    return unseal(this.o.key, `site:${id}:${key}`, sealed).toString("utf8");
  }

  /** Starts `number` beside what runs now and switches only when it answers. */
  private async change(id: string, manifest: Manifest, state: State, number: number) {
    const before = this.runners.get(id);
    if (!manifest.start || this.missing(manifest, state).length) {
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
    const next = new Runner({ folder, start: join(folder, manifest.start), data, env }, log);
    next.note(`Version ${number} starts.`);
    try {
      await next.start();
    } catch (e) {
      next.stop();
      if (!before) this.failed.add(id);
      const tail = log.slice(-8).join("\n");
      throw new SiteError(
        `${(e as Error).message}${before ? " The version before keeps running." : ""}\n${tail}`,
      );
    }
    before?.stop();
    this.failed.delete(id);
    this.runners.set(id, next);
  }

  // Start, inbox, end ------------------------------------------------------------------------------

  async startAll(): Promise<void> {
    await Promise.all(
      this.ids().map(async (id) => {
        try {
          await this.restart(id);
        } catch (e) {
          this.o.logger.error("A site did not start", { site: id, error: String(e) });
        }
      }),
    );
  }
  /** Looks into the inbox every few seconds. */
  watch(ms = 3000): void {
    this.timer = setInterval(() => void this.checkInbox(), ms);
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
    return this.publish(readFolder(join(this.o.inbox, name)), { from: "inbox" });
  }

  /** Takes over each ZIP whose size and time did not change since the last look (it is copied completely). */
  async checkInbox(): Promise<void> {
    for (const entry of readdirSync(this.o.inbox, { withFileTypes: true })) {
      if (!entry.isFile() || !/\.zip$/iu.test(entry.name) || entry.name.startsWith(".")) continue;
      const file = join(this.o.inbox, entry.name);
      const { size, mtimeMs } = statSync(file);
      const mark = `${size}:${mtimeMs}`;
      if (this.seen.get(entry.name) !== mark) {
        this.seen.set(entry.name, mark);
        continue;
      }
      this.seen.delete(entry.name);
      let folder = "done";
      let problem = "";
      try {
        if (size > LIMITS.zip) throw new SiteError("The ZIP file is too large.");
        await this.publish(unzip(readFileSync(file)), { from: "inbox", note: entry.name });
      } catch (e) {
        folder = "failed";
        problem = e instanceof SiteError ? e.message : "It could not be taken over.";
        this.o.logger.error("A ZIP from the inbox was refused", {
          file: entry.name,
          error: String(e),
        });
      }
      const target = join(this.o.inbox, folder);
      mkdirSync(target, { recursive: true });
      cpSync(file, join(target, entry.name));
      rmSync(file);
      const why = join(target, `${entry.name}.txt`);
      if (problem) writeFileSync(why, `${problem}\n`);
      else rmSync(join(this.o.inbox, "failed", `${entry.name}.txt`), { force: true });
    }
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    for (const runner of this.runners.values()) runner.stop();
    this.runners.clear();
  }
}
