/** Who may open which site: roles, the choice of each site, and what a site learns about its visitor. */

/** The role that is always there: everyone with an account is in it, nobody can leave it. */
export const EVERYONE = "everyone";
/** A column of its own: open without sign-in, but only through the port for the home network. It is no role. */
export const HOME = "home";
/** The last column of the matrix: open without sign-in, so to everybody. It is no role. */
export const PUBLIC = "public";

export const ROLE_LIMITS = { roles: 30, name: 40 } as const;

/** A role made by a person. `EVERYONE` is not kept anywhere, it is always there. */
export interface Role {
  readonly id: string;
  readonly name: string;
  /** Ids of accounts. */
  readonly people: readonly string[];
}

export interface Access {
  /** Open to everybody who has the address, without sign-in. */
  readonly public: boolean;
  /** Open without sign-in through the port for the home network (`server/home.ts`), and only there. */
  readonly home: boolean;
  /** Ids of the roles that may open the site; `EVERYONE` for all accounts. */
  readonly roles: readonly string[];
}

/** A site nobody has decided about: for everyone who is signed in, and for nobody else. */
export const USUAL: Access = { public: false, home: false, roles: [EVERYONE] };

/** Is the site open to whoever is at home, without sign-in? */
export const openAtHome = (access: Access): boolean => access.home || access.public;

/** May this account open the site through the usual address? `home` does not count there. `null`: not signed in. */
export function mayOpen(access: Access, account: string | null, roles: readonly Role[]): boolean {
  if (access.public) return true;
  if (account === null) return false;
  return (
    access.roles.includes(EVERYONE) ||
    roles.some((role) => access.roles.includes(role.id) && role.people.includes(account))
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
  /** The port for the home network; `null`: there is none. */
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

export const sameName = (a: string, b: string): boolean =>
  a.trim().toLowerCase() === b.trim().toLowerCase();
