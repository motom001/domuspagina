/** The areas of the Workbench: the app's own first, then the standard ones. Browser and server read the same list. */
import {
  createAreaList,
  DESIGNS_AREA,
  LANGUAGES_AREA,
  REGION_AREA,
  SIGN_IN_PROTECTION_AREA,
  USERS_AREA,
} from "@basis-app/workbench";
import { manualPage } from "./manual.ts";

export const areas = createAreaList({
  groups: ["own", "accounts", "data", "settings", "maintenance"],
  groupIcons: { own: "house" },
  areas: [
    {
      path: "sites",
      group: "own",
      icon: "package",
      middle: true,
      counter: "sites",
      onTheGo: 1,
      help: manualPage("publish"),
    },
    { path: "assistant", group: "own", icon: "plug", help: manualPage("assistant") },
    { ...USERS_AREA, help: manualPage("people") },
    { ...SIGN_IN_PROTECTION_AREA, group: "accounts", help: manualPage("people") },
    {
      path: "roles",
      group: "accounts",
      icon: "users",
      middle: true,
      counter: "roles",
      help: manualPage("roles"),
    },
    { path: "rights", group: "accounts", icon: "shield", help: manualPage("roles") },
    { path: "backup", group: "data", icon: "archive", help: manualPage("backup") },
    { path: "inbox", group: "settings", icon: "archive", help: manualPage("publish") },
    { ...REGION_AREA, help: manualPage("customise") },
    { ...LANGUAGES_AREA, help: manualPage("customise") },
    { ...DESIGNS_AREA, help: manualPage("customise") },
    {
      path: "log",
      group: "maintenance",
      icon: "scroll-text",
      middle: true,
      help: manualPage("problems"),
    },
    { path: "versions", group: "maintenance", icon: "info", help: manualPage("setup") },
  ],
});
