/** The manual for the search of the Workbench: the pages in `docs/`, opened on the web (`shared/manual.ts`). */
import { manualFolder } from "@basis-app/workbench/server";
import { MANUAL_PAGES, MANUAL_URL } from "../shared/manual.ts";

const DOCS = new URL("../docs/", import.meta.url);
type ManualSource = ReturnType<typeof manualFolder>;

const withoutLanguage = (file: string) => file.replace(/(?:\.[a-z]{2})?\.md$/u, "");

/** The pages of one folder below `docs/`; each opens at its address on the web. */
const pagesIn = (folder: "" | "manual/"): ManualSource =>
  manualFolder({
    folder: new URL(folder, DOCS),
    // The personas are for whoever builds the app.
    leaveOut: folder ? [] : ["personas.md"],
    path: (file) => {
      const page = MANUAL_PAGES.find((p) => p.file === folder + withoutLanguage(file));
      return page?.slug ? `${page.slug}/` : "";
    },
  });

const folders = [pagesIn("manual/"), pagesIn("")];

export const manual: ManualSource = {
  href: MANUAL_URL,
  load: async (language) =>
    (await Promise.all(folders.map((folder) => folder.load(language)))).flatMap(
      (sections) => sections ?? [],
    ),
};
