import { randomBytes } from "node:crypto";
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { writeZip } from "@basis-app/packages";
import { loadServerKey, setPasswordTestParameters, sqliteStore } from "@basis-app/server";
import { createApp } from "./app.ts";
import { firstAdmin } from "./first-admin.ts";
import { placeProblem } from "./backup.ts";
import { reopenable } from "./reopenable.ts";

const ORIGIN = "http://app.invalid";
const PASSWORD = "a made-up password 42";

/** Counts in a database that is never closed and has a name of its own; tries to read what it must not. */
const SERVER = (backups: string) => `
import { createServer } from "node:http";
import { readdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
const db = new DatabaseSync(process.env.SITE_DATA + "/harvest.store");
db.exec("pragma journal_mode = wal; create table if not exists beds (name text)");
createServer((req, res) => {
  if (req.url === "/add") db.prepare("insert into beds values ('peas')").run();
  let backups = "open";
  try { readdirSync(${JSON.stringify(backups)}); } catch (e) { backups = e.code; }
  res.end(JSON.stringify({ beds: db.prepare("select count(*) n from beds").get().n, backups, token: process.env.TOKEN }));
}).listen(Number(process.env.SITE_PORT), "127.0.0.1");
`;

interface Run {
  status: string;
}
interface Overview {
  run: Run | null;
  restore: Run | null;
  plan: { active: boolean };
  list: { name: string; metadata: { sources: { name: string; counts: object }[] } | null }[];
}

