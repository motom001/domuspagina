/**
 * `/s/<id>/…` for people who may open the site (checked before, in `app.ts`): files as they are, everything else to
 * the site's own process. The process never sees DomusPagina's session cookie; it learns who is there from the
 * `x-site-…` headers. The page in the browser asks `_person` for the same.
 */
import { createReadStream, existsSync, realpathSync, statSync } from "node:fs";
import { extname, join, sep } from "node:path";
import { Readable } from "node:stream";
import type { Visitor, Way } from "../shared/access.ts";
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
/** So long the server of a site may take until its answer begins. How long the answer then goes on is its own business. */
const ANSWER_MS = 120_000;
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

function file(
  sites: Sites,
  id: string,
  path: string,
  head: boolean,
  open: boolean,
): Response | null {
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
      "cache-control": open ? "no-cache" : "private, no-cache",
    },
  });
}

export async function serveSite(
  sites: Sites,
  request: Request,
  visitor: Visitor,
  way: Way,
  answerMs = ANSWER_MS,
): Promise<Response> {
  const url = new URL(request.url);
  const [, id = "", rest] = /^\/s\/([^/]+)(\/.*)?$/u.exec(url.pathname) ?? [];
  // With the slash, relative addresses in the page stay inside the site.
  if (rest === undefined)
    return new Response(null, { status: 308, headers: { location: `/s/${id}/${url.search}` } });
  const method = request.method;
  // No file and no server of the site can take this address over.
  if (rest === "/_person")
    return Response.json(visitor, { headers: { ...SAFE, "cache-control": "no-store" } });
  if (method === "GET" || method === "HEAD") {
    let path: string;
    try {
      path = decodeURIComponent(rest.slice(1));
    } catch {
      return new Response("Not found.", { status: 404 });
    }
    const found = file(sites, id, path, method === "HEAD", sites.access(id)[way].public);
    if (found) return found;
  }
  if (!sites.manifest(id).start) return new Response("Not found.", { status: 404 });
  const port = sites.port(id);
  if (port === null)
    return new Response("This site is not running at the moment.", { status: 503, headers: SAFE });

  const headers = new Headers();
  for (const [key, value] of request.headers)
    if (!HOP.has(key) && !key.startsWith("x-site-")) headers.set(key, value);
  headers.set("x-site-signed-in", visitor.signedIn ? "yes" : "no");
  if (visitor.signedIn) {
    headers.set("x-site-user", encodeURIComponent(visitor.name ?? ""));
    headers.set("x-site-email", encodeURIComponent(visitor.email ?? ""));
    headers.set("x-site-roles", visitor.roles.map(encodeURIComponent).join(","));
  }
  headers.set("x-site-base", `/s/${id}/`);
  const late = new AbortController();
  let answered = false;
  let timer = setTimeout(() => late.abort(), answerMs);
  // What the person sends may take longer: the time counts from its last piece.
  const sent = request.body?.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(piece, out) {
        clearTimeout(timer);
        if (!answered) timer = setTimeout(() => late.abort(), answerMs);
        out.enqueue(piece);
      },
    }),
  );
  try {
    const answer = await fetch(`http://127.0.0.1:${port}${rest}${url.search}`, {
      method,
      headers,
      redirect: "manual",
      signal: AbortSignal.any([request.signal, late.signal]),
      ...(method === "GET" || method === "HEAD" ? {} : { body: sent, duplex: "half" }),
    } as RequestInit);
    const out = new Headers(SAFE);
    for (const [key, value] of answer.headers)
      // A site sets no cookies: they would hold for DomusPagina as a whole.
      if (!HOP.has(key) && key !== "set-cookie" && key !== "content-encoding") out.set(key, value);
    return new Response(answer.body, { status: answer.status, headers: out });
  } catch {
    return late.signal.aborted
      ? new Response("The site did not answer in time.", { status: 504, headers: SAFE })
      : new Response("The site did not answer.", { status: 502, headers: SAFE });
  } finally {
    answered = true;
    clearTimeout(timer);
  }
}
