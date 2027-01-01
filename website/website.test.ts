import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { manual } from "../server/manual.ts";
import { areas } from "../shared/areas.ts";
import { MANUAL_PAGES } from "../shared/manual.ts";
import { anchor, buildWebsite } from "./build.ts";
import { LANGUAGES } from "./frame.ts";

describe("the website", () => {
  let out = "";
  let paths: string[] = [];
  // A link that leads nowhere already stops the build.
  beforeAll(() => {
    out = mkdtempSync(join(tmpdir(), "website-"));
    paths = buildWebsite(out);
  });
  afterAll(() => rmSync(out, { recursive: true, force: true }));

  it("has the start page and every page of the manual in both languages", () => {
    expect(paths).toHaveLength((MANUAL_PAGES.length + 1) * 2);
  });

  it("links only to files that are there", () => {
    for (const path of paths) {
      const html = readFileSync(join(out, path), "utf8");
      for (const [, address = ""] of html.matchAll(/(?:href|src)="([^"#]+)[^"]*"/gu)) {
        if (address.startsWith("https://")) continue;
        const file = resolve(out, dirname(path), address);
        expect(existsSync(address.endsWith("/") ? join(file, "index.html") : file), address).toBe(
          true,
        );
      }
    }
  });

  it("has the pages the Workbench points to", () => {
    const helps = areas.all().flatMap((area) => (area.help ? [area.help] : []));
    expect(helps.length).toBeGreaterThan(0);
    for (const help of helps)
      for (const language of ["de", "en"])
        expect(existsSync(join(out, language, "manual", help, "index.html")), help).toBe(true);
  });

  it("has every place the search of the Workbench leads to", async () => {
    for (const language of LANGUAGES) {
      const sections = (await manual.load(language)) ?? [];
      const pages = new Set(sections.map((s) => s.path.split("#")[0]));
      expect(pages.size, language).toBe(MANUAL_PAGES.length);
      for (const { path } of sections) {
        const [page = "", hash] = path.split("#");
        const html = readFileSync(join(out, language, "manual", page, "index.html"), "utf8");
        if (hash) expect(html, path).toContain(`id="${hash}"`);
      }
    }
  });

  it("leads on from the addresses the manual had before", () => {
    for (const { slug } of MANUAL_PAGES)
      for (const language of LANGUAGES) {
        const html = readFileSync(join(out, language, slug, "index.html"), "utf8");
        expect(html).toContain(slug ? `url=../../${language}/manual/${slug}/` : 'href="manual/"');
      }
  });

  it("has the legal pages and the family in every footer, in the language of the page", () => {
    for (const path of paths) {
      const footer = readFileSync(join(out, path), "utf8").split("<footer")[1];
      for (const address of path.startsWith("de/")
        ? ["/", "/impressum.html", "/datenschutz.html"]
        : ["/en/", "/en/legal-notice.html", "/en/privacy.html"])
        expect(footer, path).toContain(`href="https://basis-app.de${address}"`);
    }
  });

  // The privacy policy of the family promises it.
  it("loads nothing from elsewhere", () => {
    for (const path of [...paths, "index.html", "404.html"]) {
      const html = readFileSync(join(out, path), "utf8");
      expect(html, path).not.toMatch(/<(?:script|img|iframe)[^>]+src="(?:https?:)?\/\//u);
      expect(html, path).not.toMatch(/<link rel="(?:stylesheet|icon)"[^>]+href="(?:https?:)?\/\//u);
    }
    for (const style of ["frame.css", "start.css", "manual.css"])
      expect(readFileSync(join(out, style), "utf8")).not.toMatch(/url\("?(?:https?:)?\/\//u);
  });

  it("makes the same anchors as GitHub", () => {
    expect(anchor("What keeps the pages apart")).toBe("what-keeps-the-pages-apart");
    expect(anchor("Für Größe: 1. Schritt?")).toBe("für-größe-1-schritt");
  });
});
