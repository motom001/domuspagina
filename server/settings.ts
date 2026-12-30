/** Settings from the environment. None is required; each starts with the app's prefix. */
import { resolve } from "node:path";
import { APP } from "../shared/app.ts";

export const setting = (key: string): string | undefined =>
  process.env[`${APP.prefix}_${key}`]?.trim() || undefined;

/** PORT: default 3000. */
export const port = Number(setting("PORT") ?? 3000);
/** DATA_DIR: the database and the server key; default `./.data`. */
export const dataDir = setting("DATA_DIR") ?? ".data";
/** PUBLIC_URL: the address people use, for example your reverse proxy's. */
export const publicUrl = (setting("PUBLIC_URL") ?? `http://localhost:${port}`).replace(/\/+$/u, "");
/** ADMIN_EMAIL: the first account, made on the first start. */
export const adminEmail = setting("ADMIN_EMAIL") ?? "admin@example.org";
/** SITES_DIR: the sites with their versions and data; default `sites` in the data folder. */
export const sitesDir = resolve(setting("SITES_DIR") ?? `${dataDir}/sites`);
/** INBOX_DIR: where new ZIP files are dropped; default `inbox` in the data folder. */
export const inboxDir = resolve(setting("INBOX_DIR") ?? `${dataDir}/inbox`);
/**
 * BACKUP_DIR: where the backups go; `/backup` in the image, otherwise `backups` in the data folder. It never lies in
 * the folder of the sites.
 */
export const backupDir = resolve(setting("BACKUP_DIR") ?? `${dataDir}/backups`);
/** BACKUP_MOUNTED: set by the image, not by people: the folder for the backups must be mounted. */
export const backupMounted = setting("BACKUP_MOUNTED") === "yes";
/**
 * VERSION, COMMIT, BUILT: set by the image's build, not by people. Without them it is the version of
 * `package.json`, which stays the same between two releases.
 */
export const build = {
  version: setting("VERSION"),
  commit: setting("COMMIT") ?? null,
  built: setting("BUILT") ?? null,
};
/** TRUST_PROXY: whose X-Forwarded-For counts; default `auto`. */
export const trustProxy = setting("TRUST_PROXY");
