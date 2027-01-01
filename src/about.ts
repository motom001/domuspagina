/** What DomusPagina says about itself, in "About" of the menu under the person's name and in "My account". */
import type { AboutApp, Texts } from "@basis-app/workbench";
import { APP } from "../shared/app.ts";
import { MANUAL_URL } from "../shared/manual.ts";
import { repository, version } from "./version.ts";

const source = `https://github.com/${repository}`;

/** The manual in the person's language. */
export const manualIn = (language: string) =>
  MANUAL_URL.replace("{lang}", language.startsWith("de") ? "de" : "en");

export const aboutApp = ({ language, t }: Texts): AboutApp => ({
  name: APP.name,
  version,
  text: t("about.text"),
  licence: "Apache-2.0",
  source,
  manual: manualIn(language),
  releases: `${source}/releases`,
  // Written by the build (vite.config.ts), so `npm run dev` has none.
  ...(import.meta.env.PROD ? { notices: "/third-party-notices.txt" } : {}),
  support: APP.sponsor,
});
