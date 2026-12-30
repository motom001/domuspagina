import { randomBytes } from "node:crypto";
import { memoryStore } from "@basis-app/server";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

describe("the version of the build", () => {
  const folder = mkdtempSync(join(tmpdir(), "domuspagina-"));
  afterEach(() => vi.unstubAllEnvs());
  afterAll(() => rmSync(folder, { recursive: true, force: true }));

  const reported = async () => {
    vi.resetModules();
    const { createApp } = await import("./app.ts");
    const app = createApp({
      store: memoryStore(),
      key: randomBytes(32),
      publicUrl: "http://app.invalid",
      sitesDir: join(folder, "sites"),
      inboxDir: join(folder, "inbox"),
      rescueDir: join(folder, "rescue"),
      out: () => {},
    });
    const answer = await app.handler(new Request("http://app.invalid/api/status"), {
      address: "127.0.0.1",
      origin: "http://app.invalid",
      https: false,
    });
    return ((await answer?.json()) as { version: string } | undefined)?.version;
  };

  it("is the image's own, so an open page notices a new image", async () => {
    vi.stubEnv("DOMUSPAGINA_VERSION", "0.1.1-next.202601020304");
    expect(await reported()).toBe("0.1.1-next.202601020304");
  });

  it("is the one of package.json without an image", async () => {
    vi.stubEnv("DOMUSPAGINA_VERSION", "");
    expect(await reported()).toMatch(/^\d+\.\d+\.\d+$/u);
  });
});
