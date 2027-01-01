import { randomBytes } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { writeZip } from "@basis-app/packages";
import { memoryStore, setPasswordTestParameters } from "@basis-app/server";
import { entryTitle } from "@basis-app/workbench";
import { createTexts, unboundRoutes, type LogEntry } from "@basis-app/workbench/server";
import { NEW_SITE, type Role, type RolesAnswer, type Way } from "../shared/access.ts";
import type { Found, SiteInfo, SitesAnswer } from "../shared/sites.ts";
import { APP } from "../shared/app.ts";
import { TEXTS } from "../shared/texts.ts";
import { createApp } from "./app.ts";
import { firstAdmin } from "./first-admin.ts";
import { readHomePort } from "./settings.ts";

const ORIGIN = "http://app.invalid";
const PASSWORD = "a made-up password 42";

/** A made-up site with a server that counts visits in its own database. */
const SERVER = (word: string) => `
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
const db = new DatabaseSync(process.env.SITE_DATA + "/visits.db");
db.exec("create table if not exists visits (at integer)");
createServer(async (req, res) => {
  if (req.url === "/count") db.prepare("insert into visits values (?)").run(Date.now());
  let steal = "";
  try { readFileSync(process.env.SITE_DATA + "/../state.json"); steal = "open"; } catch { steal = "closed"; }
  let body = ""; for await (const c of req) body += c;
  res.setHeader("set-cookie", "a=b");
  res.end(JSON.stringify({ word: "${word}", visits: db.prepare("select count(*) n from visits").get().n,
    user: req.headers["x-site-user"], email: req.headers["x-site-email"] ?? null,
    roles: req.headers["x-site-roles"] ?? null, signedIn: req.headers["x-site-signed-in"], cookie: req.headers.cookie ?? null, steal, body,
    place: process.env.PLACE ?? null, key: process.env.DOMUSPAGINA_TEST ?? null }));
}).listen(Number(process.env.SITE_PORT), "127.0.0.1");
`;
const manifest = (more: object = {}) =>
  JSON.stringify({ id: "garden", name: "Garden", description: "Beds and herbs", ...more });
const zip = (files: Record<string, string>) =>
  writeZip(Object.entries(files).map(([name, text]) => [name, Buffer.from(text)]));

