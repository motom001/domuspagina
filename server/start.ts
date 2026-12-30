/** Opens the data folder and starts the app with it; for `main.ts` and for `npm run dev`. */
import { randomBytes } from "node:crypto";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { loadServerKey, sqliteStore, type ProxyTrust } from "@basis-app/server";
import { createApp } from "./app.ts";
import { reopenable } from "./reopenable.ts";
import {
  adminEmail,
  backupDir,
  backupMounted,
  dataDir,
  home,
  inboxDir,
  publicUrl,
  sitesDir,
} from "./settings.ts";

export async function startApp({
  trust,
  restart = () => console.log("A backup was restored. Please start DomusPagina again."),
}: { readonly trust?: ProxyTrust; readonly restart?: () => void } = {}) {
  mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  const database = reopenable(() => sqliteStore({ path: join(dataDir, "app.db") }));
  const { store } = database;
  const key = loadServerKey(join(dataDir, "server.key"));
  const app = createApp({
    store,
    key,
    publicUrl,
    sitesDir,
    inboxDir,
    rescueDir: dataDir,
    homePort: home,
    backup: { folder: backupDir, mounted: backupMounted, dataDir, database, restart },
    ...(trust === undefined ? {} : { trust }),
  });
  const password = randomBytes(12).toString("base64url");
  const signIn = (await app.firstAccount(adminEmail, password))
    ? `${adminEmail} / ${password} (shown only now)`
    : "with the account from the first start";
  await app.backup?.start();
  // Before the sites, so that a site that starts slowly does not hold up the emergency access.
  await app.rescue.watch();
  await app.sites.startAll();
  app.sites.watch();
  return { app, signIn };
}
