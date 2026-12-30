/** The choice for all sites: does a ZIP in the inbox go online at once, or does it wait for a person? */
import type { Store } from "@basis-app/server";
import { isInboxMode, type InboxMode } from "../shared/sites.ts";

const NAME = "domuspagina.inbox";

export const createInboxChoice = (settings: Store["settings"]) => ({
  async get(): Promise<InboxMode> {
    const kept: unknown = await settings.get(NAME);
    return isInboxMode(kept) ? kept : "publish";
  },
  set: (mode: InboxMode) => settings.set(NAME, mode),
});
export type InboxChoice = ReturnType<typeof createInboxChoice>;