describe("the server", () => {
  let app: ReturnType<typeof createApp>;
  let cookie = "";
  let folder = "";

  const call = (path: string, init: RequestInit = {}) =>
    app.handler(
      new Request(`${ORIGIN}${path}`, {
        ...init,
        headers: { cookie, origin: ORIGIN, ...init.headers },
      }),
      { address: "127.0.0.1", origin: ORIGIN, https: false },
    );
  const send = (path: string, method: string, body: unknown) =>
    call(path, {
      method,
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  const json = async <T>(answer: ReturnType<typeof call>) => (await answer)?.json() as Promise<T>;
  const signIn = async (email = "admin@example.org", password = PASSWORD) => {
    const response = await call("/signin", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ email, password }).toString(),
    });
    cookie = response?.headers.get("set-cookie")?.split(";")[0] ?? "";
    return response;
  };

  // Cheap password hashes, so the tests are fast.
  beforeAll(() => setPasswordTestParameters({ m: 64, t: 1, p: 1 }));
  afterAll(() => setPasswordTestParameters(null));
  beforeEach(async () => {
    cookie = "";
    folder = mkdtempSync(join(tmpdir(), "domuspagina-"));
    app = createApp({
      store: memoryStore(),
      key: randomBytes(32),
      publicUrl: ORIGIN,
      homePort: { port: 3001, https: false, url: null },
      sitesDir: join(folder, "sites"),
      inboxDir: join(folder, "inbox"),
      rescueDir: folder,
      out: () => {},
    });
    await firstAdmin(app, ORIGIN, PASSWORD);
  });

  afterEach(() => {
    app.sites.stop();
    rmSync(folder, { recursive: true, force: true });
  });

  /** Uploads a site. A new one is then published externally for all users too, as most tests come that way. */
  const upload = async (files: Record<string, string>) => {
    const before = app.sites.ids();
    const answer = await call("/api/sites", { method: "POST", body: zip(files) as BodyInit });
    for (const id of app.sites.ids()) if (!before.includes(id)) openOutside(id);
    return answer;
  };
  const openOutside = (id: string) =>
    app.sites.setAccess(id, (access) => ({
      ...access,
      external: { on: true, public: false, roles: ["everyone"] },
    }));
  const HOME = "http://192.168.1.5:3001";
  /** The same app through the port for the home network. */
  const atHome = (path: string, init: RequestInit = {}, address = "192.168.1.20") =>
    app.home(
      new Request(`${HOME}${path}`, {
        ...init,
        headers: { cookie, origin: HOME, ...init.headers },
      }),
      { address, origin: HOME, https: false },
    );
  /** A second account without rights in the Workbench; the admin stays signed in afterwards. */
  const addAlex = async () => {
    const { link } = await json<{ link: { link: string } }>(
      send("/api/accounts", "POST", { email: "alex@example.org", name: "Alex", role: "member" }),
    );
    const { pathname, search } = new URL(link.link);
    cookie = "";
    await call(`${pathname}${search}`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ password: PASSWORD, repeat: PASSWORD }).toString(),
    });
    await signIn();
    const { people } = await json<RolesAnswer>(call("/api/roles"));
    return people.find((p) => p.name === "Alex")?.id ?? "";
  };
  const allow = (site: string, column: string, on: unknown, ways: unknown = ["external"]) =>
    send(`/api/rights/${site}`, "PUT", { column, ways, on });
  const publish = (site: string, way: Way, on: unknown) =>
    send(`/api/sites/${site}/published`, "PUT", { way, on });
  const makeRole = (name: string) => json<Role>(send("/api/roles", "POST", { name }));
  const visit = async (path = "/s/garden/api") =>
    json<Record<string, unknown>>(call(path)) as Promise<Record<string, unknown>>;
  const mcp = async (key: string, method: string, params: object = {}) => {
    const response = await call("/mcp", {
      method: "POST",
      headers: {
        cookie: "",
        authorization: `Bearer ${key}`,
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    });
    return { status: response?.status, body: (await response?.json().catch(() => null)) as any };
  };
  const tool = async (key: string, name: string, args: object = {}) => {
    const { body } = await mcp(key, "tools/call", { name, arguments: args });
    return { text: body.result.content[0].text as string, failed: body.result.isError === true };
  };

  it("shows nothing before sign-in", async () => {
    const page = await call("/workbench/sites");
    expect(page?.status).toBe(303);
    expect(page?.headers.get("location")).toBe("/signin?next=%2Fworkbench%2Fsites");
    expect((await call("/api/sites"))?.status).toBe(401);
    expect((await call("/s/garden/"))?.status).toBe(401);
    expect(await (await call("/signin"))?.text()).toContain(APP.name);
  });

  it("is set up in the browser once, without an account or a password made beforehand", async () => {
    const lines: string[] = [];
    const fresh = createApp({
      store: memoryStore(),
      key: randomBytes(32),
      publicUrl: ORIGIN,
      sitesDir: join(folder, "fresh-sites"),
      inboxDir: join(folder, "fresh-inbox"),
      rescueDir: folder,
      out: (line) => lines.push(line),
    });
    const info = { address: "127.0.0.1", origin: ORIGIN, https: false };
    const open = (path: string) =>
      fresh.handler(new Request(`${ORIGIN}${path}`, { headers: { accept: "text/html" } }), info);
    expect(await fresh.waiting()).toBe(true);
    for (const path of ["/", "/signin", "/workbench/sites"])
      expect((await open(path))?.headers.get("location"), path).toBe("/setup");
    // The page itself comes from the browser's part.
    expect(await open("/setup")).toBeNull();

    await firstAdmin(fresh, ORIGIN, PASSWORD);
    expect(await fresh.waiting()).toBe(false);
    expect((await open("/setup"))?.headers.get("location")).toBe("/");
    await expect(firstAdmin(fresh, ORIGIN, PASSWORD)).rejects.toThrow("409");
    expect(lines.join("\n")).not.toContain(PASSWORD);
    fresh.sites.stop();
  });

  it("offers passkeys and every part of the sign-in protection", async () => {
    expect(await (await call("/signin"))?.text()).toContain("/signin/passkey");
    await signIn();
    for (const path of [
      "/api/account/sign-in-protection",
      "/api/account/second-factor/requirement",
      "/api/passkeys/requirement",
      "/api/oidc",
    ])
      expect((await call(path))?.status, path).toBe(200);
    const foreign = await call("/api/passkeys/requirement", {
      method: "PUT",
      headers: { origin: "http://other.invalid", "content-type": "application/json" },
      body: "{}",
    });
    expect(foreign?.status).toBe(403);
  });

  it("signs in and shows the Workbench with every area", async () => {
    const response = await signIn();
    expect(response?.status).toBe(303);
    expect(response?.headers.get("location")).toBe("/");
    for (const path of ["frame", "overview", "designs", "region", "languages", "log"])
      expect((await call(`/api/workbench/${path}`))?.status, path).toBe(200);
    expect((await call("/api/workbench/versions"))?.status).toBe(200);
    expect((await call("/api/accounts"))?.status).toBe(200);
  });

  it("prepares the search of the Workbench: sites, roles, users and the manual", async () => {
    await signIn();
    await upload({ "site.json": manifest(), "index.html": "<h1>Garden</h1>" });
    const { entries } = await json<{ entries: { area: string; title: string }[] }>(
      call("/api/workbench/search?lang=en"),
    );
    expect(entries).toContainEqual(expect.objectContaining({ area: "users", title: "Sam" }));
    expect(entries).toContainEqual(expect.objectContaining({ area: "sites", title: "Garden" }));
    for (const [language, title] of [
      ["en", "What is in it"],
      ["de", "Was drin ist"],
    ]) {
      const manual = await json<{ href: string; sections: { path: string; title: string }[] }>(
        call(`/api/workbench/search/manual?lang=${language}`),
      );
      expect(manual.href).toContain(`/${language}/manual/`);
      const backup = manual.sections.filter((s) => s.path.startsWith("backup/#"));
      expect(backup.map((s) => s.title)).toContain(title);
    }
  });

  it("leaves My account to the page in the browser, after sign-in", async () => {
    const closed = await call("/account/security/devices");
    expect(closed?.status).toBe(303);
    expect(closed?.headers.get("location")).toBe("/signin?next=%2Faccount%2Fsecurity%2Fdevices");
    await signIn();
    for (const path of ["/account", "/account/security", "/account/security/devices"])
      expect(await call(path), path).toBeNull();
    // The server's own pages below it stay.
    expect((await call("/account/second-factor"))?.status).toBe(200);
  });

  // As Notepad on Windows writes it: with a byte order mark, Windows line ends and often an unseen ".txt".
  for (const name of ["RESCUE", "RESCUE.txt"])
    it(`gives an admin without a password a way in through the file ${name}`, async () => {
      const file = join(folder, name);
      writeFileSync(file, "\uFEFFEMERGENCY_ACCESS admin@example.org\r\n");
      await app.rescue.check();
      const link = /^http\S+$/mu.exec(readFileSync(file, "utf8"))?.[0] ?? "";
      expect(link).toMatch(/^http:\/\/app\.invalid\/rescue\/\S+$/u);
      const path = new URL(link).pathname;
      expect(await (await call(path))?.text()).toContain("admin@example.org");

      const fresh = "another made-up password 7";
      const set = () =>
        call(path, {
          method: "POST",
          headers: { "content-type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ password: fresh, repeat: fresh }).toString(),
        });
      expect((await set())?.status).toBe(200);
      expect((await signIn())?.status).not.toBe(303);
      expect((await signIn("admin@example.org", fresh))?.headers.get("location")).toBe("/");
      // The link works once.
      expect((await set())?.status).toBe(410);
    });

  it("opens no emergency access without the word or for an unknown address", async () => {
    const file = join(folder, "RESCUE");
    for (const text of ["please let me in", "EMERGENCY_ACCESS nobody@example.org"]) {
      writeFileSync(file, text);
      await app.rescue.check();
      expect(readFileSync(file, "utf8")).not.toContain("/rescue/");
    }
    expect((await call("/rescue/bas_rs_madeup"))?.status).toBe(410);
  });

  it("carries the app's own logo and colour", async () => {
    const look = (await (await call("/_basis/brand.css"))?.text()) ?? "";
    expect(look).toContain(APP.colour);
    expect(await (await call("/_basis/logo.svg"))?.text()).toContain("<svg");
    await signIn();
    const { brand } = await json<{ brand: { logo: string } }>(call("/api/look"));
    expect(await (await call(brand.logo))?.text()).toContain("<svg");
  });

  it("serves the files of a site, but nothing outside its folder", async () => {
    await signIn();
    // One folder around everything, as "compress" makes it.
    const added = await upload({
      "garden/site.json": manifest(),
      "garden/public/index.html": "<h1>Garden</h1>",
      "garden/secret.txt": "not public",
    });
    expect(added?.status).toBe(201);
    expect((await call("/s/garden"))?.headers.get("location")).toBe("/s/garden/");
    expect(await (await call("/s/garden/"))?.text()).toBe("<h1>Garden</h1>");
    for (const path of ["secret.txt", "..%2Fsecret.txt", "%2e%2e/secret.txt", "..%5Csecret.txt"])
      expect((await call(`/s/garden/${path}`))?.status, path).toBe(404);
  });

  it("shows the apps to everyone signed in, without their settings", async () => {
    expect((await call("/"))?.headers.get("location")).toBe("/signin?next=%2F");
    expect((await call("/api/apps"))?.status).toBe(401);
    await signIn();
    const settings = [{ key: "PLACE", name: "Place" }];
    await upload({ "site.json": manifest({ settings }), "public/index.html": "Hi" });
    // Alex has no rights in the Workbench, but sees the apps.
    await addAlex();
    expect((await signIn("alex@example.org"))?.status).toBe(303);
    expect((await call("/api/sites"))?.ok).toBe(false);
    expect(await json(call("/api/apps"))).toEqual({
      home: true,
      here: "external",
      apps: [
        {
          id: "garden",
          name: "Garden",
          description: "Beds and herbs",
          state: "files",
          ways: ["internal", "external"],
          href: "/s/garden/",
        },
      ],
    });
  });

  it("runs the server of a site on its own, and keeps its data through versions", async () => {
    await signIn();
    const files = (word: string) => ({
      "site.json": manifest({ start: "server.mjs" }),
      "server.mjs": SERVER(word),
    });
    expect((await upload(files("basil")))?.status).toBe(201);
    await visit("/s/garden/count");
    const first = await visit();
    expect(first).toMatchObject({ word: "basil", visits: 1, user: "Sam", cookie: null });
    expect(first.steal).toBe("closed");
    expect((await call("/s/garden/api"))?.headers.get("set-cookie")).toBeNull();
    const posted = await call("/s/garden/api", { method: "POST", body: "tea" });
    expect(await posted?.json()).toMatchObject({ body: "tea" });

    expect((await upload(files("thyme")))?.status).toBe(201);
    expect(await visit()).toMatchObject({ word: "thyme", visits: 1 });
    // A version that does not start changes nothing.
    const broken = await upload({ ...files("mint"), "server.mjs": "throw new Error('no water')" });
    expect(broken?.status).toBe(422);
    expect((await json<{ error: string }>(Promise.resolve(broken ?? null))).error).toContain(
      "no water",
    );
    expect(await visit()).toMatchObject({ word: "thyme" });
    expect((await send("/api/sites/garden/version", "POST", { number: 1 }))?.status).toBe(200);
    expect(await visit()).toMatchObject({ word: "basil", visits: 1 });
    expect((await call("/api/sites/garden", { method: "DELETE" }))?.status).toBe(200);
    expect(existsSync(join(folder, "sites", "garden"))).toBe(false);
  });

  it("opens a site only to the roles that were chosen, files and server alike", async () => {
    await signIn();
    const alex = await addAlex();
    await upload({
      "site.json": manifest({ start: "server.mjs" }),
      "server.mjs": SERVER("basil"),
      "public/index.html": "Hi",
    });
    const status = async (path: string) => (await call(path))?.status;
    const seen = async () =>
      (await json<{ apps: { id: string }[] }>(call("/api/apps"))).apps.map((a) => a.id);
    const parents = await makeRole("Parents, all");
    await signIn("alex@example.org");
    expect(await status("/s/garden/")).toBe(200);
    for (const [path, method] of [
      ["/api/roles", "GET"],
      ["/api/rights/garden", "PUT"],
      [`/api/roles/${parents.id}/people/${alex}`, "PUT"],
    ] as const)
      expect((await call(path, { method }))?.ok, path).toBe(false);

    await signIn();
    expect((await allow("garden", "everyone", false))?.status).toBe(200);
    // Nobody, not even the admin; the answer is the one for a site that is not there.
    expect(await status("/s/garden/")).toBe(404);
    await allow("garden", "everyone", false, ["internal"]);
    expect(await seen()).toEqual([]);
    await allow("garden", parents.id, true, ["internal", "external"]);
    await signIn("alex@example.org");
    for (const path of ["/s/garden/", "/s/garden/index.html", "/s/garden/api", "/s/garden/_person"])
      expect(await status(path), path).toBe(404);
    expect(await (await call("/s/garden/"))?.text()).toBe(await (await call("/s/attic/"))?.text());
    expect(await seen()).toEqual([]);

    await signIn();
    await send(`/api/roles/${parents.id}/people/${alex}`, "PUT", { on: true });
    // The choice stays through a new version.
    await upload({
      "site.json": manifest({ start: "server.mjs" }),
      "server.mjs": SERVER("thyme"),
      "public/index.html": "Two",
    });
    expect(await status("/s/garden/")).toBe(404);
    await signIn("alex@example.org");
    expect(await seen()).toEqual(["garden"]);
    expect(await (await call("/s/garden/"))?.text()).toBe("Two");
    // Nobody can pretend to be somebody else.
    const faked = await call("/s/garden/api", {
      headers: { "x-site-email": "admin@example.org", "x-site-roles": "Boss" },
    });
    expect(await faked?.json()).toMatchObject({
      signedIn: "yes",
      user: "Alex",
      email: "alex%40example.org",
      roles: "Parents%2C%20all",
      cookie: null,
    });
    expect(await json(call("/s/garden/_person"))).toEqual({
      signedIn: true,
      name: "Alex",
      email: "alex@example.org",
      roles: ["Parents, all"],
    });

    // Without the role the door is closed again.
    await signIn();
    expect((await call(`/api/roles/${parents.id}`, { method: "DELETE" }))?.status).toBe(200);
    const nobody = { on: true, public: false, roles: [] };
    expect(app.sites.access("garden")).toEqual({ internal: nobody, external: nobody });
    await signIn("alex@example.org");
    expect(await status("/s/garden/")).toBe(404);
  });

  it("opens a site without sign-in only when a person says so", async () => {
    await signIn();
    const files = { "site.json": manifest({ start: "server.mjs" }), "server.mjs": SERVER("basil") };
    await upload({ ...files, "public/index.html": "Hi" });
    await upload({ "site.json": manifest({ id: "attic" }), "public/index.html": "Private" });
    const admin = cookie;
    const status = async (path: string) => (await call(path))?.status;
    cookie = "";
    expect(await status("/s/garden/")).toBe(401);
    expect((await allow("garden", "public", true))?.status).toBe(401);
    cookie = admin;
    expect((await call("/s/garden/"))?.headers.get("cache-control")).toContain("private");
    await allow("garden", "public", true);
    const { key } = await json<{ key: string }>(send("/api/assistant", "POST", {}));
    expect((await tool(key, "list_sites")).text).toMatch(/^garden.*without sign-in/mu);
    expect(await visit()).toMatchObject({ signedIn: "yes", user: "Sam" });

    cookie = "";
    expect(await (await call("/s/garden/"))?.text()).toBe("Hi");
    expect(await visit()).toMatchObject({ signedIn: "no", email: null, roles: null });
    expect(await json(call("/s/garden/_person"))).toEqual({
      signedIn: false,
      name: null,
      email: null,
      roles: [],
    });
    // Everything else stays closed, and a site that is not there looks like a closed one.
    for (const path of ["/s/attic/", "/s/nothing/", "/s/", "/api/apps", "/api/sites"])
      expect(await status(path), path).toBe(401);

    // Removed and made anew: the site is closed again.
    cookie = admin;
    await call("/api/sites/garden", { method: "DELETE" });
    await upload({ ...files, "public/index.html": "New" });
    cookie = "";
    expect(await status("/s/garden/")).toBe(401);
    // A choice that cannot be read opens nothing.
    writeFileSync(join(folder, "sites", "attic", "access.json"), "{");
    cookie = admin;
    expect(await status("/s/attic/")).toBe(404);
  });

  it("publishes a new site at home only, and the port says which way a visit came", async () => {
    await signIn();
    const site = { "site.json": manifest({ start: "server.mjs" }), "server.mjs": SERVER("basil") };
    await call("/api/sites", {
      method: "POST",
      body: zip({ ...site, "public/index.html": "Hi" }) as BodyInit,
    });
    const status = async (answer: ReturnType<typeof call>) => (await answer)?.status;
    const tile = async (answer: ReturnType<typeof call>) =>
      (await json<{ apps: { ways: Way[]; href: string | null }[] }>(answer)).apps[0];
    // The same app and the same sign-in on both ports.
    expect(await (await atHome("/s/garden/"))?.text()).toBe("Hi");
    expect(await json(atHome("/s/garden/api"))).toMatchObject({ signedIn: "yes", user: "Sam" });
    expect(await status(atHome("/api/sites"))).toBe(200);
    expect(await tile(atHome("/api/apps"))).toMatchObject({
      ways: ["internal"],
      href: "/s/garden/",
    });
    // From outside it is as if it were not there; the tile says that it opens at home.
    expect(await status(call("/s/garden/"))).toBe(404);
    expect(await tile(call("/api/apps"))).toMatchObject({ ways: ["internal"], href: null });
    // Nothing a request says about itself makes it an internal one.
    for (const name of ["x-forwarded-for", "x-real-ip", "host"])
      expect(await status(call("/s/garden/", { headers: { [name]: "192.168.1.20" } }))).toBe(404);

    // Who may open it is a choice of its own on each way, and none on a way that is off.
    expect(await status(allow("garden", "public", true))).toBe(409);
    expect(await status(allow("garden", "public", true, ["internal", "external"]))).toBe(409);
    expect(app.sites.access("garden").internal.public).toBe(false);
    expect(await status(publish("garden", "external", "yes"))).toBe(422);
    expect(await status(publish("garden", "home" as Way, true))).toBe(422);
    await publish("garden", "external", true);
    expect(await status(call("/s/garden/"))).toBe(404);
    await allow("garden", "public", true, ["internal"]);
    const admin = cookie;
    cookie = "";
    expect(await status(atHome("/s/garden/"))).toBe(200);
    expect(await json(atHome("/s/garden/api"))).toMatchObject({ signedIn: "no", email: null });
    expect(await status(call("/s/garden/"))).toBe(401);
    for (const path of ["/api/apps", "/api/sites", "/s/attic/"])
      expect(await status(atHome(path)), path).toBe(401);

    // Off is off for everybody, and the choice is kept.
    cookie = admin;
    await publish("garden", "internal", false);
    expect(await status(atHome("/s/garden/"))).toBe(404);
    cookie = "";
    expect(await status(atHome("/s/garden/"))).toBe(401);
    cookie = admin;
    await publish("garden", "internal", true);
    cookie = "";
    expect(await status(atHome("/s/garden/"))).toBe(200);

    // Removed and made anew, nothing of it is left.
    cookie = admin;
    await call("/api/sites/garden", { method: "DELETE" });
    await call("/api/sites", { method: "POST", body: zip(site) as BodyInit });
    expect(app.sites.access("garden")).toEqual(NEW_SITE);
  });

  it("refuses on the port for the home what did not come from there", async () => {
    await signIn();
    for (const path of ["/", "/signin", "/api/status", "/s/garden/"]) {
      expect((await atHome(path, {}, "203.0.113.7"))?.status, path).toBe(403);
      for (const name of ["x-forwarded-for", "x-real-ip", "forwarded", "via"])
        expect(
          (await atHome(path, { headers: { [name]: "192.168.1.20" } }))?.status,
          `${path} ${name}`,
        ).toBe(403);
    }
    // Refusals are named once, not once per request.
    expect(app.log.entries({ search: "home network: the request" })).toHaveLength(1);
  });

  it("keeps the access of sites from earlier releases", async () => {
    await signIn();
    await upload({ "site.json": manifest(), "public/index.html": "Hi" });
    const path = join(folder, "sites", "garden", "access.json");
    const all = { on: true, public: false, roles: ["everyone"] };
    rmSync(path);
    expect(app.sites.access("garden")).toEqual({ internal: all, external: all });
    for (const [kept, internal, external] of [
      [{ public: false, home: false, roles: ["r1"] }, { roles: ["r1"] }, { roles: ["r1"] }],
      [{ public: false, home: true, roles: [] }, { public: true }, {}],
      [{ public: true, home: false, roles: [] }, { public: true }, { public: true }],
    ] as const) {
      const usual = { on: true, public: false, roles: [] };
      writeFileSync(path, JSON.stringify(kept));
      expect(app.sites.access("garden")).toEqual({
        internal: { ...usual, ...internal },
        external: { ...usual, ...external },
      });
    }
    for (const broken of ["null", "7", "{", '{"internal":{"on":"yes","public":true}}']) {
      writeFileSync(path, broken);
      const { internal, external } = app.sites.access("garden");
      expect([internal.on, external.on], broken).toEqual([false, false]);
    }
  });

  it("opens no port for the home when the setting is off or wrong", () => {
    expect(readHomePort(undefined, 3000)).toBe(3001);
    expect(readHomePort("8080", 3000)).toBe(8080);
    for (const value of ["off", "3000", "0", "70000"])
      expect(readHomePort(value, 3000), value).toBeNull();
  });

  it("refuses roles that would confuse, and keeps changes made at the same time", async () => {
    await signIn();
    const status = async (answer: ReturnType<typeof call>) => (await answer)?.status;
    const role = await makeRole("Parents");
    for (const [name, code] of [
      [" parents ", 409],
      ["Alle Nutzer", 409],
      ["all users", 409],
      ["ohne Anmeldung", 409],
      ["", 422],
      ["x".repeat(41), 422],
    ] as const)
      expect(await status(send("/api/roles", "POST", { name })), name).toBe(code);
    expect(await status(send(`/api/roles/${role.id}/people/nobody`, "PUT", { on: true }))).toBe(
      404,
    );
    await upload({ "site.json": manifest(), "public/index.html": "Hi" });
    expect(await status(allow("garden", "unknown", true))).toBe(404);
    expect(await status(allow("attic", role.id, true))).toBe(404);
    expect(await status(allow("garden", "public", "yes"))).toBe(422);
    for (const ways of [undefined, [], ["home"], "external"])
      expect(
        await status(send("/api/rights/garden", "PUT", { column: "public", ways, on: true })),
      ).toBe(422);
    expect(app.sites.access("garden").external.public).toBe(false);
    await Promise.all(["Kids", "Friends", "Garden"].map(makeRole));
    expect((await json<RolesAnswer>(call("/api/roles"))).roles.map((r) => r.name)).toEqual([
      "Parents",
      "Kids",
      "Friends",
      "Garden",
    ]);
  });

  it("waits for a needed setting and keeps secrets sealed", async () => {
    await signIn();
    const settings = [{ key: "PLACE", name: "Place", secret: true, required: true }];
    const added = await upload({
      "site.json": manifest({ start: "server.mjs", settings }),
      "server.mjs": SERVER("basil"),
    });
    expect((await json<SiteInfo>(Promise.resolve(added ?? null))).state).toBe("needs-settings");
    expect((await call("/s/garden/api"))?.status).toBe(503);
    const answer = await send("/api/sites/garden/settings", "PUT", { PLACE: "balcony-7" });
    expect(await answer?.text()).not.toContain("balcony-7");
    expect(await visit()).toMatchObject({ place: "balcony-7", key: null });
    const kept = readFileSync(join(folder, "sites", "garden", "state.json"), "utf8");
    expect(kept).not.toContain("balcony-7");
    const log = (await (await call("/api/workbench/log"))?.text()) ?? "";
    expect(log).toContain("settings-saved");
    expect(log).not.toContain("balcony-7");
  });

  it("takes a finished ZIP from the inbox and explains a refused one", async () => {
    await signIn();
    const inbox = join(folder, "inbox");
    writeFileSync(
      join(inbox, "new.zip"),
      zip({ "site.json": manifest(), "public/index.html": "Hi" }),
    );
    writeFileSync(join(inbox, "bad.zip"), zip({ "index.html": "Hi" }));
    await app.sites.checkInbox();
    expect(app.sites.ids()).toEqual([]);
    await app.sites.checkInbox();
    expect(app.sites.ids()).toEqual(["garden"]);
    expect(existsSync(join(inbox, "done", "new.zip"))).toBe(true);
    expect(readFileSync(join(inbox, "failed", "bad.zip.txt"), "utf8")).toContain("site.json");
    mkdirSync(join(inbox, "draft", "public"), { recursive: true });
    writeFileSync(join(inbox, "draft", "site.json"), manifest());
    writeFileSync(join(inbox, "draft", "public", "index.html"), "Folder");
    expect((await send("/api/sites/_inbox/draft", "POST", {}))?.status).toBe(201);
    expect(await (await atHome("/s/garden/"))?.text()).toBe("Folder");
  });

  it("writes sign-ins and changes into the log, with who did it", async () => {
    await signIn();
    await upload({ "site.json": manifest(), "public/index.html": "Hi" });
    const { account } = await json<{ account: { id: string } }>(call("/api/account"));
    const entries = app.log.entries({ level: "info" });
    const found = (module: string, text: string) =>
      entries.find((e) => e.module === module && e.text === text);
    expect(found("accounts", "signin.password")).toMatchObject({ account: account.id });
    expect(found("http", "POST /api/sites")).toMatchObject({ account: account.id });
    // What an open page asks every few seconds is not worth a line.
    await call("/api/apps");
    expect(app.log.entries({ search: "GET /api/apps" })).toEqual([]);
  });

  it("takes a report from everyone and shows it to who manages", async () => {
    await signIn();
    await addAlex();
    await signIn("alex@example.org");
    const report = { text: "The garden page stays empty", details: {} };
    expect((await send("/api/reports", "POST", report))?.status).toBe(201);
    expect((await call("/api/workbench/reports"))?.status).toBe(403);
    await signIn();
    expect(JSON.stringify(await json(call("/api/workbench/reports")))).toContain("garden page");
  });

  it("keeps everyone but admins out during maintenance, and the inbox waits", async () => {
    await signIn();
    await addAlex();
    await upload({ "site.json": manifest(), "public/index.html": "Hi" });
    await publish("garden", "external", true);
    await allow("garden", "public", true, ["internal", "external"]);
    expect((await send("/api/maintenance/now", "POST", {}))?.status).toBe(200);

    expect(await (await call("/s/garden/"))?.text()).toBe("Hi");
    expect(await (await atHome("/s/garden/"))?.text()).toBe("Hi");
    const admin = cookie;
    cookie = "";
    expect((await call("/s/garden/"))?.status).toBe(503);
    expect((await atHome("/s/garden/"))?.status).toBe(503);
    expect((await atHome("/s/garden/", {}, "203.0.113.7"))?.status).toBe(403);
    expect((await call("/mcp", { method: "POST" }))?.status).toBe(503);
    await signIn("alex@example.org");
    expect((await call("/api/apps"))?.status).not.toBe(200);
    expect((await atHome("/api/apps"))?.status).not.toBe(200);

    cookie = admin;
    const inbox = join(folder, "inbox");
    writeFileSync(join(inbox, "new.zip"), zip({ "site.json": manifest({ id: "attic" }) }));
    await app.sites.checkInbox();
    await app.sites.checkInbox();
    expect(app.sites.has("attic")).toBe(false);
    expect((await send("/api/maintenance/off", "POST", {}))?.status).toBe(200);
  });

  it("looks for new versions when asked and says so in the log", async () => {
    await signIn();
    const inbox = join(folder, "inbox");
    const check = async () =>
      (await json<{ found: Found[] }>(call("/api/sites/_check", { method: "POST" }))).found;
    const log = async (language: string, search = "") => {
      const { entries } = await json<{ entries: LogEntry[] }>(
        call(`/api/workbench/log?search=${encodeURIComponent(search)}&language=${language}`),
      );
      // As the page "Log" shows them.
      return entries.map((e) => ({ ...e, text: entryTitle(e, createTexts(language, TEXTS)) }));
    };
    expect(await check()).toEqual([]);
    const { account } = await json<{ account: { id: string } }>(call("/api/account"));
    expect((await log("en", "found nothing"))[0]).toMatchObject({
      text: "Looked for new versions, found nothing new",
      account: account.id,
    });
    expect((await log("de", "nichts neues")).map((e) => e.text)).toEqual([
      "Nach neuen Fassungen gesucht, nichts Neues gefunden",
    ]);

    writeFileSync(
      join(inbox, "new.zip"),
      zip({ "site.json": manifest(), "public/index.html": "Hi" }),
    );
    writeFileSync(join(inbox, "bad.zip"), zip({ "index.html": "Hi" }));
    // The oldest comes first; written one after the other they may or may not carry the same time.
    utimesSync(join(inbox, "new.zip"), 1000, 1000);
    utimesSync(join(inbox, "bad.zip"), 2000, 2000);
    mkdirSync(join(inbox, "draft"));
    writeFileSync(join(inbox, "draft", "site.json"), manifest({ id: "attic" }));
    expect(await check()).toEqual([
      { what: "published", file: "new.zip", name: "Garden", version: 1 },
      { what: "refused", file: "bad.zip", reason: expect.stringContaining("site.json") },
      { what: "folder", file: "draft" },
    ]);
    const texts = (await log("de")).map((e) => e.text);
    expect(texts).toEqual(
      expect.arrayContaining([
        "Neues Paket im Eingang gefunden: new.zip",
        "Paket new.zip geladen (1 KB, Dateien: 2)",
        "Neue Seite Garden: Fassung 1 ist online",
        "bad.zip aus dem Eingang wurde abgelehnt",
        "Nach neuen Fassungen gesucht: 1 übernommen, 1 abgelehnt, 1 noch offen",
      ]),
    );
    // A folder that is online already is nothing new.
    await send("/api/sites/_inbox/draft", "POST", {});
    expect(await check()).toEqual([]);
  });

  it("shows a ZIP first and waits when asked to, for all sites or for one", async () => {
    await signIn();
    const inbox = join(folder, "inbox");
    const drop = (file: string, text: string, more: object = {}) =>
      writeFileSync(
        join(inbox, file),
        zip({ "site.json": manifest(more), "public/index.html": text }),
      );
    const look = async () => {
      await app.sites.checkInbox();
      return app.sites.checkInbox();
    };
    const state = () => json<SitesAnswer>(call("/api/sites"));
    const page = async () => (await atHome("/s/garden/"))?.text();
    const notices = async () =>
      (await json<{ notices: { key: string }[] }>(call("/api/workbench/overview"))).notices.map(
        (n) => n.key,
      );
    const choose = (path: string, mode: unknown) => send(path, "PUT", { mode });
    const take = (file: string) => send(`/api/sites/_inbox/${file}`, "POST", {});

    // At once, as long as nobody chooses otherwise.
    drop("garden-1.zip", "One");
    await look();
    expect(await page()).toBe("One");
    expect(await state()).toMatchObject({ inbox: "publish", waiting: [] });

    // One site waits, the others do not.
    expect((await choose("/api/sites/garden/inbox", "ask"))?.status).toBe(200);
    expect((await choose("/api/sites/garden/inbox", "later"))?.status).toBe(422);
    drop("garden-2.zip", "Two");
    drop("attic.zip", "Attic", { id: "attic", name: "Attic" });
    expect(await look()).toEqual(
      expect.arrayContaining([
        { what: "waiting", file: "garden-2.zip", name: "Garden" },
        { what: "published", file: "attic.zip", name: "Attic", version: 1 },
      ]),
    );
    expect(await page()).toBe("One");
    expect((await state()).waiting).toMatchObject([
      { kind: "zip", file: "garden-2.zip", site: "garden", name: "Garden" },
    ]);
    expect(await notices()).toContain("sites.waiting:garden");

    // A file copied over it is looked at again before anybody can put it online.
    drop("garden-2.zip", "Two, but longer");
    expect((await take("garden-2.zip"))?.status).toBe(409);
    await look();
    expect((await take("garden-2.zip"))?.status).toBe(201);
    expect(await page()).toBe("Two, but longer");
    expect(existsSync(join(inbox, "done", "garden-2.zip"))).toBe(true);
    expect((await state()).waiting).toEqual([]);
    expect(await notices()).not.toContain("sites.waiting:garden");
    expect((await take("garden-2.zip"))?.status).toBe(404);

    // For all sites; the site's own choice is stronger. A broken file is refused at once.
    expect((await choose("/api/inbox", "ask"))?.status).toBe(200);
    await choose("/api/sites/garden/inbox", "publish");
    drop("garden-3.zip", "Three");
    drop("attic-2.zip", "Attic two", { id: "attic", name: "Attic" });
    drop("broken.zip", "x", { start: "missing.mjs" });
    await look();
    expect(await page()).toBe("Three");
    expect((await state()).waiting).toMatchObject([{ file: "attic-2.zip" }]);
    expect(existsSync(join(inbox, "failed", "broken.zip.txt"))).toBe(true);

    // Back to "at once": what waits goes online too. The choice of a site stays through versions.
    await choose("/api/inbox", "publish");
    await app.sites.checkInbox();
    expect((await state()).waiting).toEqual([]);
    expect(app.sites.info("attic").current).toBe(2);
    expect(app.sites.info("garden")).toMatchObject({ inbox: "publish", current: 3 });
    await choose("/api/sites/garden/inbox", null);
    expect(app.sites.info("garden").inbox).toBeNull();
  });

  it("keeps a site offline until a person puts it online again", async () => {
    await signIn();
    const inbox = join(folder, "inbox");
    const site = (word: string) => ({
      "site.json": manifest({ start: "server.mjs" }),
      "server.mjs": SERVER(word),
    });
    const drop = async (file: string, files: Record<string, string>) => {
      writeFileSync(join(inbox, file), zip(files));
      await app.sites.checkInbox();
      return app.sites.checkInbox();
    };
    const offline = (value: unknown) =>
      send("/api/sites/garden/offline", "PUT", { offline: value });
    const status = async (path: string) => (await call(path))?.status;
    const tiles = async () => (await json<{ apps: { id: string }[] }>(call("/api/apps"))).apps;
    await upload(site("basil"));
    await allow("garden", "public", true);
    expect(await visit()).toMatchObject({ word: "basil" });
    const { key } = await json<{ key: string }>(send("/api/assistant", "POST", {}));
    const admin = cookie;

    // Gone for everybody, the admin and people without sign-in too.
    cookie = "";
    expect((await offline(true))?.status).toBe(401);
    cookie = admin;
    expect((await offline("yes"))?.status).toBe(422);
    expect(await json(offline(true))).toMatchObject({ state: "offline", current: 1 });
    expect(app.sites.port("garden")).toBeNull();
    expect(await tiles()).toEqual([]);
    expect(await status("/s/garden/api")).toBe(404);
    cookie = "";
    expect(await status("/s/garden/api")).toBe(401);
    cookie = admin;

    // Nothing but a person brings it back: no start, no new version, no setting, no assistant.
    await app.sites.startAll();
    expect(await drop("garden-2.zip", site("thyme"))).toEqual([
      { what: "stored", file: "garden-2.zip", name: "Garden", version: 2 },
    ]);
    await upload(site("mint"));
    expect((await send("/api/sites/garden/settings", "PUT", {}))?.status).toBe(200);
    expect((await send("/api/sites/garden/restart", "POST", {}))?.status).toBe(409);
    expect((await tool(key, "restart_site", { site: "garden" })).failed).toBe(true);
    const published = await tool(key, "publish_files", {
      site: "garden",
      note: "sage",
      files: [{ path: "server.mjs", text: SERVER("sage") }],
    });
    expect(published.text).toMatch(/^Stored.*offline/u);
    await tool(key, "go_back", { site: "garden", version: 3 });
    expect(app.sites.info("garden")).toMatchObject({ state: "offline", current: 3 });
    expect(app.sites.port("garden")).toBeNull();
    expect(await status("/s/garden/api")).toBe(404);

    // Back with the current version, its data and its rights.
    expect(await json(offline(false))).toMatchObject({ state: "running", current: 3 });
    expect(await visit()).toMatchObject({ word: "mint" });
    expect(await tiles()).toMatchObject([{ id: "garden" }]);
    cookie = "";
    expect(await status("/s/garden/api")).toBe(200);
    cookie = admin;

    // A version that does not start leaves the site offline.
    await offline(true);
    await upload({ ...site("x"), "server.mjs": "process.exit(1)" });
    expect((await offline(false))?.status).toBe(422);
    expect(app.sites.info("garden").state).toBe("offline");
    await send("/api/sites/garden/version", "POST", { number: 1 });
    expect((await offline(false))?.status).toBe(200);
    expect(await visit()).toMatchObject({ word: "basil" });
  });

  it("takes a ZIP over once, also when two looks meet", async () => {
    await signIn();
    writeFileSync(
      join(folder, "inbox", "slow.zip"),
      zip({ "site.json": manifest({ start: "server.mjs" }), "server.mjs": SERVER("basil") }),
    );
    await app.sites.checkInbox();
    await Promise.all([app.sites.checkInbox(), app.sites.checkInbox(), app.sites.checkInbox()]);
    expect(app.sites.info("garden").versions).toHaveLength(1);
  });

  it("lets the assistant publish, look and go back, only with its key", async () => {
    await signIn();
    const { key } = await json<{ key: string }>(send("/api/assistant", "POST", {}));
    expect((await mcp("wrong", "tools/list")).status).toBe(401);
    const { body } = await mcp(key, "tools/list");
    expect(body.result.tools.map((x: { name: string }) => x.name)).toContain("publish_files");
    const made = await tool(key, "publish_files", {
      site: "garden",
      note: "first",
      files: [
        { path: "site.json", text: manifest() },
        { path: "public/index.html", text: "One" },
      ],
    });
    expect(made.text).toContain("published inside the home network;");
    expect(made.text).toContain("At home: http://<address of DomusPagina at home>:3001/s/garden/");
    expect(made.text).not.toContain(ORIGIN);
    openOutside("garden");
    await tool(key, "publish_files", {
      site: "garden",
      note: "second",
      files: [{ path: "public/index.html", text: "Two" }],
    });
    expect(await (await call("/s/garden/"))?.text()).toBe("Two");
    expect((await tool(key, "read_file", { site: "garden", path: "public/index.html" })).text).toBe(
      "Two",
    );
    for (const path of ["../x", "/etc/x", "a/../../x", ".env"])
      expect(
        (
          await tool(key, "publish_files", {
            site: "garden",
            note: "x",
            files: [{ path, text: "x" }],
          })
        ).failed,
        path,
      ).toBe(true);
    expect(
      (await tool(key, "read_file", { site: "garden", path: "../../state.json" })).failed,
    ).toBe(true);
    await tool(key, "go_back", { site: "garden", version: 1 });
    expect(await (await call("/s/garden/"))?.text()).toBe("One");

    const link = (await tool(key, "upload_link", { site: "garden", note: "zip" })).text;
    const path = new URL(link.split("\n")[0] ?? "").pathname;
    const put = (id: string) =>
      call(path, {
        method: "PUT",
        headers: { cookie: "" },
        body: zip({
          "site.json": manifest({ id }),
          "public/index.html": "Three",
        }) as BodyInit,
      });
    expect((await put("garden"))?.status).toBe(200);
    expect((await put("garden"))?.status).toBe(404);
    expect(await (await call("/s/garden/"))?.text()).toBe("Three");
    await call("/api/assistant", { method: "DELETE" });
    expect((await mcp(key, "tools/list")).status).toBe(401);
  });

  it("says of each tool whether it reads or writes", async () => {
    await signIn();
    const { key } = await json<{ key: string }>(send("/api/assistant", "POST", {}));
    const { body } = await mcp(key, "tools/list");
    const kinds = Object.fromEntries(
      body.result.tools.map((t: any) => [
        t.name,
        [t._meta["de.basis-app/kind"], t.annotations.readOnlyHint, t.annotations.destructiveHint],
      ]),
    );
    const read = ["read", true, undefined];
    const replace = ["write", false, true];
    expect(kinds).toEqual({
      list_sites: read,
      list_files: read,
      read_file: read,
      show_log: read,
      publish_files: replace,
      upload_link: replace,
      go_back: replace,
      restart_site: ["write", false, false],
    });
    // CustosHome asks by itself: nothing of our own question reaches it.
    expect(JSON.stringify(body)).not.toContain("confirmation");
  });

  it("asks before a change of the assistant when the admin wants that", async () => {
    await signIn();
    const { key } = await json<{ key: string }>(send("/api/assistant", "POST", {}));
    expect(await json(send("/api/assistant", "PUT", { asks: true }))).toEqual({ asks: true });
    expect((await send("/api/assistant", "PUT", { asks: "no" }))?.status).toBe(422);
    const { body } = await mcp(key, "tools/list");
    const inputs = (name: string) =>
      Object.keys(
        body.result.tools.find((t: { name: string }) => t.name === name).inputSchema.properties,
      );
    expect(inputs("publish_files")).toContain("confirmation_token");
    expect(inputs("read_file")).not.toContain("confirmation_token");

    const tokenOf = (text: string) => /"confirmation_token": "([^"]+)"/u.exec(text)?.[1] ?? "";
    const change = (text: string) => ({
      site: "garden",
      note: "herbs",
      files: [
        { path: "site.json", text: manifest() },
        { path: "public/index.html", text },
      ],
    });
    const asked = await tool(key, "publish_files", change("One"));
    expect(asked.text).toContain('Creates the site "Garden" (garden)');
    expect(asked.text).toContain("It opens at home only");
    expect(asked.text).toContain("New files (2): site.json, public/index.html");
    expect(app.sites.has("garden")).toBe(false);
    // The token holds for this input only, and a wrong try uses it up.
    const confirmed = { ...change("One"), confirmation_token: tokenOf(asked.text) };
    expect((await tool(key, "publish_files", { ...confirmed, note: "other" })).failed).toBe(true);
    expect((await tool(key, "publish_files", confirmed)).failed).toBe(true);
    const again = tokenOf((await tool(key, "publish_files", change("One"))).text);
    const yes = { ...change("One"), confirmation_token: again };
    expect((await tool(key, "publish_files", yes)).text).toMatch(/^Published/u);
    expect((await tool(key, "publish_files", yes)).failed).toBe(true);
    expect(app.sites.info("garden").current).toBe(1);

    // Reading needs no question; what cannot work is refused before anybody is asked.
    expect((await tool(key, "list_sites")).text).toMatch(/^garden/u);
    expect((await tool(key, "go_back", { site: "garden", version: 7 })).failed).toBe(true);
    expect((await tool(key, "restart_site", { site: "attic" })).failed).toBe(true);

    // A site that has changed since the preview needs a new one.
    const two = await tool(key, "publish_files", change("Two"));
    expect(two.text).toContain("Changed files (1): public/index.html");
    await upload({ "site.json": manifest(), "public/index.html": "Person" });
    const late = { ...change("Two"), confirmation_token: tokenOf(two.text) };
    expect((await tool(key, "publish_files", late)).text).toContain("has changed since");
    const back = { site: "garden", version: 1 };
    const question = await tool(key, "go_back", back);
    expect(question.text).toContain("from version 2 to version 1");
    await tool(key, "go_back", { ...back, confirmation_token: tokenOf(question.text) });
    expect(app.sites.info("garden").current).toBe(1);
    const link = await tool(key, "upload_link", { site: "garden", note: "zip" });
    expect(link.text).not.toContain("/upload/");
    expect(link.text).toContain("without a further question");

    // The choice belongs to the admin and stays with a new key; nobody else may change it.
    const fresh = await json<{ key: string }>(send("/api/assistant", "POST", {}));
    expect((await tool(fresh.key, "restart_site", { site: "garden" })).text).toMatch(/^Nothing/u);
    await send("/api/assistant", "PUT", { asks: false });
    expect((await tool(fresh.key, "restart_site", { site: "garden" })).text).toMatch(/^garden/u);
  });

  it("binds every route of the app to an area", () => {
    expect(
      unboundRoutes(app.rules, [
        { method: "GET", path: "/api/sites" },
        { method: "PUT", path: "/api/sites/garden/settings" },
        { method: "POST", path: "/api/sites/_check" },
        { method: "PUT", path: "/api/inbox" },
        { method: "PUT", path: "/api/rights/garden" },
        { method: "PUT", path: "/api/roles/some/people/one" },
        { method: "PUT", path: "/api/sites/garden/inbox" },
        { method: "PUT", path: "/api/sites/garden/published" },
        { method: "POST", path: "/api/assistant" },
      ]),
    ).toEqual([]);
  });
});
