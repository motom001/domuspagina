/**
 * The app's server, put together from the packages: accounts and sign-in pages, the Workbench, and the
 * sites (`sites.ts`, `serve.ts`) with the tools for the assistant (`assistant.ts`). It knows no port and no folder, so tests run it as a function.
 */
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import {
  AdminAreas,
  Accounts,
  AuditLog,
  PasswordLinks,
  PasswordSignIn,
  SecondFactor,
  Sessions,
  SignInFlow,
  SignInGuard,
  accountRoutes,
  chain,
  pageRoutes,
  sessionOf,
  signInHeaders,
  signInRedirect,
  type Handler,
  type RequestInfo,
  type ServerKey,
  type Store,
} from "@basis-app/server";
import {
  createLog,
  createLogServer,
  createVersionsServer,
  createWorkbenchServer,
  installedVersion,
  rule,
} from "@basis-app/workbench/server";
import { isAccountPage } from "../shared/account.ts";
import { APP } from "../shared/app.ts";
import { areas } from "../shared/areas.ts";
import { MANUAL_URL } from "../shared/manual.ts";
import type { AppTile } from "../shared/sites.ts";
import { TEXTS } from "../shared/texts.ts";
import { createAssistant } from "./assistant.ts";
import { germanLog, record } from "./events.ts";
import { createInboxChoice } from "./inbox.ts";
import { createKeys } from "./keys.ts";
import { createRescue } from "./rescue.ts";
import { serveSite } from "./serve.ts";
import { createSiteRoutes, readUpload } from "./site-routes.ts";
import { build } from "./settings.ts";
import { SiteError, Sites } from "./sites.ts";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const { version: released, repository } = JSON.parse(read("../package.json")) as {
  version: string;
  repository: string;
};
/** Every image has its own version, so an open page notices a new one (`/api/status`). */
export const version = build.version ?? released;

export interface AppOptions {
  readonly store: Store;
  readonly key: ServerKey;
  readonly publicUrl: string;
  /** The folder with the sites. */
  readonly sitesDir: string;
  /** The folder watched for the file `RESCUE`, the emergency access. */
  readonly rescueDir: string;
  /** The folder for new ZIP files. */
  readonly inboxDir: string;
  /** Where the technical log goes besides the Workbench; default the console. */
  readonly out?: (line: string) => void;
}

type Session = Awaited<ReturnType<typeof sessionOf>>;

