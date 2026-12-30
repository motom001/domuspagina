/** The areas of the Workbench: the app's own first, then the standard ones. Browser and server read the same list. */
import {
  createAreaList,
  DESIGNS_AREA,
  LANGUAGES_AREA,
  REGION_AREA,
  USERS_AREA,
} from "@basis-app/workbench";
import { manualPage } from "./manual.ts";

export const areas = createAreaList({
  groups: ["own", "accounts", "settings", "maintenance"],
  areas: [
    {
      path: "sites",
      group: "own",
      middle: true,
      counter: "sites",
      onTheGo: 1,
      help: manualPage("publish"),
    },
    { path: "assistant", group: "own", help: manualPage("assistant") },
    { ...USERS_AREA, help: manualPage("people") },
    { ...REGION_AREA, help: manualPage("customise") },
    { ...LANGUAGES_AREA, help: manualPage("customise") },
    { ...DESIGNS_AREA, help: manualPage("customise") },
    { path: "log", group: "maintenance", middle: true, help: manualPage("problems") },
    { path: "versions", group: "maintenance", help: manualPage("setup") },
  ],
});
