/**
 * Emergency access for an admin without a password: `Rescue` of basis-app looks for the file `RESCUE` in the
 * data folder and answers in it with a one-time link. Windows likes to add `.txt` to the name, unseen, so that name counts too.
 */
import { constants } from "node:fs";
import { access } from "node:fs/promises";
import { join } from "node:path";
import { Rescue, type RescueOptions } from "@basis-app/server";
import type { Logger } from "@basis-app/workbench/server";
import { record } from "./events.ts";

export const RESCUE_FILES = ["RESCUE", "RESCUE.txt"] as const;
const EVERY = 30_000;

export function createRescue(options: Omit<RescueOptions, "file">, folder: string, logger: Logger) {
  const files = RESCUE_FILES.map((name) => ({
    name,
    path: join(folder, name),
    rescue: new Rescue({ ...options, file: join(folder, name) }),
    /** The last problem told, so that the log does not repeat it at every look. */
    told: "",
  }));
  let timer: ReturnType<typeof setInterval> | undefined;

  /** Looks at the files once. */
  async function check(): Promise<void> {
    for (const file of files) {
      try {
        // Without the right to write, every look would make a link that nobody ever sees.
        await access(file.path, constants.R_OK | constants.W_OK);
        const result = await file.rescue.check();
        if (result === "created") record(logger, "warn", "rescue-link", { file: file.name });
        else if (result === "refused" || result === "reported")
          record(logger, "warn", "rescue-refused", { file: file.name });
        file.told = "";
      } catch (e) {
        const { code } = e as NodeJS.ErrnoException;
        const error = code === "ENOENT" ? "" : String(e);
        if (error && error !== file.told)
          record(logger, "error", "rescue-failed", { file: file.name, error });
        file.told = error;
      }
    }
  }

  return {
    /** For the page behind the link; the links of both files are kept in the same store. */
    pages: files[0]!.rescue,
    check,
    async watch(): Promise<void> {
      await check();
      timer ??= setInterval(() => void check(), EVERY).unref();
    },
    stop(): void {
      clearInterval(timer);
      timer = undefined;
    },
  };
}
