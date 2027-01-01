/** What every page of the website has around it: head, header and footer, as in the whole basis-app family. */
import { APP } from "../shared/app.ts";

export const LANGUAGES = ["de", "en"] as const;
export type Language = (typeof LANGUAGES)[number];

/** Where the website lives: links that are shared need whole addresses. */
export const SITE = "https://motom001.github.io/domuspagina/";
export const REPOSITORY = "https://github.com/motom001/domuspagina";

const T = {
  de: {
    skip: "Zum Inhalt",
    navigation: "Seiten der Webseite",
    sections: "Auf dieser Seite",
    website: "Webseite",
    manual: "Handbuch",
    source: "Quellcode",
    language: "Sprache",
    family: `${APP.name} gehört zur <a href="https://basis-app.de/">basis-app-Familie</a>.`,
    app: "Die App",
    project: "Das Projekt",
    setup: "Einrichten",
    problems: "Wenn etwas nicht klappt",
    licence: "Lizenz: Apache-2.0",
    support: "Projekt unterstützen",
    legal: "Rechtliches",
    notice: ["Impressum", "https://basis-app.de/impressum.html"],
    privacy: ["Datenschutz", "https://basis-app.de/datenschutz.html"],
  },
  en: {
    skip: "Skip to the content",
    navigation: "Pages of the website",
    sections: "On this page",
    website: "Website",
    manual: "Manual",
    source: "Source code",
    language: "Language",
    family: `${APP.name} belongs to the <a href="https://basis-app.de/en/">basis-app family</a>.`,
    app: "The app",
    project: "The project",
    setup: "Set up",
    problems: "When something does not work",
    licence: "Licence: Apache-2.0",
    support: "Support the project",
    legal: "Legal",
    notice: ["Legal notice", "https://basis-app.de/en/legal-notice.html"],
    privacy: ["Privacy policy", "https://basis-app.de/en/privacy.html"],
  },
} as const;

export const escape = (text: string) =>
  text
    .replace(/&/gu, "&amp;")
    .replace(/</gu, "&lt;")
    .replace(/>/gu, "&gt;")
    .replace(/"/gu, "&quot;");

const NAMES = { de: ["DE", "Deutsch"], en: ["EN", "English"] } as const;

export interface Frame {
  readonly language: Language;
  /** Address of the page below its language, such as "manual/publish/"; "" is the start page. */
  readonly path: string;
  readonly title: string;
  readonly description: string;
  readonly current: "website" | "manual";
  /** Style sheet and script of its own, both at the top of the website. */
  readonly style: string;
  readonly script?: string;
  /** Parts of a long page, shown below "Website": anchor and name. */
  readonly sections?: readonly (readonly [string, string])[];
  readonly main: string;
}

/** A whole page: `main` with the header and footer of the family around it. */
export function frame(page: Frame): string {
  const t = T[page.language];
  const root = "../".repeat(page.path.split("/").length);
  const home = `${root}${page.language}/`;
  const other = page.language === "de" ? "en" : "de";
  const whole = (language: Language) => `${SITE}${language}/${page.path}`;
  const current = (name: Frame["current"]) => (page.current === name ? ' aria-current="page"' : "");
  const sections = page.sections
    ? `<ul class="sections" aria-label="${t.sections}">${page.sections
        .map(([id, name]) => `<li><a href="#${id}">${escape(name)}</a></li>`)
        .join("")}</ul>`
    : "";
  const one = (language: Language) =>
    language === page.language
      ? `<span aria-current="true">${NAMES[language][0]}</span>`
      : `<a href="${root}${other}/${page.path}" hreflang="${other}" lang="${other}" title="${NAMES[other][1]}">${NAMES[other][0]}</a>`;
  return `<!doctype html>
<html lang="${page.language}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escape(page.title)}</title>
<meta name="description" content="${escape(page.description)}" />
<link rel="canonical" href="${whole(page.language)}" />
${LANGUAGES.map((l) => `<link rel="alternate" hreflang="${l}" href="${whole(l)}" />`).join("\n")}
<link rel="alternate" hreflang="x-default" href="${whole("en")}" />
<meta property="og:type" content="website" />
<meta property="og:site_name" content="${APP.name}" />
<meta property="og:title" content="${escape(page.title)}" />
<meta property="og:description" content="${escape(page.description)}" />
<meta property="og:url" content="${whole(page.language)}" />
<meta property="og:locale" content="${page.language === "de" ? "de_DE" : "en_GB"}" />
<meta property="og:image" content="${SITE}social-preview.png" />
<meta property="og:image:alt" content="${APP.name}" />
<meta name="twitter:card" content="summary_large_image" />
<link rel="icon" href="${root}logo.svg" type="image/svg+xml" />
<link rel="stylesheet" href="${root}frame.css" />
<link rel="stylesheet" href="${root}${page.style}" />${page.script ? `\n<script src="${root}${page.script}" defer></script>` : ""}
</head>
<body class="ba-site">
<a class="ba-site-skip" href="#content">${t.skip}</a>
<header class="ba-site-header"><nav class="ba-site-wrap head${page.sections ? " head--sections" : ""}" aria-label="${t.navigation}">
<a class="ba-site-brand" href="${home}"><img src="${root}logo.svg" alt="" width="34" height="34" />${APP.name}${page.current === "manual" ? `<span class="ba-site-brand__part">${t.manual}</span>` : ""}</a>
<ul class="head__links">
<li class="head__home"><a href="${home}"${current("website")}>${t.website}</a>${sections}</li>
<li><a href="${home}manual/"${current("manual")}>${t.manual}</a></li>
<li><a href="${REPOSITORY}">${t.source}</a></li>
</ul>
<div class="ba-site-language" role="group" aria-label="${t.language}">${LANGUAGES.map(one).join("")}</div>
</nav></header>
${page.main}
<footer class="ba-site-footer"><div class="ba-site-wrap">
<div><p class="ba-site-brand"><img src="${root}logo.svg" alt="" width="34" height="34" />${APP.name}</p><p class="footer__note">${t.family}</p></div>
<div><h2>${t.app}</h2><ul>
<li><a href="${home}manual/">${t.manual}</a></li>
<li><a href="${home}manual/setup/">${t.setup}</a></li>
<li><a href="${home}manual/problems/">${t.problems}</a></li>
</ul></div>
<div><h2>${t.project}</h2><ul>
<li><a href="${REPOSITORY}">${t.source}</a></li>
<li><a href="${REPOSITORY}/blob/main/LICENSE">${t.licence}</a></li>
<li><a href="https://github.com/sponsors/motom001">${t.support}</a></li>
</ul></div>
<div><h2>${t.legal}</h2><ul>
<li><a href="${t.notice[1]}">${t.notice[0]}</a></li>
<li><a href="${t.privacy[1]}">${t.privacy[0]}</a></li>
</ul></div>
</div></footer>
</body>
</html>
`;
}
