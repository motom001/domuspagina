/** Who may open which site: roles, the choice of each site, and what a site learns about its visitor. */

/** The role that is always there: everyone with an account is in it, nobody can leave it. */
export const EVERYONE = "everyone";
/** The last column of the matrix: open without sign-in. It is no role. */
export const PUBLIC = "public";

export const ROLE_LIMITS = { roles: 30, name: 40 } as const;

/** A role made by a person. `EVERYONE` is not kept anywhere, it is always there. */
export interface Role {
  readonly id: string;
  readonly name: string;
  /** Ids of accounts. */
  readonly people: readonly string[];
}

/**
 * The two ways to a site. The port a request arrives at decides which one it is, and nothing else: `internal` is the
 * port for the home network (`server/home.ts`), `external` the one the reverse proxy forwards to.
 */
export const WAYS = ["internal", "external"] as const;
export type Way = (typeof WAYS)[number];
export const isWay = (value: unknown): value is Way => WAYS.some((way) => way === value);

/** What holds for a site on one way. */
export interface Publication {
  /** Is the site published on this way? Otherwise nobody opens it there, and the rest is only kept. */
  readonly on: boolean;
  /** Open to everybody who reaches the address, without sign-in. */
  readonly public: boolean;
  /** Ids of the roles that may open the site; `EVERYONE` for all accounts. */
  readonly roles: readonly string[];
}
export type Access = Readonly<Record<Way, Publication>>;

/** A new site: at home for everyone with an account. Who may open it from outside, a person decides. */
export const NEW_SITE: Access = {
  internal: { on: true, public: false, roles: [EVERYONE] },
  external: { on: false, public: false, roles: [] },
};
const CLOSED: Publication = { on: false, public: false, roles: [] };

/** Reads what is kept about a site; what cannot be understood opens nothing. */
export function readAccess(kept: unknown): Access {
  const object = (value: unknown) =>
    value && typeof value === "object" ? (value as Record<string, unknown>) : null;
  const all = object(kept);
  const roles = (value: unknown) =>
    Array.isArray(value) ? value.filter((r): r is string => typeof r === "string") : [];
  if (all && !("internal" in all) && !("external" in all)) {
    // One choice for both ways, and `home` for "without sign-in at home": what releases up to 0.9 wrote.
    const both = { on: true, public: all.public === true, roles: roles(all.roles) };
    return { internal: { ...both, public: both.public || all.home === true }, external: both };
  }
  const read = (way: Way): Publication => {
    const one = object(all?.[way]);
    return one
      ? { on: one.on === true, public: one.public === true, roles: roles(one.roles) }
      : CLOSED;
  };
  return { internal: read("internal"), external: read("external") };
}

/** Does a wider column let the people of this one in already? */
export const implied = (at: Publication, column: string): boolean =>
  column !== PUBLIC && (at.public || (column !== EVERYONE && at.roles.includes(EVERYONE)));
/** The field of its own a column has. */
export const own = (at: Publication, column: string): boolean =>
  column === PUBLIC ? at.public : at.roles.includes(column);

/** May this account open the site on this way? `null`: not signed in. */
export function mayOpen(at: Publication, account: string | null, roles: readonly Role[]): boolean {
  if (!at.on) return false;
  if (at.public) return true;
  if (account === null) return false;
  return (
    at.roles.includes(EVERYONE) ||
    roles.some((role) => at.roles.includes(role.id) && role.people.includes(account))
  );
}

/** What a site learns about the person who opens it: in its headers and under `_person`. */
export interface Visitor {
  readonly signedIn: boolean;
  readonly name: string | null;
  readonly email: string | null;
  /** The names of the roles made in the Workbench; `EVERYONE` is not named, it only says `signedIn`. */
  readonly roles: readonly string[];
}
export const NOBODY: Visitor = { signedIn: false, name: null, email: null, roles: [] };

/** What `GET /api/roles` and `GET /api/rights` answer. */
export interface RolesAnswer {
  /** The port for the home network; `null`: there is none, and every visit is an external one. */
  readonly home: HomePort | null;
  readonly roles: readonly Role[];
  readonly people: readonly {
    readonly id: string;
    readonly name: string;
    readonly email: string;
    readonly locked: boolean;
  }[];
  readonly sites: readonly {
    readonly id: string;
    readonly name: string;
    readonly access: Access;
  }[];
}

/** The port for the home network, as the pages show it. */
export interface HomePort {
  readonly port: number;
  readonly https: boolean;
  /** Its address, when a person has set it; the app cannot know it by itself. */
  readonly url: string | null;
}
/** Where a site is at home; `host` stands in the place of an address nobody has set. */
export function homeAddress({ port, https, url }: HomePort, host: string, site: string): string {
  const usual = port === (https ? 443 : 80);
  const base = url ?? `${https ? "https" : "http"}://${host}${usual ? "" : `:${port}`}`;
  return `${base}/s/${site}/`;
}

/** Where the site opens on `way` for somebody who came on `here`; `null`: nobody has set that address. */
export function siteAddress(
  site: string,
  way: Way,
  {
    here,
    home,
    external,
  }: { readonly here: Way; readonly home: HomePort | null; readonly external: string | null },
): string | null {
  // The address this person uses already is right, whatever the settings say.
  if (way === here) return `/s/${site}/`;
  const base = way === "internal" ? (home?.url ?? null) : external;
  return base && `${base}/s/${site}/`;
}

export const sameName = (a: string, b: string): boolean =>
  a.trim().toLowerCase() === b.trim().toLowerCase();
