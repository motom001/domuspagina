/** The container's start: finds the user of the data folder, drops root for good, then starts the app. */
import { startContainer } from "@basis-app/server";
import { APP } from "../shared/app.ts";
import { dataDir, port } from "./settings.ts";

await startContainer({ app: APP.name, dir: dataDir, port });
await import("./main.ts");
