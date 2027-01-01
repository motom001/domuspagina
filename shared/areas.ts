/** The areas of the Workbench: the app's own first, then the standard ones. Browser and server read the same list. */
import { createAreaList, SIGN_IN_PROTECTION_AREA, standardAreas } from "@basis-app/workbench";
import { manualPage } from "./manual.ts";

/** What every app has; each leads to its page of the manual. */
const HELP = {
  users: "people",
  region: "customise",
  languages: "customise",
  designs: "customise",
  logging: "problems",
  log: "problems",
  errors: "problems",
  "maintenance-mode": "maintenance",
  health: "maintenance",
  versions: "setup",
} as const;
const standard = standardAreas({
  users: "shown",
  region: "shown",
  languages: "shown",
  designs: "shown",
  logging: "shown",
  log: "shown",
  errors: "shown",
  // Few need it; the search finds it, and "Customise Workbench" shows it.
  "maintenance-mode": "hidden",
  health: "shown",
  versions: "shown",
}).map((area) => ({ ...area, help: manualPage(HELP[area.path as keyof typeof HELP]) }));
const [users, ...others] = standard;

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
    users!,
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
    ...others,
  ],
});

/** What the navigation shows until an admin chooses otherwise; only the last level, "all", shows the hidden areas. */
export const START_LEVEL = "household";
