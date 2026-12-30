/** The start page: every site as a tile. No script, so it opens at once on every phone. */
import { APP } from "../shared/app.ts";
import type { SiteInfo } from "../shared/sites.ts";

const esc = (text: string) =>
  text.replace(/[&<>"]/gu, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export function homePage(
  sites: readonly SiteInfo[],
  t: (key: string) => string,
  language: string,
  manages: boolean,
): Response {
  const open = (s: SiteInfo) => s.state === "files" || s.state === "running";
  const tiles = sites
    .map((s) =>
      open(s)
        ? `<li><a href="/s/${s.id}/"><b>${esc(s.name)}</b><span>${esc(s.description)}</span></a></li>`
        : `<li class="off"><b>${esc(s.name)}</b><span>${esc(t(`sites.state.${s.state}`))}</span></li>`,
    )
    .join("");
  const html = `<!doctype html><html lang="${language}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${APP.name}</title><link rel="icon" href="/_basis/logo.svg"><style>
:root{color-scheme:light dark}body{margin:0;font:16px/1.5 system-ui,sans-serif;background:light-dark(#fff,#191919);color:light-dark(#191919,#efefef)}
main{max-width:900px;margin:auto;padding:24px 16px}header{display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px 20px;align-items:center}h1{font-size:24px;margin:0}
header a{color:inherit}nav{display:flex;gap:18px}ul{list-style:none;margin:24px 0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:12px}
li>a,li.off{display:block;padding:16px;border:1px solid light-dark(#ddd,#3a3a3a);border-radius:10px;color:inherit;text-decoration:none;min-height:56px}
li>a:hover{border-color:currentColor}li b{display:block;font-size:18px}li span{color:light-dark(#666,#a3a3a3)}
</style></head><body><main><header><h1>${APP.name}</h1><nav>${manages ? `<a href="/workbench/sites">${esc(t("home.manage"))}</a>` : ""}<a href="/account">${esc(t("home.account"))}</a></nav></header>${
    tiles ? `<ul>${tiles}</ul>` : `<p>${esc(t("home.empty"))}</p>`
  }</main></body></html>`;
  return new Response(html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "content-security-policy":
        "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
      "referrer-policy": "same-origin",
    },
  });
}
