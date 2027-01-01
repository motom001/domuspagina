/**
 * Builds the website for GitHub Pages: `npm run website`, result in `site/`.
 *
 *     /                    picks the language of the browser
 *     /de/ /en/            the start page (start.ts)
 *     /de/manual/ …        the manual from the Markdown in `docs/`, one folder per page, so the help links of the
 *                          Workbench fit ("publish/")
 *     /de/publish/ …       where the manual lay before; installed versions still link there, so they lead on
 *
 * The files of the manual read well on GitHub too. A link to a page, heading or picture that does not exist stops
 * the build.
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { Marked, type Token, type Tokens } from "marked";
import { APP } from "../shared/app.ts";
import { MANUAL_PAGES } from "../shared/manual.ts";
import { escape, frame, LANGUAGES, REPOSITORY, SITE, type Language } from "./frame.ts";
import { PICTURES, startPage } from "./start.ts";

const ROOT = fileURLToPath(new URL("..", import.meta.url));

const T = {
  de: {
    start: "Überblick",
    pages: "Seiten des Handbuchs",
    before: "Zurück",
    next: "Weiter",
    edit: "Diese Seite auf GitHub",
  },
  en: {
    start: "Overview",
    pages: "Pages of the manual",
    before: "Back",
    next: "Next",
    edit: "This page on GitHub",
  },
} satisfies Record<Language, Record<string, string>>;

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

/** The first paragraph in plain words, for search engines and shared links. */
const summary = (text: string) => {
  const first = new Marked().lexer(text).find((t) => t.type === "paragraph");
  return first && "tokens" in first && first.tokens ? plain(first.tokens) : "";
};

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
export function buildWebsite(out: string): string[] {
  const pages = LANGUAGES.flatMap((language) =>
    MANUAL_PAGES.map(({ slug, file }) => readPage(slug, file, language)),
  );
  const byPath = new Map(pages.map((page) => [page.path, page]));
  const pictures = new Set<string>();
  const up = (page: Page) => (page.slug ? "../../../" : "../../");
  const address = (from: Page, to: Page) =>
    `${up(from)}${to.language}/manual/${to.slug ? `${to.slug}/` : ""}`;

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
    const step = (to: Page | undefined, label: string, rel: string) =>
      to
        ? `<a class="ba-site-button" rel="${rel}" href="${address(page, to)}"><span><small>${label}</small>${escape(to.slug ? to.title : t.start)}</span></a>`
        : "<span></span>";
    return frame({
      language: page.language,
      path: `manual/${page.slug ? `${page.slug}/` : ""}`,
      title: page.slug ? `${page.title} · ${APP.name}` : page.title,
      description: summary(page.text) || page.title,
      current: "manual",
      style: "manual.css",
      main: `<div class="ba-site-wrap manual">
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
</div>`,
    });
  };

  const leadOn = (to: string) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${APP.name}</title>
<link rel="canonical" href="${SITE}${to}" />
<meta http-equiv="refresh" content="0; url=../../${to}" />
<script>location.replace("../../${to}" + location.hash);</script>
</head>
<body><a href="../../${to}">${APP.name}</a></body>
</html>
`;

  // Everything is worked out before the first file is written, so a mistake leaves the old result alone.
  const done = [
    ...LANGUAGES.map((language) => ({
      path: `${language}/index.html`,
      text: startPage(language),
    })),
    ...pages.map((page) => ({
      path: `${page.language}/manual/${page.slug ? `${page.slug}/` : ""}index.html`,
      text: html(page),
    })),
  ];
  const moved = pages
    .filter((page) => page.slug)
    .map((page) => ({
      path: `${page.language}/${page.slug}/index.html`,
      text: leadOn(`${page.language}/manual/${page.slug}/`),
    }));
  rmSync(out, { recursive: true, force: true });
  mkdirSync(join(out, "images"), { recursive: true });
  for (const { path, text } of [...done, ...moved]) {
    mkdirSync(dirname(join(out, path)), { recursive: true });
    writeFileSync(join(out, path), text);
  }
  for (const name of PICTURES) pictures.add(join(ROOT, "docs/manual/images", name));
  for (const file of pictures) copyFileSync(file, join(out, "images", basename(file)));
  const font = "node_modules/@fontsource/bagel-fat-one";
  for (const [from, to] of [
    ["public/logo.svg", "logo.svg"],
    ["public/social-preview.png", "social-preview.png"],
    ["website/manual.css", "manual.css"],
    ["website/start.css", "start.css"],
    ["website/start.js", "start.js"],
    [`${font}/files/bagel-fat-one-latin-400-normal.woff2`, "bagel-fat-one.woff2"],
    [`${font}/LICENSE`, "bagel-fat-one.txt"],
  ] as const)
    copyFileSync(join(ROOT, from), join(out, to));
  const css = [
    "node_modules/@basis-app/ui/src/tokens.css",
    "node_modules/@basis-app/ui/src/web/web.css",
    "website/frame.css",
  ]
    .map((file) => readFileSync(join(ROOT, file), "utf8"))
    .join("\n");
  const brand = (accent: string, ink: string) =>
    `--ba-accent: ${accent}; --ba-accent-ink: ${ink}; --ba-highlight: ${accent}; --ba-accent-soft: color-mix(in srgb, ${accent} 14%, var(--ba-surface));`;
  writeFileSync(
    join(out, "frame.css"),
    `${css}
:root { ${brand(APP.colour, APP.colourInk)} }
@media (prefers-color-scheme: dark) { :root:root { ${brand(APP.colourDark, APP.colourDarkInk)} } }
`,
  );
  // GitHub Pages shows 404.html at any depth, so its addresses are whole ones.
  const small = (base: string, extra: string, body: string) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${APP.name}</title>
<link rel="icon" href="${base}logo.svg" />
<link rel="stylesheet" href="${base}frame.css" />
<link rel="stylesheet" href="${base}start.css" />${extra}
</head>
<body class="ba-site"><main class="lost">
<img src="${base}logo.svg" alt="" width="120" height="120" />
${body}
</main></body>
</html>
`;
  writeFileSync(
    join(out, "index.html"),
    small(
      "",
      `
<meta property="og:title" content="${APP.name}" />
<meta property="og:image" content="${SITE}social-preview.png" />
<script>location.replace((navigator.language || "").toLowerCase().startsWith("de") ? "de/" : "en/");</script>`,
      `<h1>${APP.name}</h1>
<p><a href="de/" lang="de">Deutsch</a> · <a href="en/">English</a></p>`,
    ),
  );
  const base = new URL(SITE).pathname;
  writeFileSync(
    join(out, "404.html"),
    small(
      base,
      "",
      `<h1>404</h1>
<p lang="de">Hinter diesem Fenster wohnt keine Seite. <a href="${base}de/">Zur Startseite</a></p>
<p>No page lives behind this window. <a href="${base}en/">To the start page</a></p>`,
    ),
  );
  return done.map(({ path }) => path);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = join(ROOT, "site");
  console.log(
    `${buildWebsite(out).length} pages of the website are in ${relative(process.cwd(), out)}/`,
  );
}
