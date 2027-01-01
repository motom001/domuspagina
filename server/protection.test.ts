import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { writeZip } from "@basis-app/packages";
import { memoryStore, setPasswordTestParameters } from "@basis-app/server";
import { createApp } from "./app.ts";
import { firstAdmin } from "./first-admin.ts";

const ORIGIN = "https://pages.example.org";
const PASSWORD = "a made-up password 42";
const HOUR = 3_600_000;
const SERVER = `
import { createServer } from "node:http";
createServer((req, res) => res.end("changed")).listen(Number(process.env.SITE_PORT), "127.0.0.1");
`;

describe("the protection of an admin who is signed in", () => {
  let app: ReturnType<typeof createApp>;
  let folder = "";
  let cookie = "";
  let now = 0;

  const call = (path: string, method = "GET", headers: HeadersInit = {}, body?: BodyInit) =>
    app.handler(
      new Request(`${ORIGIN}${path}`, {
        method,
        headers: { cookie, ...headers },
        ...(body === undefined ? {} : { body }),
      }),
      { address: "127.0.0.1", origin: ORIGIN, https: true },
    );
  const json = async <T>(answer: ReturnType<typeof call>) => (await answer)?.json() as Promise<T>;
  const own = { origin: ORIGIN };
  const signIn = async () => {
    const answer = await call(
      "/signin",
      "POST",
      { ...own, "content-type": "application/x-www-form-urlencoded" },
      new URLSearchParams({ email: "admin@example.org", password: PASSWORD }).toString(),
    );
    cookie = answer?.headers.get("set-cookie")?.split(";")[0] ?? "";
    return answer;
  };
  const site = () =>
    writeZip([
      ["site.json", Buffer.from('{"id":"garden","name":"Garden","start":"server.mjs"}')],
      ["server.mjs", Buffer.from(SERVER)],
    ]) as BodyInit;

  beforeAll(() => setPasswordTestParameters({ m: 64, t: 1, p: 1 }));
  afterAll(() => setPasswordTestParameters(null));
  beforeEach(async () => {
    cookie = "";
    now = Date.now();
    folder = mkdtempSync(join(tmpdir(), "domuspagina-"));
    app = createApp({
      store: memoryStore(),
      key: randomBytes(32),
      publicUrl: ORIGIN,
      sitesDir: join(folder, "sites"),
      inboxDir: join(folder, "inbox"),
      rescueDir: folder,
      out: () => {},
      clock: () => now,
    });
    await firstAdmin(app, ORIGIN, PASSWORD);
    await signIn();
  });
  afterEach(() => {
    app.sites.stop();
    rmSync(folder, { recursive: true, force: true });
  });

  it("holds back who still lacks a required second factor", async () => {
    const type = { ...own, "content-type": "application/json" };
    const required = JSON.stringify({ admin: true, person: true });
    const path = "/api/account/second-factor/requirement";
    expect((await call("/api/apps"))?.status).toBe(200);
    expect((await call(path, "PUT", type, required))?.status).toBe(200);
    // Past any time to get used to it, with a new sign-in.
    now += 60 * 24 * HOUR;
    await signIn();
    for (const closed of ["/api/apps", "/api/sites", "/api/workbench/frame", "/api/assistant"])
      expect((await call(closed))?.status, closed).toBe(401);
    for (const page of ["/", "/workbench", "/s/garden/"])
      expect((await call(page, "GET", { accept: "text/html" }))?.status, page).toBe(303);
    expect((await call("/signin/required"))?.status).toBe(200);
  });

  it("refuses changes sent by a page of another address", async () => {
    const foreign = [
      { origin: "https://pages.example.org:8443" },
      { origin: "http://pages.example.org" },
      { origin: "https://evil.example.com", "sec-fetch-site": "cross-site" },
      { origin: "null" },
      { "sec-fetch-site": "same-site" },
    ];
    for (const from of foreign) {
      const name = JSON.stringify(from);
      expect((await call("/api/sites", "POST", from, site()))?.status, name).toBe(403);
      expect((await call("/api/assistant", "POST", from))?.status, name).toBe(403);
      expect((await call("/api/assistant", "DELETE", from))?.status, name).toBe(403);
    }
    expect(app.sites.ids()).toEqual([]);
    expect(await (await call("/api/assistant"))?.json()).toMatchObject({ made: null });

    expect((await call("/api/sites", "POST", own, site()))?.status).toBe(201);
    app.sites.setAccess("garden", ({ internal }) => ({ internal, external: internal }));
    expect((await call("/s/garden/x", "POST", foreign[0], "x"))?.status).toBe(403);
    expect(await (await call("/s/garden/x", "POST", own, "x"))?.text()).toBe("changed");
    // Looking stays possible, and so does a program that is no browser.
    expect((await call("/api/sites", "GET", foreign[0]))?.status).toBe(200);
    expect((await call("/api/assistant", "POST"))?.status).toBe(200);
  });

  it("keeps the port for the home network to its own address", async () => {
    await call("/api/sites", "POST", own, site());
    const at = { on: true, public: true, roles: [] };
    app.sites.setAccess("garden", () => ({ internal: at, external: at }));
    const home = "http://192.168.1.5:3001";
    const send = (path: string, origin: string) =>
      app.home(
        new Request(`${home}${path}`, {
          method: "POST",
          headers: { origin, cookie: cookie.replace("__Host-", "") },
        }),
        { address: "192.168.1.9", origin: home, https: false },
      );
    for (const path of ["/s/garden/x", "/api/sites/_check"]) {
      expect((await send(path, home))?.status, path).toBe(200);
      for (const origin of ["https://evil.example.com", ORIGIN, "http://192.168.1.5:3000"])
        expect((await send(path, origin))?.status, `${path} ${origin}`).toBe(403);
    }
    // And nothing from home changes anything through the address from outside.
    expect((await call("/api/sites/_check", "POST", { origin: home }))?.status).toBe(403);
  });

  it("leaves the assistant's key and the upload links alone", async () => {
    const { key } = await json<{ key: string }>(call("/api/assistant", "POST", own));
    cookie = "";
    const from = { origin: "https://custoshome.example.org" };
    const answer = call(
      "/mcp",
      "POST",
      {
        ...from,
        authorization: `Bearer ${key}`,
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
      },
      JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name: "upload_link", arguments: { site: "garden", note: "x" } },
      }),
    );
    const { result } = await json<{ result: { content: [{ text: string }] } }>(answer);
    const { pathname } = new URL(result.content[0].text.split("\n")[0] ?? "");
    expect((await call(pathname, "PUT", from, site()))?.status).toBe(200);
  });

  it("wants a fresh sign-in before the assistant's key is replaced or removed", async () => {
    const made = async () => (await json<{ made: number | null }>(call("/api/assistant"))).made;
    expect((await call("/api/assistant", "POST", own))?.status).toBe(200);
    const before = await made();
    now += HOUR;
    for (const method of ["POST", "DELETE"]) {
      const refused = await call("/api/assistant", method, own);
      expect(refused?.status).toBe(403);
      expect(await refused?.json()).toEqual({ error: "not-fresh" });
    }
    expect(await made()).toBe(before);
    await signIn();
    expect((await call("/api/assistant", "DELETE", own))?.status).toBe(200);
    expect(await made()).toBeNull();
  });
});
