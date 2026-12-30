/** The JSON routes of the areas "roles" and "rights" (the matrix). The Workbench's guard has checked the right before. */
import type { Store } from "@basis-app/server";
import type { Logger } from "@basis-app/workbench/server";
import { EVERYONE, HOME, PUBLIC, type HomePort, type RolesAnswer } from "../shared/access.ts";
import { record } from "./events.ts";
import type { Roles } from "./roles.ts";
import { inWords, json } from "./site-routes.ts";
import { SiteError, type Sites } from "./sites.ts";

export function createRoleRoutes({
  roles,
  sites,
  accounts,
  home,
  logger,
}: {
  readonly roles: Roles;
  readonly sites: Sites;
  readonly accounts: Store["accounts"];
  readonly home: HomePort | null;
  readonly logger: Logger;
}) {
  /** One field of the matrix. */
  const setAccess = async (site: string, column: unknown, on: boolean) => {
    if (!sites.has(site)) throw new SiteError("There is no such site.", 404);
    const about = { site, name: sites.manifest(site).name };
    if (column === PUBLIC) {
      sites.setAccess(site, (access) => ({ ...access, public: on }));
      record(logger, on ? "warn" : "info", on ? "access-public" : "access-not-public", about);
      return;
    }
    if (column === HOME) {
      sites.setAccess(site, (access) => ({ ...access, home: on }));
      record(logger, on ? "warn" : "info", on ? "access-home" : "access-not-home", about);
      return;
    }
    const role = (await roles.list()).find((r) => r.id === column);
    if (column !== EVERYONE && !role) throw new SiteError("There is no such role.", 404);
    const id = role?.id ?? EVERYONE;
    sites.setAccess(site, (access) => {
      const others = access.roles.filter((r) => r !== id);
      return { ...access, roles: on ? [...others, id] : others };
    });
    if (role)
      record(logger, "info", on ? "access-role" : "access-not-role", { ...about, role: role.name });
    else record(logger, "info", on ? "access-everyone" : "access-not-everyone", about);
  };

  return inWords(logger, async (request) => {
    const { pathname } = new URL(request.url);
    const method = request.method;
    const body = async () => (await request.json()) as Record<string, unknown>;
    /** A field is ticked or not; anything else is a mistake, not a "no". */
    const ticked = (value: unknown): boolean => {
      if (typeof value !== "boolean") throw new SiteError('"on" must be true or false.');
      return value;
    };

    if (method === "GET" && (pathname === "/api/roles" || pathname === "/api/rights"))
      return json({
        home,
        roles: await roles.list(),
        people: (await accounts.list()).map(({ id, name, email, locked }) => ({
          id,
          name,
          email,
          locked,
        })),
        sites: sites.list().map(({ id, name, access }) => ({ id, name, access })),
      } satisfies RolesAnswer);
    if (pathname === "/api/roles") {
      if (method === "POST") {
        const role = await roles.create((await body()).name);
        record(logger, "info", "role-new", { role: role.name });
        return json(role, 201);
      }
      return null;
    }
    const [, site] = /^\/api\/rights\/([a-z][a-z0-9-]*)$/u.exec(pathname) ?? [];
    if (site) {
      if (method !== "PUT") return null;
      const { column, on } = await body();
      await setAccess(site, column, ticked(on));
      return json({});
    }
    const [, id = "", person] =
      /^\/api\/roles\/([\w-]{1,60})(?:\/people\/([\w-]{1,100}))?$/u.exec(pathname) ?? [];
    if (!id) return null;
    if (person) {
      if (method !== "PUT") return null;
      const on = ticked((await body()).on);
      if (on && !(await accounts.get(person))) throw new SiteError("There is no such user.", 404);
      const role = await roles.put(id, person, on);
      record(logger, "info", on ? "role-joined" : "role-left", { role: role.name });
      return json(role);
    }
    if (method === "PUT") {
      const { role, before } = await roles.rename(id, (await body()).name);
      record(logger, "info", "role-renamed", { role: role.name, before });
      return json(role);
    }
    if (method === "DELETE") {
      const role = await roles.remove(id);
      sites.forgetRole(id);
      record(logger, "info", "role-removed", { role: role.name });
      return json({});
    }
    return null;
  });
}
