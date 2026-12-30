/** The roles and who is in them. They only decide who may open a site; managing DomusPagina is a right of its own. */
import { randomUUID } from "node:crypto";
import type { Store } from "@basis-app/server";
import { ROLE_LIMITS, sameName, type Role } from "../shared/access.ts";
import { TEXTS } from "../shared/texts.ts";
import { SiteError } from "./sites.ts";

const NAME = "domuspagina.roles";
/** The fixed role and the last columns have these names on the screen, so no role may look like them. */
const TAKEN = [TEXTS.en, TEXTS.de].flatMap((t) => [
  t["roles.everyone"],
  t["rights.home"],
  t["rights.public"],
]);

export function createRoles(settings: Store["settings"]) {
  const list = async () => ((await settings.get(NAME)) as readonly Role[] | null | undefined) ?? [];
  /** One change at a time, so none is lost. */
  let tail: Promise<unknown> = Promise.resolve();
  const change = <T>(work: (roles: readonly Role[]) => [readonly Role[], T]): Promise<T> => {
    const next = tail.then(async () => {
      const [roles, answer] = work(await list());
      await settings.set(NAME, roles);
      return answer;
    });
    tail = next.catch(() => {});
    return next;
  };
  const find = (roles: readonly Role[], id: string): Role => {
    const role = roles.find((r) => r.id === id);
    if (!role) throw new SiteError("There is no such role.", 404);
    return role;
  };
  const nameFor = (value: unknown, others: readonly Role[]): string => {
    const name = typeof value === "string" ? value.trim() : "";
    if (!name || name.length > ROLE_LIMITS.name || /\p{Cc}/u.test(name))
      throw new SiteError(`A role needs a name of at most ${ROLE_LIMITS.name} characters.`);
    if ([...TAKEN, ...others.map((r) => r.name)].some((other) => sameName(other, name)))
      throw new SiteError("There is a role with this name already.", 409);
    return name;
  };
  const swap = (roles: readonly Role[], role: Role) =>
    roles.map((r) => (r.id === role.id ? role : r));

  return {
    list,
    create: (name: unknown) =>
      change((roles) => {
        if (roles.length >= ROLE_LIMITS.roles)
          throw new SiteError(`There can be at most ${ROLE_LIMITS.roles} roles.`);
        const role: Role = { id: randomUUID(), name: nameFor(name, roles), people: [] };
        return [[...roles, role], role];
      }),
    rename: (id: string, name: unknown) =>
      change((roles) => {
        const before = find(roles, id);
        const others = roles.filter((r) => r.id !== id);
        const role = { ...before, name: nameFor(name, others) };
        return [swap(roles, role), { role, before: before.name }];
      }),
    /** Puts a person into the role or takes them out. */
    put: (id: string, person: string, on: boolean) =>
      change((roles) => {
        const before = find(roles, id);
        const people = before.people.filter((p) => p !== person);
        const role = { ...before, people: on ? [...people, person] : people };
        return [swap(roles, role), role];
      }),
    remove: (id: string) => change((roles) => [roles.filter((r) => r.id !== id), find(roles, id)]),
  };
}
export type Roles = ReturnType<typeof createRoles>;
