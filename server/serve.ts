/**
 * `/s/<id>/…` for signed-in people: files as they are, everything else to the site's own process. The process never
 * sees DomusPagina's session cookie; it learns the person's name from `x-site-user`.
 */
import { createReadStream, existsSync, realpathSync, statSync } from "node:fs";
import { extname, join, sep } from "node:path";
import { Readable } from "node:stream";
import { safePath } from "../shared/sites.ts";
import type { Sites } from "./sites.ts";

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".csv": "text/csv; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".pdf": "application/pdf",
  ".webmanifest": "application/manifest+json",
};
const SAFE = { "x-content-type-options": "nosniff", "referrer-policy": "same-origin" } as const;
const HOP = new Set([
  "connection",
  "keep-alive",
  "transfer-encoding",
  "upgrade",
  "te",
  "trailer",
  "host",
  "cookie",
  "authorization",
  "content-length",
  "proxy-authorization",
  "accept-encoding",
]);

function file(sites: Sites, id: string, path: string, head: boolean): Response | null {
  const folder = sites.publicFolder(id);
  const name = path === "" || path.endsWith("/") ? `${path}index.html` : path;
  if (!safePath(name)) return null;
  const at = join(folder, name);
  if (!existsSync(at) || !statSync(at).isFile()) return null;
  // A version holds no links, but the disk may be edited by hand.
  if (!realpathSync(at).startsWith(realpathSync(folder) + sep)) return null;
  const { size, mtimeMs } = statSync(at);
  return new Response(head ? null : (Readable.toWeb(createReadStream(at)) as ReadableStream), {
    headers: {
      ...SAFE,
      "content-type": TYPES[extname(at).toLowerCase()] ?? "application/octet-stream",
      "content-length": String(size),
      "last-modified": new Date(mtimeMs).toUTCString(),
      "cache-control": "no-cache",
    },
  });
}

export async function serveSite(sites: Sites, request: Request, user: string): Promise<Response> {
  const url = new URL(request.url);
  const [, id = "", rest] = /^\/s\/([^/]+)(\/.*)?$/u.exec(url.pathname) ?? [];
  if (!sites.has(id)) return new Response("There is no such site.", { status: 404 });
  // With the slash, relative addresses in the page stay inside the site.
  if (rest === undefined)
    return new Response(null, { status: 308, headers: { location: `/s/${id}/${url.search}` } });
  const method = request.method;
  if (method === "GET" || method === "HEAD") {
    let path: string;
    try {
      path = decodeURIComponent(rest.slice(1));
    } catch {
      return new Response("Not found.", { status: 404 });
    }
    const found = file(sites, id, path, method === "HEAD");
    if (found) return found;
  }
  if (!sites.manifest(id).start) return new Response("Not found.", { status: 404 });
  const port = sites.port(id);
  if (port === null)
    return new Response("This site is not running at the moment.", { status: 503, headers: SAFE });

  const headers = new Headers();
  for (const [key, value] of request.headers)
    if (!HOP.has(key) && !key.startsWith("x-site-")) headers.set(key, value);
  headers.set("x-site-user", encodeURIComponent(user));
  headers.set("x-site-base", `/s/${id}/`);
  try {
    const answer = await fetch(`http://127.0.0.1:${port}${rest}${url.search}`, {
      method,
      headers,
      redirect: "manual",
      signal: request.signal,
      ...(method === "GET" || method === "HEAD" ? {} : { body: request.body, duplex: "half" }),
    } as RequestInit);
    const out = new Headers(SAFE);
    for (const [key, value] of answer.headers)
      // A site sets no cookies: they would hold for DomusPagina as a whole.
      if (!HOP.has(key) && key !== "set-cookie" && key !== "content-encoding") out.set(key, value);
    return new Response(answer.body, { status: answer.status, headers: out });
  } catch {
    return new Response("The site did not answer.", { status: 502, headers: SAFE });
  }
}
