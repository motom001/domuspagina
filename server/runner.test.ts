import { existsSync, mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { LIMITS, Runner, type Limits, type Tell } from "./runner.ts";
import { serveSite } from "./serve.ts";
import { readMb } from "./settings.ts";
import { NEW_SITE } from "../shared/access.ts";
import type { Sites } from "./sites.ts";

/** A made-up site; its server does at each address what the test wants to see. */
const SERVER = `
import { createServer } from "node:http";
import { openSync, writeFileSync } from "node:fs";
const data = process.env.SITE_DATA;
createServer(async (req, res) => {
  const path = req.url.slice(1);
  if (path === "burn") { res.end("ok"); return void setTimeout(() => { for (;;); }, 50); }
  if (path === "big") {
    try { writeFileSync(data + "/big", Buffer.alloc(3 * 1024 * 1024)); return res.end("written"); }
    catch (e) { return res.end(e.code); }
  }
  if (path === "small") {
    for (let i = 0; i < 4; i++) writeFileSync(data + "/small-" + i, Buffer.alloc(700 * 1024));
    return res.end("ok");
  }
  if (path === "open") {
    const open = [];
    try { for (;;) open.push(openSync(data)); } catch (e) { return res.end(e.code + (open.length < 200)); }
  }
  if (path === "silent") return;
  if (path === "live") {
    res.write("one ");
    return void setTimeout(() => res.end("two"), 600);
  }
  let body = "";
  for await (const piece of req) body += piece;
  res.end("fine" + body);
}).listen(Number(process.env.SITE_PORT), "127.0.0.1");
`;

describe("the server of a site", () => {
  let folder = "";
  let runner: Runner;
  let told: Parameters<Tell>[0][] = [];
  const limits: Limits = { ...LIMITS, dataMb: 2, openFiles: 200, lookMs: 100, cpuMs: 400 };

  const run = async (more: Partial<Limits> = {}) => {
    const program = {
      folder,
      start: join(folder, "server.mjs"),
      data: join(folder, "data"),
      env: {},
    };
    runner = new Runner(program, [], (what) => told.push(what), { ...limits, ...more });
    await runner.start();
  };
  const ask = async (path = "") =>
    (
      await fetch(`http://127.0.0.1:${runner.port}/${path}`, { signal: AbortSignal.timeout(5000) })
    ).text();

  beforeEach(() => {
    told = [];
    folder = mkdtempSync(join(tmpdir(), "domuspagina-runner-"));
    mkdirSync(join(folder, "data"));
    writeFileSync(join(folder, "server.mjs"), SERVER);
  });
  afterEach(async () => {
    await runner.stop();
    rmSync(folder, { recursive: true, force: true });
  });

  it("keeps running when it does nothing unusual", async () => {
    await run();
    await new Promise((resolve) => setTimeout(resolve, 900));
    expect(await ask()).toBe("fine");
    expect(runner.state).toBe("running");
    expect(told).toEqual([]);
  });

  // The CPU time comes from /proc, which only Linux has.
  it.runIf(existsSync("/proc/self/stat"))(
    "is stopped after a while at full load",
    async () => {
      await run();
      const { port } = runner;
      await ask("burn");
      await vi.waitFor(() => expect(told).toEqual(["over-cpu"]), { timeout: 15_000, interval: 50 });
      expect(runner.state).toBe("starting");
      expect(runner.log.join("\n")).toContain("kept the CPU busy");
      // An endless loop hears no SIGTERM; it is gone all the same.
      await vi.waitFor(() => expect(fetch(`http://127.0.0.1:${port}/`)).rejects.toThrow(), {
        timeout: 10_000,
        interval: 200,
      });
    },
    30_000,
  );

  it.runIf(process.platform !== "win32")("cannot write one file over the limit", async () => {
    await run({ lookMs: 60_000 });
    expect(await ask("big")).toBe("EFBIG");
    expect(statSync(join(folder, "data", "big")).size).toBeLessThanOrEqual(2 * 1024 * 1024);
    expect(await ask("open")).toBe("EMFILEtrue");
  });

  it("is stopped when its folder holds too much, and starts once it is cleared", async () => {
    await run();
    await ask("small");
    await vi.waitFor(() => expect(told).toEqual(["over-data"]), { timeout: 5000 });
    expect(runner.state).toBe("failed");
    expect(runner.log.at(-1)).toContain("more than 2 MB");
    await runner.stop();
    await expect(run()).rejects.toThrow("more than 2 MB");
    rmSync(join(folder, "data", "small-0"));
    rmSync(join(folder, "data", "small-1"));
    await run();
    expect(await ask()).toBe("fine");
  });

  it("has only so long until an answer begins, but may go on as long as it likes", async () => {
    await run();
    const sites = {
      manifest: () => ({ start: "server.mjs" }),
      access: () => NEW_SITE,
      port: () => runner.port,
      publicFolder: () => folder,
    };
    const visit = (path: string, init?: RequestInit) =>
      serveSite(
        sites as unknown as Sites,
        new Request(`http://app.invalid/s/garden/${path}`, init),
        { signedIn: false, name: null, email: null, roles: [] },
        "external",
        300,
      );
    expect((await visit("silent")).status).toBe(504);
    expect(await (await visit("live")).text()).toBe("one two");
    // Somebody with a slow connection sends longer than that.
    const slow = new ReadableStream<Uint8Array>({
      async start(out) {
        for (const piece of ["a", "b", "c"]) {
          out.enqueue(Buffer.from(piece));
          await new Promise((resolve) => setTimeout(resolve, 200));
        }
        out.close();
      },
    });
    const sent = await visit("send", { method: "POST", body: slow, duplex: "half" } as RequestInit);
    expect(await sent.text()).toBe("fineabc");
  });

  it("takes another size only as a whole number of MB", () => {
    expect(readMb("4096", 1024)).toBe(4096);
    for (const value of [undefined, "", "0", "-5", "2 GB", "1.5"])
      expect(readMb(value, 1024)).toBe(1024);
  });
});
