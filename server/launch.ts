/** The container's start: finds the user of the data folder, drops root for good, then starts the app. */
import { statSync } from "node:fs";
import { chooseDataOwner, handOverData, startContainer } from "@basis-app/server";
import { APP } from "../shared/app.ts";
import { backupDir, dataDir, port } from "./settings.ts";

// Docker makes a missing folder for the backups as root: it goes to the user of the data folder, as that one does.
if (process.getuid?.() === 0)
  try {
    const { uid, gid } = statSync(dataDir);
    if (statSync(backupDir).uid === 0) handOverData(backupDir, chooseDataOwner({ uid, gid }).user);
  } catch (e) {
    console.error(`The folder for the backups could not be handed over: ${String(e)}`);
  }

await startContainer({ app: APP.name, dir: dataDir, port });
await import("./main.ts");
