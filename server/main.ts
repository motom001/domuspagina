/** The app as it runs for people: `npm run build`, then `npm start`. */
import {
  Startup,
  chain,
  listenEarly,
  nodeListener,
  parseTrust,
  siteFiles,
} from "@basis-app/server";
import { fileURLToPath } from "node:url";
import { APP } from "../shared/app.ts";
import { version } from "./app.ts";
import { listenHome } from "./home.ts";
import { homeCertificate, homePort, port, publicUrl, setting, trustProxy } from "./settings.ts";
import { startApp } from "./start.ts";

const { trust, error } = parseTrust(trustProxy);
if (error) console.warn(error);
if (homePort === null && setting("HOME_PORT") !== "off")
  console.warn(
    `${APP.prefix}_HOME_PORT is no port of its own: there is no port for the home network.`,
  );

// The port is open at once and shows "… is starting" until the app is ready.
const startup = new Startup({
  appName: APP.name,
  version,
  steps: [{ key: "database" }],
  onError: (e, step) => console.error(`The start stopped in step ${step}:`, e),
});
const early = await listenEarly(startup, { port, trust });
try {
  startup.step("database");
  // The answer about the restore reaches the page first; then the container starts anew.
  const restart = () => void setTimeout(() => process.kill(process.pid, "SIGTERM"), 4000);
  const { app, hint } = await startApp({ trust, restart });
  const page = siteFiles({ folder: fileURLToPath(new URL("../dist", import.meta.url)) });
  early.serve(nodeListener(chain(app.handler, page), { trust, onError: (e) => console.error(e) }));
  const closeHome =
    homePort === null
      ? null
      : listenHome({
          handler: chain(app.home, page),
          port: homePort,
          certificate: homeCertificate,
          logger: app.log.module("sites"),
        });
  // The container stops: the sites end with it.
  for (const signal of ["SIGTERM", "SIGINT"] as const)
    process.once(signal, () => {
      closeHome?.();
      app.rescue.stop();
      app.backup?.stop();
      app.sites.stop();
      app.stop();
      process.exit(0);
    });
  console.log(`${APP.name} is ready: ${publicUrl}\n${hint}`);
} catch (e) {
  startup.fail(e);
  // The start page tells why for a while, then whatever runs the app may start it again.
  setTimeout(() => process.exit(1), 60_000);
}
