/** The manual on the web: where it is and which pages it has. Built by `website/build.ts` from `docs/`. */

/** `{lang}` becomes "de" or "en". */
export const MANUAL_URL = "https://motom001.github.io/domuspagina/{lang}/manual/";

/** In the order of the navigation. `slug`: the page's address, `file`: its Markdown file below `docs/`. */
export const MANUAL_PAGES = [
  { slug: "", file: "manual/README" },
  { slug: "apps", file: "manual/apps" },
  { slug: "setup", file: "manual/setup" },
  { slug: "first-site", file: "manual/first-site" },
  { slug: "publish", file: "manual/publish" },
  { slug: "people", file: "manual/people" },
  { slug: "roles", file: "manual/roles" },
  { slug: "assistant", file: "manual/assistant" },
  { slug: "backup", file: "manual/backup" },
  { slug: "run-safely", file: "manual/run-safely" },
  { slug: "maintenance", file: "manual/maintenance" },
  { slug: "customise", file: "manual/customise" },
  { slug: "problems", file: "manual/problems" },
  { slug: "sites", file: "sites" },
] as const;

/** A page of the manual as the help of a Workbench area. */
export const manualPage = (slug: Exclude<(typeof MANUAL_PAGES)[number]["slug"], "">) => `${slug}/`;
