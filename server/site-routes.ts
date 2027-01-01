/** The JSON routes of the areas "sites", "inbox" and "assistant". The Workbench's guard has checked the right before. */
import { requireFresh, type Actor } from "@basis-app/server";
import type { Logger } from "@basis-app/workbench/server";
import { isWay, type HomePort, type Way } from "../shared/access.ts";
import { isInboxMode, type SitesAnswer } from "../shared/sites.ts";
import { record, size } from "./events.ts";
import type { InboxChoice } from "./inbox.ts";
import type { Keys } from "./keys.ts";
import type { Roles } from "./roles.ts";
import { LIMITS, SiteError, unzip, type Files, type Sites } from "./sites.ts";

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });

type Route = (request: Request) => Promise<Response | null>;
/** A problem the person can solve comes back in words. */
export const inWords =
  (logger: Logger, route: Route): Route =>
  async (request) => {
    try {
      return await route(request);
    } catch (e) {
      if (e instanceof SiteError) {
        if (request.method !== "GET")
          record(logger, "warn", "change-refused", { reason: e.message.split("\n")[0] });
        return json({ error: e.message }, e.status);
      }
      throw e;
    }
  };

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

/** The files of an uploaded ZIP, with an entry in the log. */
export async function readUpload(request: Request, logger: Logger): Promise<Files> {
  const data = await readZipBody(request);
  const files = unzip(data);
  record(logger, "info", "uploaded", { size: size(data.byteLength), files: files.size });
  return files;
}

export function createSiteRoutes({
  sites,
  keys,
  inbox,
  roles,
  home,
  publicUrl,
  external,
  wayOf,
  authenticate,
  logger,
}: {
  readonly sites: Sites;
  readonly keys: Keys;
  readonly inbox: InboxChoice;
  readonly roles: Roles;
  readonly home: HomePort | null;
  readonly publicUrl: string;
  /** The address from outside, when a person has set it. */
  readonly external: string | null;
  readonly wayOf: (request: Request) => Way;
  readonly authenticate: (request: Request) => Promise<Actor | null>;
  readonly logger: Logger;
}) {
  const isFresh = async (request: Request): Promise<boolean> => {
    const actor = await authenticate(request);
    if (!actor) return false;
    try {
      requireFresh(actor);
      return true;
    } catch {
      return false;
    }
  };

  return inWords(logger, async (request) => {
    const { pathname } = new URL(request.url);
    const method = request.method;
    const body = async () => (await request.json()) as Record<string, unknown>;

    if (pathname === "/api/assistant") {
      if (method === "GET")
        return json({ made: await keys.made(), asks: await keys.asks(), address: publicUrl });
      // Whoever has the key can publish sites, so an old session is not enough to replace or remove it, or to let it
      // change something without a question.
      if (!(await isFresh(request))) return json({ error: "not-fresh" }, 403);
      if (method === "POST") {
        const key = await keys.create();
        record(logger, "info", "key-made");
        return json({ key, made: await keys.made() });
      }
      if (method === "PUT") {
        const { asks } = await body();
        if (typeof asks !== "boolean") throw new SiteError("There is no such choice.");
        await keys.setAsks(asks);
        record(logger, "info", asks ? "assistant-asks" : "assistant-asks-not");
        return json({ asks });
      }
      if (method === "DELETE") {
        await keys.remove();
        record(logger, "info", "key-removed");
        return json({ made: null });
      }
      return null;
    }
    if (pathname === "/api/inbox") {
      if (method === "GET") return json({ mode: await inbox.get() });
      if (method === "PUT") {
        const { mode } = await body();
        if (!isInboxMode(mode)) throw new SiteError("There is no such choice.");
        await inbox.set(mode);
        record(logger, "info", `inbox-${mode}`);
        return json({ mode });
      }
      return null;
    }
    if (pathname === "/api/sites" && method === "GET")
      return json({
        sites: sites.list(),
        waiting: sites.waiting(),
        roles: (await roles.list()).map(({ id, name }) => ({ id, name })),
        home,
        external,
        here: wayOf(request),
        inbox: await inbox.get(),
      } satisfies SitesAnswer);
    if (pathname === "/api/sites" && method === "POST")
      return json(await sites.publish(await readUpload(request, logger), { from: "person" }), 201);
    if (pathname === "/api/sites/_check" && method === "POST")
      return json({ found: await sites.check() });
    const waiting = /^\/api\/sites\/_inbox\/([^/]+)$/u.exec(pathname);
    if (waiting && method === "POST")
      return json(await sites.takeOver(decodeURIComponent(waiting[1] ?? "")), 201);

    const [, id = "", what] =
      /^\/api\/sites\/([a-z][a-z0-9-]*)(?:\/(log|restart|version|settings|inbox|offline|published))?$/u.exec(
        pathname,
      ) ?? [];
    if (!id) return null;
    if (!what && method === "DELETE") {
      await sites.remove(id);
      return json({});
    }
    if (what === "log" && method === "GET") return json({ lines: sites.log(id) });
    if (what === "restart" && method === "POST") return json(await sites.restart(id));
    if (what === "version" && method === "POST")
      return json(await sites.goBack(id, Number((await body()).number)));
    if (what === "inbox" && method === "PUT") {
      const { mode } = await body();
      if (mode !== null && !isInboxMode(mode)) throw new SiteError("There is no such choice.");
      return json(await sites.setInbox(id, mode));
    }
    if (what === "offline" && method === "PUT") {
      const { offline } = await body();
      if (typeof offline !== "boolean") throw new SiteError("There is no such choice.");
      return json(await sites.setOffline(id, offline));
    }
    if (what === "published" && method === "PUT") {
      const { way, on } = await body();
      if (!isWay(way) || typeof on !== "boolean") throw new SiteError("There is no such choice.");
      sites.setAccess(id, (access) => ({ ...access, [way]: { ...access[way], on } }));
      record(logger, "info", on ? `published-${way}` : `not-published-${way}`, {
        site: id,
        name: sites.manifest(id).name,
      });
      return json(sites.info(id));
    }
    if (what === "settings" && method === "PUT") {
      const values: Record<string, string | null> = {};
      for (const [key, value] of Object.entries(await body()))
        values[key] = typeof value === "string" ? value : null;
      return json(await sites.configure(id, values));
    }
    return null;
  });
}
