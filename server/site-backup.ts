/**
 * The sites as a part of the backup: settings, rights, versions and what each site has saved. Files are read as they
 * are, but a SQLite database of a running site is copied through SQLite, because a plain copy of it can be useless.
 * It is known by its first bytes, not by its name.
 */
import { chmod, mkdir, open, readFile, readdir, rename, rm, stat } from "node:fs/promises";
import { dirname, join } from "node:path";
import { DatabaseSync, backup } from "node:sqlite";
import { folderSource, type BackupItem, type BackupSource } from "@basis-app/server";
import { ID, readManifest } from "../shared/sites.ts";
import type { Sites } from "./sites.ts";

const SQLITE = Buffer.from("SQLite format 3\0");
const COMPANIONS = ["-wal", "-shm", "-journal"] as const;
/** So many pages at once that the copy is one step. */
const ALL_PAGES = 1_000_000_000;
const OWN = ["state.json", "access.json"] as const;

/** Paths in a backup must not hold "..", but a file may be called "a..txt". */
const encode = (path: string) => path.replaceAll("%", "%25").replaceAll("..", "%2E%2E");
const decode = (path: string) => path.replaceAll("%2E", ".").replaceAll("%25", "%");
const gone = (e: unknown) => (e as NodeJS.ErrnoException).code === "ENOENT";

async function* walk(folder: string, at = ""): AsyncGenerator<string> {
  const entries = await readdir(join(folder, at), { withFileTypes: true }).catch((e: unknown) => {
    if (gone(e)) return [];
    throw e;
  });
  for (const entry of entries) {
    const path = at ? `${at}/${entry.name}` : entry.name;
    if (entry.isDirectory()) yield* walk(folder, path);
    else if (entry.isFile()) yield path;
  }
}

async function isSqlite(path: string): Promise<boolean> {
  const file = await open(path, "r").catch((e: unknown) => {
    if (gone(e)) return null;
    throw e;
  });
  if (!file) return false;
  try {
    const { buffer, bytesRead } = await file.read(Buffer.alloc(16), 0, 16, 0);
    return bytesRead === 16 && buffer.equals(SQLITE);
  } finally {
    await file.close();
  }
}

const openDatabase = (path: string) => {
  const db = new DatabaseSync(path, { readOnly: true, timeout: 2000 });
  // What is in there comes from a site: its views and triggers get no trust.
  db.exec("PRAGMA trusted_schema = OFF");
  return db;
};
function check(path: string): string {
  const db = openDatabase(path);
  try {
    return String(Object.values(db.prepare("PRAGMA quick_check(1)").get() ?? {})[0]);
  } finally {
    db.close();
  }
}

/** A consistent copy while the site goes on writing. */
async function copyDatabase(from: string, to: string): Promise<void> {
  const db = openDatabase(from);
  try {
    // A read of its own first: it holds this state, and a database locked for good fails here instead of waiting forever.
    db.exec("BEGIN");
    db.prepare("SELECT count(*) FROM sqlite_schema").get();
    await backup(db, to, { rate: ALL_PAGES });
  } finally {
    db.close();
  }
  const found = check(to);
  if (found !== "ok") throw new Error(found);
}

interface Entry {
  readonly path: string;
  readonly full: string;
  /** Copied through SQLite. */
  readonly database?: true;
}

