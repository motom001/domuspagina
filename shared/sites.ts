/** What browser and server both know about sites. */
import type { Access, HomePort, Way } from "./access.ts";

/** So many versions of a site stay. */
export const KEEP = 10;

export const ID = /^[a-z][a-z0-9-]{0,39}$/u;

export interface SettingInfo {
  readonly key: string;
  readonly name: string;
  readonly help: string;
  readonly secret: boolean;
  readonly required: boolean;
}

/** `site.json` in the folder of a site. */
export interface Manifest {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  /** The Node.js file to start; without it the site is only files. */
  readonly start: string | null;
  /** The folder with files served as they are; default `public`. */
  readonly files: string;
  readonly settings: readonly SettingInfo[];
}

export interface Version {
  readonly number: number;
  readonly at: number;
  /** Where it came from: `assistant`, `link`, `inbox`, `restored`. */
  readonly from: string;
  readonly note: string;
  readonly files: number;
  readonly bytes: number;
}

/** `offline`: a person took the site offline; it stays so until a person puts it online again. */
export type RunState =
  "files" | "running" | "starting" | "stopped" | "failed" | "needs-settings" | "offline";

/** What a person sees of a site they may open, as a tile of the work area. */
export interface AppTile {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly state: RunState;
  /** The ways this person may open it on. */
  readonly ways: readonly Way[];
  /** Where it opens; `null`: only on the other way, whose address nobody has set. */
  readonly href: string | null;
}
/** What `GET /api/apps` answers. */
export interface AppsAnswer {
  readonly apps: readonly AppTile[];
  /** Is there a port for the home network? Without it every app is an external one. */
  readonly home: boolean;
  /** The way this person came. */
  readonly here: Way;
}

/** Can people open the site right now? */
export const isOpen = (state: RunState): boolean => state === "files" || state === "running";

/** What happens with a ZIP in the inbox: online at once, or shown first until a person says so. */
export const INBOX_MODES = ["publish", "ask"] as const;
export type InboxMode = (typeof INBOX_MODES)[number];
export const isInboxMode = (value: unknown): value is InboxMode =>
  INBOX_MODES.some((mode) => mode === value);

/** Something in the inbox that waits for a person. */
export type Waiting =
  | {
      readonly kind: "zip";
      readonly file: string;
      /** The id and name of the site it belongs to; the site itself may be new. */
      readonly site: string;
      readonly name: string;
      readonly description: string;
      readonly at: number;
    }
  | { readonly kind: "folder"; readonly file: string };

/** What `GET /api/sites` answers. */
export interface SitesAnswer {
  readonly sites: readonly SiteInfo[];
  readonly waiting: readonly Waiting[];
  /** The names of the roles, to say who may open a site. */
  readonly roles: readonly { readonly id: string; readonly name: string }[];
  /** The port for the home network; `null`: there is none. */
  readonly home: HomePort | null;
  /** The address from outside, when a person has set it. */
  readonly external: string | null;
  /** The way the person who asks came. */
  readonly here: Way;
  /** The choice for sites without one of their own. */
  readonly inbox: InboxMode;
}

export interface SiteInfo {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly state: RunState;
  readonly current: number;
  /** The site's own choice for the inbox; `null`: as chosen for all sites. */
  readonly inbox: InboxMode | null;
  readonly access: Access;
  readonly versions: readonly Version[];
  readonly settings: readonly (SettingInfo & {
    readonly value: string;
    readonly set: boolean;
  })[];
}

/** What a look into the inbox found. */
export type Found =
  | {
      readonly what: "published";
      readonly file: string;
      readonly name: string;
      readonly version: number;
    }
  /** A new version of a site that is offline, and stays so. */
  | {
      readonly what: "stored";
      readonly file: string;
      readonly name: string;
      readonly version: number;
    }
  | { readonly what: "refused"; readonly file: string; readonly reason: string }
  /** Still being copied; it is taken over once it is complete. */
  | { readonly what: "copying"; readonly file: string }
  /** Complete, and waits until a person puts it online. */
  | { readonly what: "waiting"; readonly file: string; readonly name: string }
  /** A folder that differs from what is online and waits for "take over". */
  | { readonly what: "folder"; readonly file: string };

const text = (value: unknown, max: number) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";
/** A path inside the site: no way out, no hidden files, plain characters. */
export const safePath = (path: string): boolean =>
  path.length > 0 &&
  path.length <= 200 &&
  !path.includes("\\") &&
  !path.includes("\0") &&
  path.split("/").every((part) => part !== "" && !part.startsWith(".") && !/[:*?"<>|]/u.test(part));

/** Reads `site.json`; throws an `Error` whose message says what is wrong. */
export function readManifest(source: string): Manifest {
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(source) as Record<string, unknown>;
  } catch {
    throw new Error("site.json is not valid JSON.");
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw))
    throw new Error("site.json must be an object.");
  const id = text(raw.id, 80);
  if (!ID.test(id))
    throw new Error('site.json: "id" needs lower-case letters, digits and "-", at most 40.');
  const name = text(raw.name, 80);
  if (!name) throw new Error('site.json: "name" is missing.');
  const start = raw.start === undefined || raw.start === null ? null : text(raw.start, 200);
  if (start !== null && !(safePath(start) && /\.m?js$/u.test(start)))
    throw new Error('site.json: "start" must name a .js or .mjs file of the site.');
  const files = text(raw.files, 200) || "public";
  if (!safePath(files)) throw new Error('site.json: "files" must name a folder of the site.');
  const settings = (Array.isArray(raw.settings) ? raw.settings : []).map((entry: unknown) => {
    const s = (entry ?? {}) as Record<string, unknown>;
    const key = text(s.key, 60);
    if (!/^[A-Z][A-Z0-9_]{0,59}$/u.test(key) || key.startsWith("SITE_") || key.startsWith("NODE_"))
      throw new Error(
        'site.json: each setting needs a "key" in capitals that does not start with SITE_ or NODE_.',
      );
    return {
      key,
      name: text(s.name, 80) || key,
      help: text(s.help, 400),
      secret: s.secret === true,
      required: s.required === true,
    };
  });
  if (settings.length > 30) throw new Error("site.json: at most 30 settings.");
  if (new Set(settings.map((s) => s.key)).size !== settings.length)
    throw new Error("site.json: a setting is there twice.");
  return { id, name, description: text(raw.description, 300), start, files, settings };
}
