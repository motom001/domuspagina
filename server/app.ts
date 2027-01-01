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
  FirstSetup,
  Oidc,
  Passkeys,
  PasswordLinks,
  PasswordSignIn,
  SecondFactor,
  Sessions,
  SignInFlow,
  SignInGuard,
  accountRoutes,
  chain,
  firstSetupRoutes,
  html,
  layout,
  oidcRoutes,
  page as htmlPage,
  pageRoutes,
  passkeyRoutes,
  serverKeySecrets,
  sessionOf,
  signInHeaders,
  signInRedirect,
  type Handler,
  type ProxyTrust,
  type RequestInfo,
  type ServerKey,
  type Store,
} from "@basis-app/server";
import {
  createLog,
  createTexts,
  createLogServer,
  createVersionsServer,
  createWorkbenchServer,
  installedVersion,
  rule,
} from "@basis-app/workbench/server";
import { NOBODY, mayOpen, openAtHome, type HomePort } from "../shared/access.ts";
import { isAccountPage } from "../shared/account.ts";
import { APP } from "../shared/app.ts";
import { areas } from "../shared/areas.ts";
import { MANUAL_URL } from "../shared/manual.ts";
import { SETUP } from "../shared/setup.ts";
import type { AppTile } from "../shared/sites.ts";
import { TEXTS } from "../shared/texts.ts";
import { createAssistant } from "./assistant.ts";
import { createBackup, type BackupSetup } from "./backup.ts";
import { record } from "./events.ts";
import { notFromHome } from "./home.ts";
import { createInboxChoice } from "./inbox.ts";
import { createKeys } from "./keys.ts";
import { foreignChange } from "./origin.ts";
import { createRescue } from "./rescue.ts";
import { createRoleRoutes } from "./role-routes.ts";
import { createRoles } from "./roles.ts";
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
  /** The port for the home network, to show its address; without it there is none. */
  readonly homePort?: HomePort | null;
  /** What the backup needs; without it (in tests) there is none. */
  readonly backup?: BackupSetup;
  /** Whose word counts for the address of a request, as the server has it. */
  readonly trust?: ProxyTrust;
  /** Where the technical log goes besides the Workbench; default the console. */
  readonly out?: (line: string) => void;
  /** The time; only tests set another. */
  readonly clock?: () => number;
}

type Session = Awaited<ReturnType<typeof sessionOf>>;

