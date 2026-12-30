/**
 * The second port, for the home network only: it serves the sites that are open without sign-in at home, and nothing
 * else of DomusPagina. The reverse proxy forwards to the first port, so what arrives here did not come through it.
 * Anything that does not look like a direct visit from home counts as the internet and is refused.
 *
 * With a certificate the port speaks https, and only https: when the certificate cannot be used, the port stays
 * closed instead of going on without encryption. A renewed certificate is taken over by itself.
 */
import { X509Certificate } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { createServer as createSecureServer } from "node:https";
import { createSecureContext } from "node:tls";
import { isPrivate, nodeListener, type Handler } from "@basis-app/server";
import type { Logger } from "@basis-app/workbench/server";
import { record } from "./events.ts";

/** What proxies and tunnels add. One of them is enough: behind a proxy nobody can tell where a visitor is. */
const PROXY_HEADERS = [
  "forwarded",
  "via",
  "x-forwarded-for",
  "x-forwarded-host",
  "x-forwarded-proto",
  "x-real-ip",
  "cf-connecting-ip",
] as const;

/** Why a request does not count as one from home; `null`: it does. `address` is the one of the connection. */
export function notFromHome(headers: Headers, address: string): "proxy" | "address" | null {
  if (PROXY_HEADERS.some((name) => headers.has(name))) return "proxy";
  return isPrivate(address) ? null : "address";
}

export interface CertificateFiles {
  /** The certificate with its chain, as PEM. */
  readonly cert: string | undefined;
  /** Its private key, as PEM. */
  readonly key: string | undefined;
}

interface Pair {
  readonly cert: string;
  readonly key: string;
}

/** Reads both files and checks that they belong together; throws when they cannot be used. */
function readPair({ cert, key }: CertificateFiles): Pair {
  if (!cert || !key) throw new Error("HOME_CERT and HOME_KEY are needed together");
  const pair = { cert: readFileSync(cert, "utf8"), key: readFileSync(key, "utf8") };
  createSecureContext(pair);
  return pair;
}

export interface HomeOptions {
  readonly handler: Handler;
  readonly port: number;
  /** Without it the port speaks plain http. */
  readonly certificate: CertificateFiles | null;
  readonly logger: Logger;
  /** How often the files are read again; a minute unless a test says otherwise. */
  readonly every?: number;
}

/** Opens the port. Trouble here never stops DomusPagina itself. Returns how to close it. */
export function listenHome({ handler, port, certificate, logger, every = 60_000 }: HomeOptions) {
  const failed = (error: unknown) =>
    record(logger, "error", "home-port-failed", { port, error: String(error) });
  // No proxy is trusted here, so the handler gets the address of the connection itself.
  const listener = nodeListener(handler, {
    trust: false,
    onError: (e) => logger.error("A request on the port for the home failed", { error: String(e) }),
  });
  if (!certificate) {
    const server = createServer(listener).on("error", failed).listen(port);
    return () => void server.close();
  }

  const server = createSecureServer(listener).on("error", failed);
  let used: Pair | null = null;
  let failures = 0;
  const look = () => {
    try {
      const pair = readPair(certificate);
      failures = 0;
      if (pair.cert === used?.cert && pair.key === used.key) return;
      server.setSecureContext(pair);
      if (!used) server.listen(port);
      used = pair;
      const { validTo } = new X509Certificate(pair.cert);
      const until = new Date(validTo).toISOString().slice(0, 10);
      const over = Date.parse(validTo) < Date.now();
      record(logger, over ? "warn" : "info", over ? "home-cert-over" : "home-cert", { until });
    } catch (e) {
      failures += 1;
      // While a renewal writes one file after the other they do not fit for a moment: that is not worth a word.
      if (failures === (used ? 2 : 1))
        record(logger, "error", used ? "home-cert-kept" : "home-cert-failed", {
          error: e instanceof Error ? e.message : String(e),
        });
    }
  };
  look();
  const timer = setInterval(look, every);
  timer.unref();
  return () => {
    clearInterval(timer);
    server.close();
  };
}
