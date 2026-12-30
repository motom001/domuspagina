/** The JSON routes of the areas "sites" and "assistant". The Workbench's guard has checked the right before. */
import type { Keys } from "./keys.ts";
import { LIMITS, SiteError, unzip, type Sites } from "./sites.ts";

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });

/** The body as bytes, refused as soon as it is too long. */
export async function readZipBody(request: Request): Promise<Uint8Array> {
  const parts: Uint8Array[] = [];
  let size = 0;
  if (request.body)
    for await (const part of request.body as unknown as AsyncIterable<Uint8Array>) {
      size += part.byteLength;
      if (size > LIMITS.zip) throw new SiteError("The ZIP file is too large.", 413);
      parts.push(part);
    }
  return Buffer.concat(parts);
}

export function createSiteRoutes({
  sites,
  keys,
  publicUrl,
}: {
  readonly sites: Sites;
  readonly keys: Keys;
  readonly publicUrl: string;
}) {
  const route = async (request: Request): Promise<Response | null> => {
    const { pathname } = new URL(request.url);
    const method = request.method;
    const body = async () => (await request.json()) as Record<string, unknown>;

    if (pathname === "/api/assistant") {
      if (method === "GET") return json({ made: await keys.made(), address: publicUrl });
      if (method === "POST") return json({ key: await keys.create(), made: await keys.made() });
      if (method === "DELETE") {
        await keys.remove();
        return json({ made: null });
      }
      return null;
    }
    if (pathname === "/api/sites" && method === "GET")
      return json({ sites: sites.list(), waiting: sites.waiting() });
    if (pathname === "/api/sites" && method === "POST")
      return json(await sites.publish(unzip(await readZipBody(request)), { from: "person" }), 201);
    const inbox = /^\/api\/sites\/_inbox\/([^/]+)$/u.exec(pathname);
    if (inbox && method === "POST")
      return json(await sites.takeOver(decodeURIComponent(inbox[1] ?? "")), 201);

    const [, id = "", what] =
      /^\/api\/sites\/([a-z][a-z0-9-]*)(?:\/(log|restart|version|settings))?$/u.exec(pathname) ??
      [];
    if (!id) return null;
    if (!what && method === "DELETE") {
      await sites.remove(id);
      return json({});
    }
    if (what === "log" && method === "GET") return json({ lines: sites.log(id) });
    if (what === "restart" && method === "POST") return json(await sites.restart(id));
    if (what === "version" && method === "POST")
      return json(await sites.goBack(id, Number((await body()).number)));
    if (what === "settings" && method === "PUT") {
      const values: Record<string, string | null> = {};
      for (const [key, value] of Object.entries(await body()))
        values[key] = typeof value === "string" ? value : null;
      return json(await sites.configure(id, values));
    }
    return null;
  };
  /** A problem the person can solve comes back in words. */
  return async (request: Request): Promise<Response | null> => {
    try {
      return await route(request);
    } catch (e) {
      if (e instanceof SiteError) return json({ error: e.message }, e.status);
      throw e;
    }
  };
}
