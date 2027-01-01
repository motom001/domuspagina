/** Opens the data folder and starts the app with it; for `main.ts` and for `npm run dev`. */
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { loadServerKey, sqliteStore, type ProxyTrust } from "@basis-app/server";
import { sqliteErrorStore, sqliteReportStore, startLog } from "@basis-app/workbench/server";
import { createApp, version } from "./app.ts";
import { reopenable } from "./reopenable.ts";
import {
  backupDir,
  backupMounted,
  dataDir,
  home,
  inboxDir,
  logLevel,
  publicUrl,
  sitesDir,
} from "./settings.ts";

/** Where the Workbench keeps what an admin chose under Logging. */
const LOG_SETTINGS = "workbench.log.settings";

export async function startApp({
  trust,
  restart = () => console.log("A backup was restored. Please start DomusPagina again."),
}: { readonly trust?: ProxyTrust; readonly restart?: () => void } = {}) {
  mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  const database = reopenable(() => sqliteStore({ path: join(dataDir, "app.db") }));
  const { store } = database;
  const key = loadServerKey(join(dataDir, "server.key"));
  // Reports may carry pictures, so they have a file of their own.
  const kept = new DatabaseSync(join(dataDir, "errors.db"));
  const app = createApp({
    store,
    key,
    publicUrl,
    sitesDir,
    inboxDir,
    rescueDir: dataDir,
    homePort: home,
    backup: { folder: backupDir, mounted: backupMounted, dataDir, database, restart },
    folders: [
      { id: "data", path: dataDir },
      { id: "backup", path: backupDir },
    ],
    errorStore: sqliteErrorStore(kept),
    reportStore: sqliteReportStore(kept),
    logFolder: join(dataDir, "log"),
    ...(logLevel ? { logLevel } : {}),
    ...(trust === undefined ? {} : { trust }),
  });
  // The log lies on the disk from the start, for a week, so that it survives a restart; an admin may choose otherwise.
  if ((await store.settings.get(LOG_SETTINGS)) === null)
    await store.settings.set(LOG_SETTINGS, { storage: "disk", keepHours: 7 * 24 });
  await startLog({ log: app.log, store: store.settings, logLevel, version });
  await app.start();
  // No account and no password here: whoever opens the fresh app sets it up in the browser.
  const hint = (await app.waiting())
    ? "Open it in the browser now and set it up."
    : "Set up already.";
  await app.backup?.start();
  // Before the sites, so that a site that starts slowly does not hold up the emergency access.
  await app.rescue.watch();
  await app.sites.startAll();
  app.sites.watch();
  return { app, hint };
}