describe("the backup", () => {
  const opened: { stop: () => Promise<void>; folder: string }[] = [];
  beforeAll(() => setPasswordTestParameters({ m: 64, t: 1, p: 1 }));
  afterAll(() => setPasswordTestParameters(null));
  afterEach(async () => {
    for (const { stop, folder } of opened.splice(0)) {
      await stop();
      rmSync(folder, { recursive: true, force: true });
    }
  });

  /** An installation of its own, with an admin who is signed in. */
  async function install() {
    const folder = mkdtempSync(join(tmpdir(), "domuspagina-"));
    const data = join(folder, "data");
    const backups = join(folder, "backup");
    mkdirSync(data);
    const database = reopenable(() => sqliteStore({ path: join(data, "app.db") }));
    const restart = vi.fn();
    const make = () =>
      createApp({
        store: database.store,
        key: loadServerKey(join(data, "server.key")),
        publicUrl: ORIGIN,
        sitesDir: join(data, "sites"),
        inboxDir: join(data, "inbox"),
        rescueDir: data,
        backup: { folder: backups, mounted: false, dataDir: data, database, restart },
        out: () => {},
      });
    let app = make();
    await firstAdmin(app, ORIGIN, PASSWORD);
    await app.backup!.start();
    opened.push({
      folder,
      async stop() {
        app.backup!.stop();
        await app.sites.halt();
        await database.close();
      },
    });
    let cookie = "";
    const call = (path: string, init: RequestInit = {}) =>
      app.handler(
        new Request(`${ORIGIN}${path}`, {
          ...init,
          headers: { cookie, origin: ORIGIN, ...init.headers },
        }),
        { address: "127.0.0.1", origin: ORIGIN, https: false },
      );
    const signIn = async () => {
      const response = await call("/signin", {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ email: "admin@example.org", password: PASSWORD }).toString(),
      });
      cookie = response?.headers.get("set-cookie")?.split(";")[0] ?? "";
    };
    await signIn();
    const json = async <T>(path: string, method = "GET", body?: unknown) => {
      const response = await call(path, {
        method,
        ...(body === undefined
          ? {}
          : { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
      });
      return { status: response?.status, body: (await response?.json()) as T };
    };
    const settled = async (what: "run" | "restore") => {
      let run: Run | null = null;
      await vi.waitFor(
        async () => {
          run = (await json<Overview>("/api/backup")).body[what];
          expect(run?.status).not.toBe("running");
          expect(run).toBeTruthy();
        },
        { timeout: 15_000, interval: 50 },
      );
      return run as Run | null;
    };
    return {
      data,
      backups,
      restart,
      call,
      json,
      signIn,
      settled,
      signOut: () => (cookie = ""),
      sites: () => app.sites,
      /** What the container does after a restore. */
      async startAgain() {
        app.backup!.stop();
        await app.sites.halt();
        app = make();
        await app.backup!.start();
        await app.sites.startAll();
        await signIn();
      },
      async backUp() {
        expect((await json("/api/backup/now", "POST", {})).status).toBe(202);
        expect(await settled("run")).toMatchObject({ status: "done" });
        return (await json<Overview>("/api/backup")).body.list[0]!;
      },
      visit: async (path: string) =>
        (await json<{ beds: number; backups: string; token: string }>(path)).body,
    };
  }
  type Installed = Awaited<ReturnType<typeof install>>;

  const publish = async ({ call, json, backups }: Installed) => {
    const files = {
      "site.json": JSON.stringify({
        id: "garden",
        name: "Garden",
        description: "Beds",
        start: "server.mjs",
        settings: [{ key: "TOKEN", name: "Token", secret: true, required: true }],
      }),
      "server.mjs": SERVER(backups),
    };
    const zip = writeZip(Object.entries(files).map(([n, text]) => [n, Buffer.from(text)]));
    expect((await call("/api/sites", { method: "POST", body: zip as BodyInit }))?.status).toBe(201);
    const set = await json("/api/sites/garden/settings", "PUT", { TOKEN: "made-up-token" });
    expect(set.status).toBe(200);
    // The choices are a part of the backup: without them nobody gets in this way afterwards.
    await json("/api/sites/garden/published", "PUT", { way: "external", on: true });
    await json("/api/rights/garden", "PUT", { column: "everyone", ways: ["external"], on: true });
  };

  it("brings accounts, settings and the database of a running site back", async () => {
    const home = await install();
    await publish(home);
    await home.visit("/s/garden/add");
    expect(await home.visit("/s/garden/add")).toMatchObject({
      beds: 2,
      token: "made-up-token",
      backups: "ERR_ACCESS_DENIED",
    });
    const kept = join(home.data, "sites/garden/data");
    writeFileSync(join(kept, "bill 100%2E..pdf"), "peas");

    const made = await home.backUp();
    expect(made.metadata?.sources).toMatchObject([
      { name: "database", counts: { accounts: 1 } },
      { name: "sites", counts: { sites: 1, databases: 1 } },
    ]);
    // Nothing readable stays beside it.
    expect(readdirSync(join(home.backups, ".tmp"))).toEqual([]);
    const raw = readFileSync(join(home.backups, `${made.name}.backup`));
    expect(raw.includes("harvest.store")).toBe(false);

    // The test restore changes nothing.
    await home.json("/api/backup/test", "POST", {});
    expect(await home.settled("restore")).toMatchObject({ status: "done" });

    await home.visit("/s/garden/add");
    rmSync(join(kept, "bill 100%2E..pdf"));
    await home.json("/api/roles", "POST", { name: "Kids" });
    const path = `/api/backup/${made.name}/restore`;
    expect((await home.json(path, "POST", { confirmed: true, backupFirst: true })).status).toBe(
      202,
    );
    expect((await home.call("/s/garden/"))?.status).toBe(503);
    expect((await home.call("/mcp", { method: "POST" }))?.status).toBe(503);
    await vi.waitFor(() => expect(home.restart).toHaveBeenCalledTimes(1), { timeout: 15_000 });

    await home.startAgain();
    expect(await home.visit("/s/garden/")).toMatchObject({ beds: 2, token: "made-up-token" });
    expect(readFileSync(join(kept, "bill 100%2E..pdf"), "utf8")).toBe("peas");
    expect((await home.json<{ roles: object[] }>("/api/roles")).body.roles).toEqual([]);
    expect(statSync(join(home.data, "sites/garden/state.json")).mode & 0o777).toBe(0o600);
    // The backup before the restore is there too.
    expect((await home.json<Overview>("/api/backup")).body.list).toHaveLength(2);
  }, 60_000);

  it("goes on as before when a restore fails", async () => {
    const home = await install();
    await publish(home);
    const made = await home.backUp();
    const file = join(home.backups, `${made.name}.backup`);
    const raw = readFileSync(file);
    raw[raw.length - 30]! ^= 1;
    writeFileSync(file, raw);
    await home.json(`/api/backup/${made.name}/restore`, "POST", { confirmed: true });
    expect(await home.settled("restore")).toMatchObject({ status: "failed" });
    expect(home.restart).not.toHaveBeenCalled();
    expect((await home.visit("/s/garden/add")).beds).toBe(1);
    expect((await home.json("/api/sites/garden/restart", "POST", {})).status).toBe(200);
  }, 60_000);

  it("comes back on a new device with the key from the emergency sheet", async () => {
    const old = await install();
    await publish(old);
    await old.visit("/s/garden/add");
    const { name } = await old.backUp();
    const key = loadServerKey(join(old.data, "server.key")).toString("base64url");

    const fresh = await install();
    cpSync(join(old.backups, `${name}.backup`), join(fresh.backups, `${name}.backup`));
    const path = `/api/backup/${name}/restore`;
    const wrong = { confirmed: true, key: randomBytes(32).toString("base64url") };
    expect((await fresh.json(path, "POST", wrong)).status).toBe(422);
    expect((await fresh.json(path, "POST", { confirmed: true, key })).status).toBe(202);
    await vi.waitFor(() => expect(fresh.restart).toHaveBeenCalledTimes(1), { timeout: 15_000 });
    expect(loadServerKey(join(fresh.data, "server.key")).toString("base64url")).toBe(key);
    await fresh.startAgain();
    expect(await fresh.visit("/s/garden/")).toMatchObject({ beds: 1, token: "made-up-token" });
  }, 60_000);

  it("seals the settings of the sites anew when the key in place stays", async () => {
    const old = await install();
    await publish(old);
    const { name } = await old.backUp();
    const key = loadServerKey(join(old.data, "server.key")).toString("base64url");
    const other = await install();
    cpSync(join(old.backups, `${name}.backup`), join(other.backups, `${name}.backup`));
    const before = readFileSync(join(other.data, "server.key"), "utf8").trim();
    const body = { confirmed: true, key, keyChoice: "reencrypt" };
    expect((await other.json(`/api/backup/${name}/restore`, "POST", body)).status).toBe(202);
    await vi.waitFor(() => expect(other.restart).toHaveBeenCalledTimes(1), { timeout: 15_000 });
    const now = loadServerKey(join(other.data, "server.key"));
    expect(now.equals(Buffer.from(before, "base64"))).toBe(true);
    await other.startAgain();
    expect((await other.visit("/s/garden/")).token).toBe("made-up-token");
  }, 60_000);

  it("switches the nightly backup on with the emergency sheet, for admins only", async () => {
    const home = await install();
    expect((await home.json<Overview>("/api/backup")).body.plan.active).toBe(false);
    const sheet = await home.call("/api/encryption/sheet");
    expect(sheet?.headers.get("content-type")).toBe("application/pdf");
    await vi.waitFor(async () => {
      const { body } = await home.json<Overview>("/api/backup");
      expect(body.plan.active).toBe(true);
      expect(body.list).toHaveLength(1);
      expect(body.restore?.status).toBe("done");
    }, 15_000);
    expect(await (await home.call("/emergency"))?.text()).toContain('name="code"');
    // The key is made once; there is no way to change it here.
    expect((await home.json("/api/encryption/change", "POST", { confirm: true })).status).toBe(404);
    home.signOut();
    for (const path of ["/api/backup", "/api/backup/place", "/api/encryption/sheet"])
      expect((await home.call(path))?.status, path).toBe(401);
  }, 60_000);

  it("copies a damaged database as it is instead of giving up", async () => {
    const home = await install();
    await publish(home);
    const file = join(home.data, "sites/garden/data/old.db");
    writeFileSync(file, Buffer.concat([Buffer.from("SQLite format 3\0"), randomBytes(5000)]));
    // Locked for good by its site.
    const locked = join(home.data, "sites/garden/data/locked.db");
    const db = new DatabaseSync(locked);
    db.exec("create table t (a); pragma locking_mode = exclusive; begin exclusive");
    const made = await home.backUp();
    db.close();
    expect(made.metadata?.sources[1]).toMatchObject({ counts: { databases: 1 } });
    await home.json("/api/backup/test", "POST", {});
    expect(await home.settled("restore")).toMatchObject({ status: "done" });
  }, 60_000);

  it("knows when there is no folder of its own for backups", () => {
    const folder = mkdtempSync(join(tmpdir(), "domuspagina-"));
    try {
      expect(placeProblem({ folder, mounted: false })).toBeNull();
      expect(placeProblem({ folder: "/not-there", mounted: true })).toBe("missing");
      // A folder in the container itself lies on the same device as everything else in it.
      expect(placeProblem({ folder: "/etc", mounted: true })).toBe("missing");
      if (process.getuid?.() !== 0) {
        chmodSync(folder, 0o500);
        expect(placeProblem({ folder, mounted: false })).toBe("not-writable");
      }
      expect(existsSync("/not-there")).toBe(false);
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });
});
