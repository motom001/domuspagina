import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { areas } from "../shared/areas.ts";
import { MANUAL_PAGES } from "../shared/manual.ts";
import { anchor, buildManual } from "./manual.ts";

describe("the manual", () => {
  let out = "";
  let paths: string[] = [];
  // A link that leads nowhere already stops the build.
  beforeAll(() => {
    out = mkdtempSync(join(tmpdir(), "manual-"));
    paths = buildManual(out);
  });
  afterAll(() => rmSync(out, { recursive: true, force: true }));

  it("has every page in both languages", () => {
    expect(paths).toHaveLength(MANUAL_PAGES.length * 2);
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
        expect(existsSync(join(out, language, help, "index.html")), help).toBe(true);
  });

  it("makes the same anchors as GitHub", () => {
    expect(anchor("What keeps the pages apart")).toBe("what-keeps-the-pages-apart");
    expect(anchor("Für Größe: 1. Schritt?")).toBe("für-größe-1-schritt");
  });
});
