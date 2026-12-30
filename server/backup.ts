/**
 * The backup of basis-app with the parts of DomusPagina: the database (accounts, settings, roles) and the sites. The
 * server key is never in a backup; it stands on the emergency sheet. Downloading and restoring a backup and the sheet
 * need a fresh sign-in of an admin; the assistant has no tool for any of it.
 */
import { randomUUID } from "node:crypto";
import { mkdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  Backups,
  EmergencyAccess,
  Encryption,
  backupRoutes,
  emergencyAccounts,
  encryptionRoutes,
  requireFresh,
  secondFactorKind,
  sqliteSource,
  type Actor,
  type Handler,
  type PasswordSignIn,
  type ProxyTrust,
  type SecondFactor,
} from "@basis-app/server";
import { createBackupServer, rule, type Logger } from "@basis-app/workbench/server";
import { APP } from "../shared/app.ts";
import { TEXTS } from "../shared/texts.ts";
import { record, type EventName } from "./events.ts";
import type { ReopenableStore } from "./reopenable.ts";
import { siteSource } from "./site-backup.ts";
import type { Sites } from "./sites.ts";

export interface BackupPlace {
  /** The folder for the backups. */
  readonly folder: string;
  /** In the image the folder must be mounted: what is written into the container itself is lost with it. */
  readonly mounted: boolean;
}
export interface BackupSetup extends BackupPlace {
  /** The folder with `app.db` and `server.key`. */
  readonly dataDir: string;
  readonly database: ReopenableStore;
  /** After a restore the app starts anew, so nothing of the state before stays in memory. */
  readonly restart: () => void;
}

const device = (path: string) => statSync(path, { throwIfNoEntry: false })?.dev;

/** Why there can be no backup, or null. */
export function placeProblem({ folder, mounted }: BackupPlace): "missing" | "not-writable" | null {
  if (mounted && (device(folder) === undefined || device(folder) === device("/"))) return "missing";
  const probe = join(folder, `.write-test-${randomUUID()}`);
  try {
    mkdirSync(folder, { recursive: true, mode: 0o700 });
    writeFileSync(probe, "");
    rmSync(probe);
    return null;
  } catch {
    return "not-writable";
  }
}

