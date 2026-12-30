/**
 * Builds the manual for GitHub Pages from the Markdown in `docs/`: `npm run manual`, result in `site/`.
 *
 *     /            picks the language of the browser
 *     /de/ /en/    one folder per page, so the help links of the Workbench fit ("publish/")
 *
 * The same files read well on GitHub. A link to a page, heading or picture that does not exist stops the build.
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { Marked, type Token, type Tokens } from "marked";
import { APP } from "../shared/app.ts";
import { MANUAL_PAGES } from "../shared/manual.ts";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const REPOSITORY = "https://github.com/motom001/domuspagina";
const LANGUAGES = ["de", "en"] as const;
type Language = (typeof LANGUAGES)[number];

const T = {
  de: {
    manual: "Handbuch",
    other: "English",
    skip: "Zum Inhalt",
    start: "Überblick",
    pages: "Seiten des Handbuchs",
    before: "Zurück",
    next: "Weiter",
    edit: "Diese Seite auf GitHub",
  },
  en: {
    manual: "Manual",
    other: "Deutsch",
    skip: "Skip to the content",
    start: "Overview",
    pages: "Pages of the manual",
    before: "Back",
    next: "Next",
    edit: "This page on GitHub",
  },
} satisfies Record<Language, Record<string, string>>;

const escape = (text: string) =>
  text
    .replace(/&/gu, "&amp;")
    .replace(/</gu, "&lt;")
    .replace(/>/gu, "&gt;")
    .replace(/"/gu, "&quot;");

/** The Markdown file of a page; German files end in `.de.md`. */
const source = (file: string, language: Language) =>
  resolve(ROOT, "docs", language === "de" ? `${file}.de.md` : `${file}.md`);

/** The words of a heading, without its formatting. */
const plain = (tokens: readonly Token[]): string =>
  tokens
    .map((t) => ("tokens" in t && t.tokens ? plain(t.tokens) : "text" in t ? String(t.text) : ""))
    .join("");

/** The same anchors as on GitHub. */
export const anchor = (heading: string) =>
  heading
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, "")
    .replace(/\s/gu, "-");

interface Page {
  readonly slug: string;
  readonly path: string;
  readonly language: Language;
  readonly title: string;
  readonly text: string;
  readonly anchors: ReadonlySet<string>;
}

function readPage(slug: string, file: string, language: Language): Page {
  const path = source(file, language);
  // The line that leads to the other language is part of the frame here.
  const text = readFileSync(path, "utf8").replace(/^.*\*\*(?:English|Deutsch)\*\*.*\n/mu, "");
  const headings = new Marked()
    .lexer(text)
    .filter((t): t is Tokens.Heading => t.type === "heading");
  const [first] = headings;
  if (first?.depth !== 1) throw new Error(`${path}: the page needs a title.`);
  return {
    slug,
    path,
    language,
    title: plain(first.tokens),
    text,
    anchors: new Set(headings.map((h) => anchor(plain(h.tokens)))),
  };
}

