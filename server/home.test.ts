import { execFileSync } from "node:child_process";
import { X509Certificate } from "node:crypto";
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connect } from "node:tls";
import type { Logger } from "@basis-app/workbench/server";
import { homeAddress } from "../shared/access.ts";
import { listenHome } from "./home.ts";

const freePort = () =>
  new Promise<number>((done) => {
    const server = createServer().listen(0, () => {
      const { port } = server.address() as AddressInfo;
      server.close(() => done(port));
    });
  });

describe("the port for the home network with a certificate", () => {
  let folder = "";
  let close = () => {};
  const events: unknown[] = [];
  const note = (_: string, details?: object) =>
    void events.push((details as { event?: string } | undefined)?.event);
  const logger = { debug: note, info: note, warn: note, error: note } as unknown as Logger;
  const file = (name: string) => join(folder, name);
  const make = (name: string) =>
    execFileSync(
      "openssl",
      `req -x509 -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes -days 30 -subj /CN=${name}.example.org -addext subjectAltName=DNS:home.example.org -keyout ${file(`${name}.key`)} -out ${file(`${name}.crt`)}`.split(
        " ",
      ),
      { stdio: "ignore" },
    );
  const use = (name: string) => {
    copyFileSync(file(`${name}.crt`), file("cert.pem"));
    copyFileSync(file(`${name}.key`), file("key.pem"));
  };
  /** The name in the certificate the port shows, or `null` when it does not answer. */
  const shown = (port: number) =>
    new Promise<string | null>((done) => {
      const ca = ["one.crt", "two.crt"].map((name) => readFileSync(file(name)));
      const servername = "home.example.org";
      const socket = connect({ port, host: "127.0.0.1", servername, ca }, () => {
        done(new X509Certificate(socket.getPeerCertificate().raw).subject);
        socket.destroy();
      }).on("error", () => done(null));
    });
  const open = async () => {
    const port = await freePort();
    close = listenHome({
      handler: async () => new Response("Hi"),
      port,
      certificate: { cert: file("cert.pem"), key: file("key.pem") },
      logger,
      every: 20,
    });
    return port;
  };

  beforeEach(() => {
    events.length = 0;
    folder = mkdtempSync(join(tmpdir(), "domuspagina-home-"));
    make("one");
    make("two");
  });
  afterEach(() => {
    close();
    rmSync(folder, { recursive: true, force: true });
  });

  it("takes over a renewed certificate, and keeps the old one while the new one is broken", async () => {
    use("one");
    const port = await open();
    await vi.waitFor(async () => expect(await shown(port)).toBe("CN=one.example.org"));
    // Never without encryption.
    await expect(fetch(`http://127.0.0.1:${port}/`)).rejects.toThrow();

    writeFileSync(file("cert.pem"), "broken");
    await vi.waitFor(() => expect(events).toContain("home-cert-kept"));
    expect(await shown(port)).toBe("CN=one.example.org");

    use("two");
    await vi.waitFor(async () => expect(await shown(port)).toBe("CN=two.example.org"));
    expect(events.filter((e) => e === "home-cert-kept")).toHaveLength(1);
  });

  it("stays closed until certificate and key fit together", async () => {
    use("one");
    copyFileSync(file("two.key"), file("key.pem"));
    const port = await open();
    expect(events).toEqual(["home-cert-failed"]);
    expect(await shown(port)).toBeNull();
    await expect(fetch(`http://127.0.0.1:${port}/`)).rejects.toThrow();
    use("one");
    await vi.waitFor(async () => expect(await shown(port)).toBe("CN=one.example.org"));
  });

  it("shows the address of a site at home", () => {
    const at = (port: number, https: boolean, url: string | null = null) =>
      homeAddress({ port, https, url }, "host", "garden");
    expect(at(3001, false)).toBe("http://host:3001/s/garden/");
    expect(at(80, false)).toBe("http://host/s/garden/");
    expect(at(443, true)).toBe("https://host/s/garden/");
    expect(at(443, true, "https://hall.example.org")).toBe("https://hall.example.org/s/garden/");
  });
});