export function createBackup({
  setup,
  sites,
  passwords,
  secondFactor,
  authenticate,
  publicUrl,
  version,
  trust,
  logger,
}: {
  readonly setup: BackupSetup;
  readonly sites: Sites;
  readonly passwords: PasswordSignIn;
  readonly secondFactor: SecondFactor;
  readonly authenticate: (request: Request) => Promise<Actor | null>;
  readonly publicUrl: string;
  readonly version: string;
  readonly trust?: ProxyTrust;
  readonly logger: Logger;
}) {
  const { folder, dataDir, database, restart } = setup;
  const { store } = database;
  const problem = placeProblem(setup);
  /** Into the log of the Workbench, for what has a text there. */
  const log = {
    record({ action, details = {} }: { action: string; details?: Record<string, unknown> }) {
      const event = action.replace(/[._]/gu, "-");
      if (!Object.hasOwn(TEXTS.en, `log.${event}`)) return;
      const level = /failed|aborted|wrong/u.test(event) ? "error" : "info";
      record(logger, level, event as EventName, details);
    },
  };

  const encryption = new Encryption({
    folder: dataDir,
    settings: store.settings,
    app: APP.name,
    version,
    publicUrl: () => publicUrl,
    log,
  });
  encryption.register(secondFactorKind(store));
  encryption.register({
    id: "site.settings",
    label: { en: "Settings of the sites", de: "Einstellungen der Seiten" },
    where: { en: "Workbench → Sites", de: "Werkbank → Seiten" },
    purpose: "site",
    list: async () => sites.sealed(),
    replace: async (values) => sites.reseal(values),
  });

  let maintenance = false;
  let halted = false;
  let restored = false;
  const backups = new Backups({
    folder,
    settings: store.settings,
    sources: [
      sqliteSource({
        path: join(dataDir, "app.db"),
        countTables: ["accounts"],
        close: () => database.close(),
        reopen: () => database.reopen(),
      }),
      siteSource({
        folder: sites.folder,
        sites: {
          ids: () => sites.ids(),
          halt: () => {
            halted = true;
            return sites.halt();
          },
        },
        onPlainCopy: (site, file, reason) =>
          record(logger, "warn", "backup-plain-copy", { site, file, reason }),
        onLeftOut: (site) => record(logger, "warn", "backup-left-out", { site }),
        onRestored: () => (restored = true),
      }),
    ],
    backupKey: () => encryption.backupKey(),
    emergencySheetDownloaded: () => encryption.emergencySheetDownloaded(),
    keys: encryption,
    versions: async () => ({ [APP.name]: version, node: process.versions.node }),
    log,
    // Without a folder the schedule rests; the notice says why.
    maintenanceActive: () => maintenance || problem !== null,
    async setMaintenance(on) {
      if (on) {
        maintenance = true;
        await sites.hold();
      } else if (!restored) {
        // Nothing was replaced: everything goes on as before.
        sites.release();
        maintenance = false;
        if (halted) void sites.startAll();
        halted = false;
      }
    },
    afterRestore: () => restart(),
  });

  const emergency = new EmergencyAccess({
    encryption,
    settings: store.settings,
    accounts: emergencyAccounts({ store, passwords, secondFactor }),
    short: store.short,
    ...(trust === undefined ? {} : { trust }),
    log,
  });
  const keyRoutes = encryptionRoutes(encryption, { authenticate, emergency, app: APP.name });
  const fresh = (actor: Actor) => {
    try {
      requireFresh(actor);
      return true;
    } catch {
      return false;
    }
  };
  /** The account behind a request, as the routes of the backup take it. */
  const actors = new WeakMap<object, Actor>();
  const routes = backupRoutes({
    backups,
    async authenticate(request) {
      const actor = await authenticate(request);
      if (!actor?.account || actor.signedInBy) return null;
      const { id, email, role } = actor.account;
      const who = { id, email, role };
      actors.set(who, actor);
      return who;
    },
    fresh: (_, who) => fresh(actors.get(who)!),
  });

  const area = createBackupServer({
    state: async () => ({ status: await backups.status(), storage: await backups.storage() }),
    emergencySheetHref: "/workbench/backup?sheet=1",
  });

  const handler: Handler = async (request, info) => {
    const { pathname } = new URL(request.url);
    if (pathname === "/api/backup/place")
      return Response.json({ problem, folder }, { headers: { "cache-control": "no-store" } });
    if (problem && /^\/api\/backup(\/|$)/u.test(pathname))
      return Response.json(
        { error: { text: `No backup is possible: ${problem}` } },
        { status: 409 },
      );
    // The key is made at the first start and stays; other parts of the app hold it in memory.
    if (/^\/api\/encryption\/(change|key)$/u.test(pathname))
      return Response.json({ error: "not-found" }, { status: 404 });
    const answer = (await routes.handle(request)) ?? (await keyRoutes(request, info)) ?? null;
    if (answer?.ok && pathname === "/api/encryption/sheet" && !problem) {
      const account = (await authenticate(request))?.account;
      // The key is safe now: from here on every night, and the first backup at once.
      if (account) await backups.enableForNewInstallation(account).catch(() => {});
    }
    return answer;
  };

  return {
    handler,
    /** The page `/emergency`, for people who are not signed in. */
    emergencyPage: (async (request, info) =>
      new URL(request.url).pathname === "/emergency"
        ? ((await keyRoutes(request, info)) ?? null)
        : null) satisfies Handler,
    backups,
    encryption,
    problem,
    /** Is a backup being put back right now? */
    busy: () => maintenance,
    rules: [...area.rules, rule("*", "/api/encryption*", "backup")],
    overview: problem
      ? {
          area: "backup",
          notices: async () => [
            {
              key: "backup.place",
              level: "warn" as const,
              area: "backup",
              text: { key: `backup.${problem}`, values: { folder } },
              action: {
                label: { key: "workbench.backup.notice.open" },
                href: "/workbench/backup",
              },
            },
          ],
        }
      : area.overview,
    async start(): Promise<void> {
      await encryption.load();
      if (problem) record(logger, "warn", `backup-${problem}`, { folder });
      else backups.start();
    },
    stop: () => backups.stop(),
  };
}