/** Builds everything into `out` and returns the paths of the pages. */
export function buildManual(out: string): string[] {
  const pages = LANGUAGES.flatMap((language) =>
    MANUAL_PAGES.map(({ slug, file }) => readPage(slug, file, language)),
  );
  const byPath = new Map(pages.map((page) => [page.path, page]));
  const pictures = new Set<string>();
  const up = (page: Page) => (page.slug ? "../../" : "../");
  const address = (from: Page, to: Page) =>
    `${up(from)}${to.language}/${to.slug ? `${to.slug}/` : ""}`;

  const link = (page: Page, href: string): string => {
    if (href.startsWith("https://")) return href;
    const wrong = () => new Error(`${relative(ROOT, page.path)}: "${href}" leads nowhere.`);
    if (/^[a-z][a-z0-9+.-]*:/iu.test(href)) throw wrong();
    const [path = "", hash] = href.split("#");
    const file = path ? resolve(dirname(page.path), path) : page.path;
    const target = byPath.get(file);
    if (target) {
      if (hash && !target.anchors.has(decodeURIComponent(hash))) throw wrong();
      return `${path ? address(page, target) : ""}${hash ? `#${hash}` : ""}`;
    }
    if (!file.startsWith(ROOT) || !existsSync(file)) throw wrong();
    return `${REPOSITORY}/blob/main/${relative(ROOT, file).split(sep).join("/")}${hash ? `#${hash}` : ""}`;
  };
  const picture = (page: Page, src: string): string => {
    const file = resolve(dirname(page.path), src);
    if (!file.startsWith(join(ROOT, "docs") + sep) || !existsSync(file))
      throw new Error(`${relative(ROOT, page.path)}: the picture "${src}" is missing.`);
    pictures.add(file);
    return `${up(page)}images/${basename(file)}`;
  };

  const body = (page: Page): string =>
    new Marked({
      renderer: {
        heading({ tokens, depth }) {
          const id = anchor(plain(tokens));
          return `<h${depth} id="${escape(id)}">${this.parser.parseInline(tokens)}</h${depth}>\n`;
        },
        link({ href, tokens }) {
          return `<a href="${escape(link(page, href))}">${this.parser.parseInline(tokens)}</a>`;
        },
        image({ href, text }) {
          return `<img class="ba-site-shot" src="${escape(picture(page, href))}" alt="${escape(text)}" />`;
        },
        // The only HTML in the pages: pictures with a width, which Markdown cannot say.
        html({ text }) {
          const [, src, width, alt] =
            /^<img src="([^"]+)" width="(\d+)" alt="([^"]+)">\s*$/u.exec(text) ?? [];
          if (!src) throw new Error(`${relative(ROOT, page.path)}: HTML is not allowed: ${text}`);
          return `<img class="ba-site-shot" src="${escape(picture(page, src))}" width="${width}" alt="${alt}" />\n`;
        },
      },
    })
      .parse(page.text, { async: false })
      .replace(/<table>/gu, '<div class="manual-table" tabindex="0"><table>')
      .replace(/<\/table>/gu, "</table></div>");

  const html = (page: Page): string => {
    const t = T[page.language];
    const own = pages.filter((p) => p.language === page.language);
    const at = own.indexOf(page);
    const other = pages.find((p) => p.slug === page.slug && p.language !== page.language)!;
    const step = (to: Page | undefined, label: string, rel: string) =>
      to
        ? `<a class="ba-site-button" rel="${rel}" href="${address(page, to)}"><span><small>${label}</small>${escape(to.slug ? to.title : t.start)}</span></a>`
        : "<span></span>";
    const title = page.slug ? `${page.title} · ${APP.name}` : page.title;
    return `<!doctype html>
<html lang="${page.language}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escape(title)}</title>
<link rel="icon" href="${up(page)}logo.svg" />
<link rel="alternate" hreflang="${other.language}" href="${address(page, other)}" />
<link rel="stylesheet" href="${up(page)}manual.css" />
</head>
<body class="ba-site">
<a class="ba-site-skip" href="#content">${t.skip}</a>
<header class="ba-site-header"><div class="ba-site-wrap ba-site-header__bar">
<a class="ba-site-brand" href="${address(page, own[0]!)}"><img src="${up(page)}logo.svg" alt="" />${APP.name}<span class="ba-site-brand__part">${t.manual}</span></a>
<div class="ba-site-header__end manual-end">
<a href="${address(page, other)}" lang="${other.language}" hreflang="${other.language}">${t.other}</a>
<a href="${REPOSITORY}">GitHub</a>
</div>
</div></header>
<div class="ba-site-wrap manual">
<nav class="manual-nav" aria-label="${t.pages}"><ul>
${own
  .map(
    (p) =>
      `<li><a href="${address(page, p)}"${p === page ? ' aria-current="page"' : ""}>${escape(p.slug ? p.title : t.start)}</a></li>`,
  )
  .join("\n")}
</ul></nav>
<main id="content" class="manual-text">
${body(page)}
<nav class="manual-steps" aria-label="${t.before} / ${t.next}">${step(own[at - 1], t.before, "prev")}${step(own[at + 1], t.next, "next")}</nav>
<p class="manual-source"><a href="${REPOSITORY}/blob/main/${relative(ROOT, page.path).split(sep).join("/")}">${t.edit}</a></p>
</main>
</div>
</body>
</html>
`;
  };

  // Everything is worked out before the first file is written, so a mistake leaves the old result alone.
  const done = pages.map((page) => ({
    path: `${page.language}/${page.slug ? `${page.slug}/` : ""}index.html`,
    text: html(page),
  }));
  rmSync(out, { recursive: true, force: true });
  mkdirSync(join(out, "images"), { recursive: true });
  for (const { path, text } of done) {
    mkdirSync(dirname(join(out, path)), { recursive: true });
    writeFileSync(join(out, path), text);
  }
  for (const file of pictures) copyFileSync(file, join(out, "images", basename(file)));
  copyFileSync(join(ROOT, "public/logo.svg"), join(out, "logo.svg"));
  const css = [
    "node_modules/@basis-app/ui/src/tokens.css",
    "node_modules/@basis-app/ui/src/web/web.css",
  ]
    .map((file) => readFileSync(join(ROOT, file), "utf8"))
    .join("\n");
  const brand = (accent: string, ink: string) =>
    `--ba-accent: ${accent}; --ba-accent-ink: ${ink}; --ba-highlight: ${accent}; --ba-accent-soft: color-mix(in srgb, ${accent} 14%, var(--ba-surface));`;
  writeFileSync(
    join(out, "manual.css"),
    `${css}
:root { ${brand(APP.colour, APP.colourInk)} }
@media (prefers-color-scheme: dark) { :root:root { ${brand(APP.colourDark, APP.colourDarkInk)} } }
${readFileSync(join(ROOT, "scripts/manual.css"), "utf8")}`,
  );
  writeFileSync(
    join(out, "index.html"),
    `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${APP.name}</title>
<link rel="icon" href="logo.svg" />
<link rel="stylesheet" href="manual.css" />
<script>location.replace((navigator.language || "").toLowerCase().startsWith("de") ? "de/" : "en/");</script>
</head>
<body class="ba-site"><main class="ba-site-wrap ba-site-band">
<h1>${APP.name}</h1>
<p><a href="de/" lang="de">Handbuch auf Deutsch</a> · <a href="en/">Manual in English</a></p>
</main></body>
</html>
`,
  );
  return done.map(({ path }) => path);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = join(ROOT, "site");
  console.log(
    `${buildManual(out).length} pages of the manual are in ${relative(process.cwd(), out)}/`,
  );
}