export function createApp({
  store,
  key,
  publicUrl,
  sitesDir,
  inboxDir,
  rescueDir,
  out,
}: AppOptions) {
  const clock = Date.now;
  const settings = store.settings;
  const log = createLog({ modules: ["sites", "assistant"], ...(out ? { out } : {}) });

  // Accounts and sign-in.
  const audit = new AuditLog(store, clock);
  const accounts = new Accounts(store, audit, clock);
  const passwords = new PasswordSignIn(store, audit, clock);
  const sessions = new Sessions(store, audit, clock);
  const secondFactor = new SecondFactor(store, audit, clock, key, APP.name);
  const guard = new SignInGuard(store, audit, clock);
  const flow = new SignInFlow(store, audit, clock, passwords, secondFactor, sessions, guard);
  // No mail yet: an admin passes invitation and password links on by hand.
  const links = new PasswordLinks({ store, log: audit, clock, passwords, publicUrl });
  const rescue = createRescue(
    { store, log: audit, clock, accounts, passwords, secondFactor, publicUrl },
    rescueDir,
    log.module("system"),
  );
  const adminAreas = new AdminAreas(store, audit, clock);
  accounts.onAccessEnded((id) => sessions.endAccount(id));
  accounts.onAccessEnded((id) => links.end(id));

  // Who is behind a request, looked up once.
  const people = new WeakMap<Request, Promise<Session>>();
  const session = async (request: Request) => (await people.get(request)) ?? null;
  const authenticate = async (request: Request) => (await session(request))?.actor ?? null;
  const person = async (request: Request) => (await session(request))?.account.id ?? null;
  const actor = async (request: Request) => (await session(request))?.account.name ?? "unknown";

  const signedIn = async (request: Request) => (await session(request))?.account.name ?? "";

  const pages = pageRoutes({
    site: APP.name,
    flow,
    sessions,
    links,
    rescue: rescue.pages,
    home: "/",
    account: { accounts, passwords, secondFactor },
    brand: {
      accent: APP.colour,
      accentInk: APP.colourInk,
      accentDark: APP.colourDark,
      accentDarkInk: APP.colourDarkInk,
      logo: read("../public/logo.svg"),
    },
  });
  const accountApi = accountRoutes({
    store,
    accounts,
    passwords,
    sessions,
    secondFactor,
    links,
    adminAreas,
    authenticate,
    clock,
  });

  // The Workbench with its standard areas, and the app's own.
  const inbox = createInboxChoice(settings);
  const sites = new Sites({
    folder: sitesDir,
    inbox: inboxDir,
    key,
    logger: log.module("sites"),
    inboxMode: inbox.get,
    apart: (work) => log.withContext({}, work),
  });
  const keys = createKeys(settings, clock);
  const siteRoutes = createSiteRoutes({
    sites,
    keys,
    inbox,
    publicUrl,
    logger: log.module("sites"),
  });
  const assistant = createAssistant({
    sites,
    keys,
    publicUrl: () => publicUrl,
    version,
    logger: log.module("assistant"),
  });
  const versions = createVersionsServer({
    build: { name: APP.name, version, built: build.built, commit: build.commit, repository },
    libraries: Object.fromEntries(
      ["@basis-app/server", "@basis-app/ui", "@basis-app/workbench", "react"].map((name) => [
        name,
        installedVersion(name),
      ]),
    ),
    logger: log.module("workbench"),
  });
  const logServer = createLogServer({ log, store: settings, actor });
  const germanLogServer = createLogServer({ log: germanLog(log), store: settings, actor });
  const workbench = createWorkbenchServer({
    areas,
    store: settings,
    logger: log.module("workbench"),
    rights: {
      // Everyone who is signed in may open the sites; only admins manage them.
      async managedAreas(request) {
        const who = await authenticate(request);
        return who ? adminAreas.managedAreas(who) : false;
      },
      actor,
      person,
    },
    app: {
      name: APP.name,
      version,
      repository: `https://github.com/${repository}`,
      manualUrl: MANUAL_URL,
    },
    brand: { primary: APP.colour, logo: read("../public/logo.svg") },
    counters: {
      sites: async () => sites.ids().length,
      users: async () => (await store.accounts.list()).filter((a) => !a.locked).length,
    },
    overview: [
      {
        area: "sites",
        cards: async () => [
          {
            id: "sites",
            area: "sites",
            title: { key: "workbench.area.sites.name" },
            value: sites.ids().length,
            href: "/workbench/sites",
          },
        ],
        // One notice per site, however many files wait for it.
        notices: async () => {
          const zips = sites.waiting().filter((w) => w.kind === "zip");
          return [...new Map(zips.map((w) => [w.site, w])).values()].map((w) => ({
            key: `sites.waiting:${w.site}`,
            level: "info" as const,
            area: "sites",
            text: { key: "sites.notice.waiting", values: { name: w.name } },
            action: {
              label: { key: "sites.notice.look" },
              href: sites.has(w.site) ? areas.href("sites", w.site) : areas.href("sites"),
            },
            date: new Date(w.at).toISOString(),
          }));
        },
      },
    ],
    // Every route of the app belongs to an area; without a rule only full admins get in.
    rules: [
      rule("*", "/api/sites*", "sites"),
      rule("*", "/api/inbox", "inbox"),
      rule("*", "/api/assistant", "assistant"),
      ...versions.rules,
      ...logServer.rules,
    ],
    languages: { texts: TEXTS.de },
  });

  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { "content-type": "application/json; charset=utf-8", ...signInHeaders(status) },
    });

  /** The tiles of the work area: for everyone who is signed in, so without settings and versions. */
  const apps = (): AppTile[] =>
    sites.list().map(({ id, name, description, state }) => ({ id, name, description, state }));

  /** The JSON routes, for signed-in people only. */
  const api: Handler = async (request) => {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/")) return null;
    if (url.pathname === "/api/status") return json({ state: "running", version });
    if (!(await session(request))) return json({ error: "not-signed-in" }, 401);
    try {
      return (
        (await accountApi(request)) ??
        (await workbench.handle(request)) ??
        (url.pathname === "/api/apps" && request.method === "GET"
          ? json({ apps: apps() })
          : null) ??
        (await workbench.guard(request)) ??
        (await siteRoutes(request)) ??
        (await (
          (await workbench.language(request)).startsWith("de") ? germanLogServer : logServer
        ).handle(request)) ??
        (await versions.handle(request)) ??
        json({ error: "not-found" }, 404)
      );
    } catch (error) {
      log.module("system").error("A request failed", { path: url.pathname, error: String(error) });
      return json({ error: "failed" }, 500);
    }
  };

  /** The page itself opens only after sign-in. */
  const start: Handler = async (request) => {
    const { pathname } = new URL(request.url);
    if (pathname !== "/" && !/^\/workbench(\/|$)/u.test(pathname) && !isAccountPage(pathname))
      return null;
    return (await session(request)) ? null : signInRedirect(request);
  };

  /** The sites themselves, for signed-in people. */
  const pagesOfSites: Handler = async (request) => {
    if (!new URL(request.url).pathname.startsWith("/s/")) return null;
    const who = await session(request);
    if (!who)
      return request.headers.get("sec-fetch-mode") === "navigate" ||
        request.headers.get("accept")?.includes("text/html")
        ? signInRedirect(request)
        : json({ error: "not-signed-in" }, 401);
    return serveSite(sites, request, who.account.name);
  };

  /** `PUT /upload/<token>`: one ZIP through a one-time link; the token is the only key. */
  const upload: Handler = async (request) => {
    const [, token] = /^\/upload\/([\w-]{20,80})$/u.exec(new URL(request.url).pathname) ?? [];
    if (!token) return null;
    if (request.method !== "PUT" && request.method !== "POST")
      return new Response("Send one ZIP file with PUT.\n", { status: 405 });
    const link = keys.useLink(token);
    if (!link) return new Response("This link was used already or is too old.\n", { status: 404 });
    try {
      const files = await readUpload(request, log.module("sites"));
      const info = await sites.publish(files, { from: "link", note: link.note, expect: link.site });
      return json({ site: info.id, version: info.current, state: info.state });
    } catch (e) {
      if (e instanceof SiteError) {
        record(log.module("sites"), "warn", "change-refused", { reason: e.message.split("\n")[0] });
        return json({ error: e.message }, e.status);
      }
      log.module("sites").error("An upload failed", { error: String(e) });
      return json({ error: "That did not work." }, 500);
    }
  };

  const handler: Handler = async (request, info: RequestInfo) => {
    people.set(request, sessionOf(sessions, request, info));
    const path = new URL(request.url).pathname;
    // A site's page never reaches the routes of the app through its own address, and the other way round.
    if (path.startsWith("/s/")) return pagesOfSites(request, info);
    // "My account" is a page in the browser; `pages` would answer with its plain one.
    if (request.method === "GET" && isAccountPage(path)) return start(request, info);
    // Every entry in the log names the request and who asked.
    const account =
      path === "/mcp" ? "CustosHome" : path.startsWith("/upload/") ? "" : await signedIn(request);
    return log.withContext(
      { request: randomUUID().slice(0, 8), ...(account ? { account } : {}) },
      () => chain(assistant, upload, pages, api, start)(request, info),
    );
  };

  return {
    handler,
    rules: workbench.rules,
    log,
    sites,
    rescue,

    /** The first account, once: an admin whose password is shown only now. */
    async firstAccount(email: string, password: string): Promise<boolean> {
      if ((await store.accounts.list()).length > 0) return false;
      const system = { account: null, via: "system", viaId: null } as const;
      const admin = await accounts.create(system, { email, name: "Admin", role: "admin" });
      await passwords.setPassword(system, admin.id, password);
      return true;
    },
  };
}