export function createApp({
  store,
  key,
  publicUrl,
  sitesDir,
  inboxDir,
  rescueDir,
  homePort = null,
  backup: backupSetup,
  trust,
  out,
  clock = Date.now,
}: AppOptions) {
  const settings = store.settings;
  const log = createLog({
    modules: ["sites", "assistant", "backup"],
    texts: (language) => createTexts(language, TEXTS),
    ...(out ? { out } : {}),
  });

  // Accounts and sign-in.
  const audit = new AuditLog(store, clock);
  const accounts = new Accounts(store, audit, clock);
  const passwords = new PasswordSignIn(store, audit, clock);
  const sessions = new Sessions(store, audit, clock);
  const secondFactor = new SecondFactor(store, audit, clock, key, APP.name);
  const guard = new SignInGuard(store, audit, clock);
  const flow = new SignInFlow(store, audit, clock, passwords, secondFactor, sessions, guard);
  // Passkeys work over https and on localhost; elsewhere "My account" says so.
  const passkeys = new Passkeys({
    store,
    log: audit,
    clock,
    name: APP.name,
    publicUrl: () => publicUrl,
    secondFactor,
    guard,
    sessions,
  }).attach(flow);
  // Sign-in through a provider (OpenID Connect): off until an admin sets it up under Sign-in protection.
  const provider = new Oidc({
    settings,
    short: store.short,
    secrets: serverKeySecrets(key),
    accounts,
    findAccount: (email) => store.accounts.findByEmail(email),
    sessions,
    log: audit,
    clock,
    app: APP.name,
  });
  // No mail yet: an admin passes invitation and password links on by hand.
  const links = new PasswordLinks({
    store,
    log: audit,
    clock,
    passwords,
    publicUrl,
    passwordAllowed: (account) => provider.passwordAllowed(account),
  });
  const rescue = createRescue(
    { store, log: audit, clock, accounts, passwords, secondFactor, publicUrl },
    rescueDir,
    log.module("system"),
  );
  const adminAreas = new AdminAreas(store, audit, clock);
  // Until somebody has set up the app, every page leads to its setup assistant (`src/Setup.tsx`).
  const setup = new FirstSetup({ store, accounts, passwords });
  const firstSetup = firstSetupRoutes({ setup, sessions, page: SETUP, home: "/" });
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
    passkeys: true,
    provider,
    account: { accounts, passwords, secondFactor },
    brand: {
      accent: APP.colour,
      accentInk: APP.colourInk,
      accentDark: APP.colourDark,
      accentDarkInk: APP.colourDarkInk,
      logo: read("../public/logo.svg"),
    },
  });
  const passkeyPages = ownAddress(
    passkeyRoutes({ passkeys, flow, sessions, site: APP.name, home: "/" }),
  );
  const providerRoutes = oidcRoutes(provider, {
    site: APP.name,
    baseUrl: publicUrl,
    authenticate,
    adminAreas,
    session: async (request) => (await session(request))?.session ?? null,
    signOut: (ended) => sessions.signOut(ended),
  });
  const providerPages = ownAddress(
    async (request, info) => (await providerRoutes(request, info)) ?? null,
  );
  const accountApi = accountRoutes({
    store,
    guard,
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
  const roles = createRoles(settings);
  const roleRoutes = createRoleRoutes({
    roles,
    sites,
    accounts: store.accounts,
    home: homePort,
    logger: log.module("sites"),
  });
  const siteRoutes = createSiteRoutes({
    sites,
    keys,
    inbox,
    roles,
    home: homePort,
    publicUrl,
    authenticate,
    logger: log.module("sites"),
  });
  const assistant = createAssistant({
    sites,
    keys,
    publicUrl: () => publicUrl,
    version,
    logger: log.module("assistant"),
  });
  const backup = backupSetup
    ? createBackup({
        setup: backupSetup,
        sites,
        passwords,
        secondFactor,
        authenticate,
        publicUrl,
        version,
        ...(trust === undefined ? {} : { trust }),
        logger: log.module("backup"),
      })
    : null;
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
      roles: async () => (await roles.list()).length + 1,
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
              href: areas.href("sites", w.site),
            },
            date: new Date(w.at).toISOString(),
          }));
        },
      },
      ...(backup ? [backup.overview] : []),
    ],
    // Every route of the app belongs to an area; without a rule only full admins get in.
    rules: [
      rule("*", "/api/sites*", "sites"),
      rule("*", "/api/roles*", "roles"),
      rule("*", "/api/rights*", "rights"),
      rule("*", "/api/inbox", "inbox"),
      rule("*", "/api/assistant", "assistant"),
      ...(backup?.rules ?? []),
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

  /** The tiles of the work area: what this person may open, without settings and versions. */
  const apps = async (account: string): Promise<AppTile[]> => {
    const known = await roles.list();
    return sites
      .list()
      .filter(({ access, state }) => state !== "offline" && mayOpen(access, account, known))
      .map(({ id, name, description, state }) => ({ id, name, description, state }));
  };

  function foreign(request: Request) {
    record(log.module("system"), "warn", "foreign-refused", {
      path: new URL(request.url).pathname,
      from: request.headers.get("origin") ?? "?",
    });
    return json({ error: "foreign-address" }, 403);
  }

  /** Routes of a package that stand before `api`: their JSON takes changes only from the app's own address too. */
  function ownAddress(routes: Handler): Handler {
    return async (request, info) =>
      new URL(request.url).pathname.startsWith("/api/") && foreignChange(request, info)
        ? foreign(request)
        : routes(request, info);
  }

  /** The JSON routes, for signed-in people only. */
  const api: Handler = async (request, info) => {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/")) return null;
    if (url.pathname === "/api/status") return json({ state: "running", version });
    const who = await session(request);
    if (!who) return json({ error: "not-signed-in" }, 401);
    if (foreignChange(request, info)) return foreign(request);
    try {
      return (
        (await accountApi(request, info)) ??
        (await workbench.handle(request)) ??
        (url.pathname === "/api/apps" && request.method === "GET"
          ? json({ apps: await apps(who.account.id) })
          : null) ??
        (await workbench.guard(request)) ??
        (await backup?.handler(request, info)) ??
        (await siteRoutes(request)) ??
        (await roleRoutes(request)) ??
        (await logServer.handle(request)) ??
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

  /** The same answer for a site that is not there and one that is not for this person. */
  const notForYou = async (request: Request, atHome = false): Promise<Response> => {
    const locale = (await workbench.language(request)).startsWith("de") ? "de" : "en";
    const t = TEXTS[locale];
    const body = html`<h1>${t["refused.title"]}</h1>
      <p>${t[atHome ? "refused.home" : "refused.text"]}</p>
      ${atHome ? "" : html`<p><a class="ba-button" href="/">${t["account.back"]}</a></p>`}`;
    return htmlPage(
      404,
      layout(locale, t["refused.title"], APP.name, body, { logo: true, brand: true }),
    );
  };

  /** The sites themselves, for people who may open them. */
  const pagesOfSites: Handler = async (request, info) => {
    const [, id = ""] = /^\/s\/([^/]*)/u.exec(new URL(request.url).pathname) ?? [];
    // A site that is offline is not there, for anybody.
    const access = sites.has(id) && !sites.offline(id) ? sites.access(id) : null;
    const who = await session(request);
    if (!who && !access?.public) {
      // Without sign-in nobody learns which sites there are.
      return request.headers.get("sec-fetch-mode") === "navigate" ||
        request.headers.get("accept")?.includes("text/html")
        ? signInRedirect(request)
        : json({ error: "not-signed-in" }, 401);
    }
    const known = await roles.list();
    const account = who?.account ?? null;
    if (!access || !mayOpen(access, account?.id ?? null, known)) return notForYou(request);
    // Without sign-in a page of another address could do nothing that its visitor could not do alone.
    if (who && foreignChange(request, info)) return foreign(request);
    return serveSite(
      sites,
      request,
      account
        ? {
            signedIn: true,
            name: account.name,
            email: account.email,
            roles: known.filter((r) => r.people.includes(account.id)).map((r) => r.name),
          }
        : NOBODY,
    );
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

  /** Said at most once an hour, so that nobody can fill the log. */
  let lastRefused = -Infinity;
  /**
   * The port for the home network: the sites that are open there, and nothing else. Nobody is signed in here, and
   * `info.address` must be the address of the connection itself (`listenHome`).
   */
  const home: Handler = async (request, info: RequestInfo) => {
    const reason = notFromHome(request.headers, info.address);
    if (reason) {
      if (clock() - lastRefused >= 3_600_000) {
        lastRefused = clock();
        record(log.module("sites"), "warn", `home-refused-${reason}`);
      }
      return new Response("Only for the home network.\n", { status: 403 });
    }
    if (backup?.busy())
      return json({ error: "A backup is being restored. Please try again in a moment." }, 503);
    const [, id = ""] = /^\/s\/([^/]*)/u.exec(new URL(request.url).pathname) ?? [];
    if (!sites.has(id) || sites.offline(id) || !openAtHome(sites.access(id)))
      return notForYou(request, true);
    // Being at home is what opens these sites, and a page from the internet must not use that.
    if (foreignChange(request, info)) return json({ error: "foreign-address" }, 403);
    return serveSite(sites, request, NOBODY);
  };

  const handler: Handler = async (request, info: RequestInfo) => {
    people.set(request, sessionOf(sessions, request, info));
    const path = new URL(request.url).pathname;
    // While a backup is put back nothing may change; its own page goes on.
    if (
      backup?.busy() &&
      !/^\/api\/(status$|backup(\/|$))/u.test(path) &&
      (/^\/(s|mcp|upload)(\/|$)/u.test(path) || !["GET", "HEAD"].includes(request.method))
    )
      return json({ error: "A backup is being restored. Please try again in a moment." }, 503);
    // A site's page never reaches the routes of the app through its own address, and the other way round.
    if (path.startsWith("/s/")) return pagesOfSites(request, info);
    // "My account" is a page in the browser; `pages` would answer with its plain one.
    if (request.method === "GET" && isAccountPage(path)) return start(request, info);
    // Every entry in the log names the request and who asked.
    const account =
      path === "/mcp" ? "CustosHome" : path.startsWith("/upload/") ? "" : await signedIn(request);
    return log.withContext(
      { request: randomUUID().slice(0, 8), ...(account ? { account } : {}) },
      () =>
        chain(
          assistant,
          upload,
          firstSetup,
          ...(backup ? [backup.emergencyPage] : []),
          passkeyPages,
          providerPages,
          pages,
          api,
          start,
        )(request, info),
    );
  };

  return {
    handler,
    home,
    rules: workbench.rules,
    log,
    sites,
    rescue,
    backup,

    /** Is the app still waiting for somebody to set it up? */
    waiting: () => setup.open(),
  };
}
