/** Settings from the environment. None is required; each starts with the app's prefix. */
import { resolve } from "node:path";
import { APP } from "../shared/app.ts";

export const setting = (key: string): string | undefined =>
  process.env[`${APP.prefix}_${key}`]?.trim() || undefined;

/** A value that is no port, or the port of the app itself, opens nothing. */
export function readHomePort(value: string | undefined, taken: number): number | null {
  const wanted = Number(value ?? 3001);
  return Number.isInteger(wanted) && wanted > 0 && wanted < 65536 && wanted !== taken
    ? wanted
    : null;
}

/** A value that is no whole number of MB counts as not set. */
export function readMb(value: string | undefined, usual: number): number {
  const wanted = Number(value);
  return Number.isInteger(wanted) && wanted > 0 ? wanted : usual;
}

/** PORT: default 3000. The one the reverse proxy forwards to. */
export const port = Number(setting("PORT") ?? 3000);
/**
 * HOME_PORT: the port for the home network, default 3001; `off` for none. It shows the same
 * as PORT, but every visit counts as an internal one. Never forward it to the internet.
 */
export const homePort = readHomePort(setting("HOME_PORT"), port);
/** HOME_CERT, HOME_KEY: files with a certificate and its key; with them the port for the home speaks only https. */
const homeFiles = { cert: setting("HOME_CERT"), key: setting("HOME_KEY") };
export const homeCertificate = homeFiles.cert || homeFiles.key ? homeFiles : null;
/** HOME_URL: the address of that port, for links to it, for example `https://hall.example.org`. */
export const home =
  homePort === null
    ? null
    : {
        port: homePort,
        https: homeCertificate !== null,
        url: setting("HOME_URL")?.replace(/\/+$/u, "") ?? null,
      };
/** DATA_DIR: the database and the server key; default `./.data`. */
export const dataDir = setting("DATA_DIR") ?? ".data";
/** LOG_LEVEL: how much the log tells, until an admin chooses it in the Workbench; `debug` for 24 hours. */
export const logLevel = setting("LOG_LEVEL");
/** PUBLIC_URL: the address people use, for example your reverse proxy's. */
export const publicUrl = (setting("PUBLIC_URL") ?? `http://localhost:${port}`).replace(/\/+$/u, "");
/** SITES_DIR: the sites with their versions and data; default `sites` in the data folder. */
export const sitesDir = resolve(setting("SITES_DIR") ?? `${dataDir}/sites`);
/** INBOX_DIR: where new ZIP files are dropped; default `inbox` in the data folder. */
export const inboxDir = resolve(setting("INBOX_DIR") ?? `${dataDir}/inbox`);
/** SITE_DATA_MB: how much a site may keep in its data folder, in MB; default 1024. */
export const siteDataMb = readMb(setting("SITE_DATA_MB"), 1024);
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