export function siteSource(options: {
  readonly folder: string;
  readonly sites: Pick<Sites, "ids" | "halt">;
  /** The database of a site could not be copied through SQLite; its files are in the backup as they are. */
  readonly onPlainCopy?: (site: string, file: string, reason: string) => void;
  /** The site was removed while the backup ran, or its version in use is not complete. */
  readonly onLeftOut?: (site: string) => void;
  /** The restored sites are in place for good. */
  readonly onRestored?: () => void;
}): BackupSource {
  const { folder, sites } = options;
  const files = folderSource({ name: "sites", path: folder });

  return {
    name: "sites",
    path: folder,
    async size() {
      let bytes = 0;
      for (const id of sites.ids())
        for await (const path of walk(join(folder, id)))
          bytes += (await stat(join(folder, id, path)).catch(() => null))?.size ?? 0;
      return bytes;
    },

    async dump({ tempDir }) {
      const temp = join(tempDir, "sites");
      await rm(temp, { recursive: true, force: true });
      await mkdir(temp, { recursive: true, mode: 0o700 });
      const counts = { sites: 0, databases: 0 };
      const plan: { id: string; own: Map<string, Buffer>; entries: Entry[] }[] = [];
      for (const id of sites.ids()) {
        const at = join(folder, id);
        // First what names the versions, then the files: a version published meanwhile is only extra.
        const own = new Map<string, Buffer>();
        for (const name of OWN) {
          const data = await readFile(join(at, name)).catch((e: unknown) => {
            if (gone(e)) return null;
            throw e;
          });
          if (data) own.set(name, data);
        }
        if (!own.has("state.json")) continue;
        const paths: string[] = [];
        for await (const path of walk(at)) paths.push(path);
        const copied = new Set<string>();
        const entries: Entry[] = [];
        for (const path of paths) {
          if (!path.startsWith("data/") || !(await isSqlite(join(at, path)))) continue;
          const full = join(temp, String(counts.databases));
          try {
            await copyDatabase(join(at, path), full);
          } catch (e) {
            await rm(full, { force: true });
            options.onPlainCopy?.(id, path, e instanceof Error ? e.message : String(e));
            continue;
          }
          counts.databases += 1;
          entries.push({ path, full, database: true });
          for (const end of ["", ...COMPANIONS]) copied.add(path + end);
        }
        for (const path of paths)
          if (!copied.has(path) && !(OWN as readonly string[]).includes(path))
            entries.push({ path, full: join(at, path) });
        plan.push({ id, own, entries });
        counts.sites += 1;
      }

      async function* items(): AsyncGenerator<BackupItem> {
        for (const { id, own, entries } of plan) {
          // A version counts only when it is complete; one may be cleared away while the backup runs.
          const complete = new Set<string>();
          const damaged = new Set<string>();
          for (const { path, full, database } of entries) {
            const [, version, name] = /^versions\/(\d+)\/(.+)$/u.exec(path) ?? [];
            const file = await open(full, "r").catch((e: unknown) => {
              if (gone(e)) return null;
              throw e;
            });
            if (!file) {
              if (version) damaged.add(version);
              continue;
            }
            if (version && name === "site.json") complete.add(version);
            const { size } = await file.stat();
            yield {
              path: encode(`${id}/${path}`),
              size,
              ...(database ? { facts: { database: true } } : {}),
              data: file.createReadStream() as AsyncIterable<Buffer>,
            };
          }
          const state = JSON.parse(own.get("state.json")!.toString("utf8")) as {
            current: number;
            versions: { number: number }[];
          };
          const whole = (n: number) => complete.has(String(n)) && !damaged.has(String(n));
          if (!whole(state.current)) {
            counts.sites -= 1;
            options.onLeftOut?.(id);
            continue;
          }
          state.versions = state.versions.filter((v) => whole(v.number));
          own.set("state.json", Buffer.from(JSON.stringify(state, null, 2)));
          for (const [name, data] of own) yield { path: `${id}/${name}`, size: data.length, data };
        }
      }
      return {
        info: {},
        counts,
        items: items(),
        release: () => rm(temp, { recursive: true, force: true }),
      };
    },

    async verify(staged) {
      for (const [path, { database }] of Object.entries(staged.facts)) {
        if (!database) continue;
        const file = join(staged.dir, path);
        const found = check(file);
        // Opening a copy in WAL mode may leave these beside it.
        for (const end of ["-wal", "-shm"]) await rm(file + end, { force: true });
        if (found !== "ok") throw new Error(`${path}: ${found}`);
      }
      let sites = 0;
      for (const id of await readdir(staged.dir)) {
        const at = join(staged.dir, id);
        const state = await readFile(join(at, "state.json"), "utf8").catch(() => null);
        if (!ID.test(id) || state === null) continue;
        const { current } = JSON.parse(state) as { current: number };
        // Throws when the version in use is not there or cannot be read.
        readManifest(await readFile(join(at, "versions", String(current), "site.json"), "utf8"));
        for (const name of OWN)
          await chmod(join(at, name), 0o600).catch((e: unknown) => {
            if (!gone(e)) throw e;
          });
        sites += 1;
      }
      return `sites: ${sites}, databases: ${staged.counts.databases ?? 0}`;
    },

    async restore(staged) {
      // Names with "..", see `encode`. The files first, so that the folders above them are still there.
      const coded: string[] = [];
      for await (const path of walk(staged.dir)) if (path.includes("%")) coded.push(path);
      for (const path of coded) {
        const to = join(staged.dir, decode(path));
        await mkdir(dirname(to), { recursive: true });
        await rename(join(staged.dir, path), to);
      }
      await sites.halt();
      const handle = await files.restore(staged);
      return {
        undo: () => handle.undo(),
        async commit(keepPrevious) {
          options.onRestored?.();
          return handle.commit(keepPrevious);
        },
      };
    },
  };
}
