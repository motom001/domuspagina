/**
 * The app's server, put together from the packages: accounts and sign-in pages, the Workbench, and the
 * sites (`sites.ts`, `serve.ts`) with the tools for the assistant (`assistant.ts`). It knows no port and no folder, so tests run it as a function.
 */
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
  createMaintenance,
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
  auditToLog,
  createErrorsServer,
  createLog,
  createLogServer,
  createReportsServer,
  createSystemHealth,
  createTexts,
  createVersionsServer,
  createWorkbenchServer,
  installedVersion,
  logRequests,
  rule,
  type ErrorStore,
  type ReportStore,
} from "@basis-app/workbench/server";
import { NOBODY, WAYS, mayOpen, siteAddress, type HomePort, type Way } from "../shared/access.ts";
import { isAccountPage } from "../shared/account.ts";
import { APP } from "../shared/app.ts";
import { START_LEVEL, areas } from "../shared/areas.ts";
import { MANUAL_URL } from "../shared/manual.ts";
import { SETUP } from "../shared/setup.ts";
import type { AppsAnswer } from "../shared/sites.ts";
import { TEXTS } from "../shared/texts.ts";
import { createAssistant } from "./assistant.ts";
import { createBackup, type BackupSetup } from "./backup.ts";
import { record } from "./events.ts";
import { notFromHome } from "./home.ts";
import { createInboxChoice } from "./inbox.ts";
import { createKeys } from "./keys.ts";
import { manual } from "./manual.ts";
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
  /** The port for the home network, to show its address; without it every visit is an external one. */
  readonly homePort?: HomePort | null;
  /** What the backup needs; without it (in tests) there is none. */
  readonly backup?: BackupSetup;
  /** Whose word counts for the address of a request, as the server has it. */
  readonly trust?: ProxyTrust;
  /** Folders whose fill level System health shows; those mounted into the container come by themselves. */
  readonly folders?: readonly { readonly id: string; readonly path: string }[];
  /** Where errors of the app and reports of people are kept; default in memory (lost on restart). */
  readonly errorStore?: ErrorStore;
  readonly reportStore?: ReportStore;
  /** Where the log may lie on the disk. */
  readonly logFolder?: string;
  /** LOG_LEVEL; counts until an admin chooses a level. */
  readonly logLevel?: string;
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
  folders = [],
  errorStore,
  reportStore,
  logFolder,
  logLevel,
  out,
  clock = Date.now,
}: AppOptions) {
  const settings = store.settings;
  const log = createLog({
    app: APP.name,
    modules: ["sites", "assistant", "backup"],
    texts: (language) => createTexts(language, TEXTS),
    ...(logFolder ? { folder: logFolder } : {}),
    ...(out ? { out } : {}),
  });

  // Accounts and sign-in.
  const audit = new AuditLog(store, clock);
  // Sign-ins and changes to accounts stand in the technical log too.
  audit.observe(auditToLog(log));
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

  // Maintenance mode: only admins get in, everyone else sees why. Upload links belong to the interface for programs.
  const maintenance = createMaintenance({
    store,
    sessions,
    log: audit,
    clock,
    site: APP.name,
    brand: true,
    version,
    timeZone: async () => (await workbench.region()).timeZone,
    apiPrefixes: ["/mcp", "/upload/"],
  });

  // Who is behind a request, looked up once.
  const people = new WeakMap<Request, Promise<Session>>();
  const session = async (request: Request) => (await people.get(request)) ?? null;
  const authenticate = async (request: Request) => (await session(request))?.actor ?? null;
  const person = async (request: Request) => (await session(request))?.account.id ?? null;
  const actor = async (request: Request) => (await session(request))?.account.name ?? "unknown";

  /** The port a request arrived at; only `handler` and `home` say so, never the request itself. */
  const ways = new WeakMap<Request, Way>();
  const wayOf = (request: Request): Way => ways.get(request) ?? "external";
  // The default address leads nowhere on another device.
  const external = /^https?:\/\/localhost(:|$)/u.test(publicUrl) ? null : publicUrl;

  const pages = pageRoutes({
    site: APP.name,
    flow,
    sessions,
    links,
    rescue: rescue.pages,
    home: "/",
    passkeys: true,
    provider,
    notice: maintenance.notice,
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
  maintenance.maintenance.registerPausable({
    name: "inbox",
    pause: () => sites.pauseInbox(true),
    resume: () => sites.pauseInbox(false),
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
    external,
    wayOf,
    authenticate,
    logger: log.module("sites"),
  });
  const assistant = createAssistant({
    sites,
    keys,
    publicUrl: () => publicUrl,
    home: homePort,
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
  const errors = createErrorsServer({
    version,
    actor,
    logger: log.module("workbench"),
    ...(errorStore ? { store: errorStore } : {}),
  });
  // What people send with "Report an error"; it arrives in the same area of the Workbench.
  const reports = createReportsServer({
    account: person,
    actor,
    logger: log.module("workbench"),
    ...(reportStore ? { store: reportStore } : {}),
  });
  // CPU, memory, network, processes (the servers of the sites among them) and folders.
  const health = createSystemHealth({
    store: settings,
    folders,
    logger: log.module("workbench"),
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
  const logServer = createLogServer({
    log,
    store: settings,
    actor,
    ...(logLevel ? { logLevel } : {}),
  });
  const workbench = createWorkbenchServer({
    areas,
    store: settings,
    logger: log.module("workbench"),
    rights: {
      // Everyone who is signed in may open the sites; only admins manage them.
      async managedAreas(request) {
        const who = await authenticate(request);
        if (!who) return false;
        const managed = await adminAreas.managedAreas(who);
        return managed === false ? [] : managed;
      },
      actor,
      person,
    },
    app: {
      name: APP.name,
      version,
      repository: `https://github.com/${repository}`,
      manualUrl: MANUAL_URL,
      sponsorUrl: APP.sponsor,
    },
    brand: { primary: APP.colour, logo: read("../public/logo.svg") },
    counters: {
      errors: async () => (await errors.counter()) + (await reports.counter()),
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
      errors.overview,
      reports.overview,
      health.overview,
    ],
    // What the search of the Workbench finds besides its areas and settings; never a password or key.
    search: {
      entries: [
        {
          area: "sites",
          entries: async () =>
            sites.list().map(({ id, name, description }) => ({
              id,
              title: name,
              ...(description ? { text: description } : {}),
            })),
        },
        {
          area: "roles",
          entries: async () => (await roles.list()).map(({ id, name }) => ({ id, title: name })),
        },
        {
          area: "users",
          entries: async () =>
            (await store.accounts.list()).map(({ id, name, email }) => ({
              id,
              title: name,
              text: email,
            })),
        },
      ],
      manual,
    },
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
      ...errors.rules,
      ...reports.rules,
      ...health.rules,
      rule("*", "/api/maintenance*", "maintenance-mode"),
    ],
    defaultLevel: START_LEVEL,
    languages: { texts: TEXTS.de },
  });

  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { "content-type": "application/json; charset=utf-8", ...signInHeaders(status) },
    });

  /**
   * The tiles of the work area: what this person may open on either way, without settings and versions. What opens
   * only on the other way is there too, with the address of that way.
   */
  const apps = async (account: string, here: Way): Promise<AppsAnswer> => {
    const known = await roles.list();
    const usable = WAYS.filter((way) => way === "external" || homePort);
    return {
      home: homePort !== null,
      here,
      apps: sites
        .list()
        .filter(({ state }) => state !== "offline")
        .map(({ id, name, description, state, access }) => {
          const open = usable.filter((way) => mayOpen(access[way], account, known));
          const way = open.includes(here) ? here : open[0];
          const href = way ? siteAddress(id, way, { here, home: homePort, external }) : null;
          return { id, name, description, state, ways: open, href };
        })
        .filter((app) => app.ways.length > 0),
    };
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
    const who = await session(request);
    if (!who) return json({ error: "not-signed-in" }, 401);
    if (foreignChange(request, info)) return foreign(request);
    try {
      return (
        (await accountApi(request, info)) ??
        (await workbench.handle(request)) ??
        (url.pathname === "/api/apps" && request.method === "GET"
          ? json(await apps(who.account.id, wayOf(request)))
          : null) ??
        (url.pathname === "/api/client-errors" ? await errors.handle(request) : null) ??
        // Everyone may report an error and see their own reports.
        (/^\/api\/reports(\/|$)/u.test(url.pathname) ? await reports.handle(request) : null) ??
        (await workbench.guard(request)) ??
        (await backup?.handler(request, info)) ??
        (await siteRoutes(request)) ??
        (await roleRoutes(request)) ??
        (await logServer.handle(request)) ??
        (await versions.handle(request)) ??
        (await errors.handle(request)) ??
        (await reports.handle(request)) ??
        (await health.handle(request)) ??
        (await maintenance.routes(request, info)) ??
        json({ error: "not-found" }, 404)
      );
    } catch (error) {
      log.module("system").error("A request failed", { path: url.pathname, error: String(error) });
      await errors.capture(error);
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
  const notForYou = async (request: Request): Promise<Response> => {
    const locale = (await workbench.language(request)).startsWith("de") ? "de" : "en";
    const t = TEXTS[locale];
    const body = html`<h1>${t["refused.title"]}</h1>
      <p>${t["refused.text"]}</p>
      <p><a class="ba-button" href="/">${t["account.back"]}</a></p>`;
    return htmlPage(
      404,
      layout(locale, t["refused.title"], APP.name, body, { logo: true, brand: true }),
    );
  };

  /** For visitors without sign-in while DomusPagina is being maintained; the gate answers everyone else. */
  const resting = async (request: Request): Promise<Response> => {
    const locale = (await workbench.language(request)).startsWith("de") ? "de" : "en";
    const t = TEXTS[locale];
    const body = html`<h1>${t["resting.title"]}</h1>
      <p>${t["resting.text"]}</p>`;
    const answer = htmlPage(
      503,
      layout(locale, t["resting.title"], APP.name, body, { logo: true, brand: true }),
    );
    answer.headers.set("retry-after", String(maintenance.maintenance.retryAfter()));
    return answer;
  };

  /** The sites themselves, for people who may open them. */
  const pagesOfSites: Handler = async (request, info) => {
    const [, id = ""] = /^\/s\/([^/]*)/u.exec(new URL(request.url).pathname) ?? [];
    const way = wayOf(request);
    // A site that is offline is not there, for anybody, and neither is one that is not published on this way.
    const access = sites.has(id) && !sites.offline(id) ? sites.access(id)[way] : null;
    const who = await session(request);
    if (!who && !(access?.on && access.public)) {
      // Without sign-in nobody learns which sites there are.
      return request.headers.get("sec-fetch-mode") === "navigate" ||
        request.headers.get("accept")?.includes("text/html")
        ? signInRedirect(request)
        : json({ error: "not-signed-in" }, 401);
    }
    if (!who && maintenance.maintenance.active) return resting(request);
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
      way,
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

  const answer: Handler = async (request, info) => {
    const path = new URL(request.url).pathname;
    // While a backup is put back nothing may change; its own page goes on.
    if (
      backup?.busy() &&
      !/^\/api\/backup(\/|$)/u.test(path) &&
      (/^\/(s|mcp|upload)(\/|$)/u.test(path) || !["GET", "HEAD"].includes(request.method))
    )
      return json({ error: "A backup is being restored. Please try again in a moment." }, 503);
    // A site's page never reaches the routes of the app through its own address, and the other way round.
    if (path.startsWith("/s/")) return pagesOfSites(request, info);
    // "My account" is a page in the browser; `pages` would answer with its plain one.
    if (request.method === "GET" && isAccountPage(path)) return start(request, info);
    return chain(
      assistant,
      upload,
      firstSetup,
      ...(backup ? [backup.emergencyPage] : []),
      passkeyPages,
      providerPages,
      pages,
      api,
      start,
    )(request, info);
  };

  // Every request stands in the log, with who asked: changes as info, reading in debug mode.
  const logged = logRequests(log, answer, {
    account: async (request) =>
      new URL(request.url).pathname === "/mcp" ? "CustosHome" : person(request),
    // What an open page asks every few seconds.
    quiet: ["/api/apps", "/api/sites"],
  });

  const enter = async (request: Request, info: RequestInfo, way: Way) => {
    ways.set(request, way);
    // Answers `/api/status` too.
    const closed = await maintenance.gate(request, info);
    if (closed) return closed;
    people.set(request, sessionOf(sessions, request, info));
    return logged(request, info);
  };

  /** The port the reverse proxy forwards to. */
  const handler: Handler = (request, info) => enter(request, info, "external");

  /** Said at most once an hour, so that nobody can fill the log. */
  let lastRefused = -Infinity;
  /**
   * The port for the home network: the same app, but every visit is an internal one. `info.address` must be the
   * address of the connection itself (`listenHome`).
   */
  const home: Handler = async (request, info) => {
    const reason = notFromHome(request.headers, info.address);
    if (!reason) return enter(request, info, "internal");
    if (clock() - lastRefused >= 3_600_000) {
      lastRefused = clock();
      record(log.module("sites"), "warn", `home-refused-${reason}`);
    }
    return new Response("Only for the home network.\n", { status: 403 });
  };

  return {
    handler,
    home,
    rules: workbench.rules,
    log,
    sites,
    rescue,
    backup,

    /** Before the port opens: a maintenance from before a restart still holds. */
    start: () => maintenance.start(),
    stop: () => health.stop(),

    /** Is the app still waiting for somebody to set it up? */
    waiting: () => setup.open(),
  };
}
