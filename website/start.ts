/** The start page: loud, colourful and moving. The words are in texts.ts, the movement in start.css and start.js. */
import { escape, frame, REPOSITORY, type Language } from "./frame.ts";
import { texts } from "./texts.ts";

/** Pictures from the manual that the start page shows. */
export const PICTURES = Object.values(texts).flatMap((t) => t.look.pictures.map(([file]) => file));

const INK =
  'fill="none" stroke="var(--ink)" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"';

/** One small drawing for each made-up page; the parts that move carry a class. */
const ART: Readonly<Record<string, string>> = {
  bin: `<path d="M26 38h48l-5 50H31z" fill="var(--bin, #6688b4)"/><path d="M42 50v26M58 50v26" ${INK}/><g class="a-lid"><rect x="20" y="26" width="60" height="11" rx="5.5" fill="var(--ink)"/><rect x="41" y="17" width="18" height="12" rx="5" fill="var(--ink)"/></g>`,
  plant: `<g class="a-sway"><path d="M50 66V34" ${INK}/><path d="M50 50C26 52 20 34 22 24c18-1 28 8 28 26z" fill="#6f9f78"/><path d="M50 42c0-20 12-29 29-28 1 16-9 28-29 28z" fill="#4f8272"/></g><path d="M30 62h40l-6 28H36z" fill="#d9825b"/><rect x="26" y="58" width="48" height="10" rx="4" fill="#b8654a"/>`,
  pot: `<g class="a-steam" ${INK}><path d="M36 34c-5-6 5-10 0-17"/><path d="M50 34c-5-6 5-10 0-17"/><path d="M64 34c-5-6 5-10 0-17"/></g><path d="M22 50h56v22q0 14-14 14H36q-14 0-14-14z" fill="#bf6069"/><rect x="16" y="43" width="68" height="10" rx="5" fill="var(--ink)"/><path d="M12 60h10M78 60h10" ${INK}/>`,
  dice: `<g class="a-roll"><rect x="24" y="24" width="52" height="52" rx="12" fill="#ffffff"/><g fill="var(--ink)"><circle cx="38" cy="38" r="5"/><circle cx="62" cy="38" r="5"/><circle cx="50" cy="50" r="5"/><circle cx="38" cy="62" r="5"/><circle cx="62" cy="62" r="5"/></g></g>`,
  cake: `<path class="a-flicker" d="M50 12c8 9 8 17 0 18-8-1-8-9 0-18z" fill="#d9825b"/><path d="M50 32v14" ${INK}/><path d="M20 60q0-14 14-14h32q14 0 14 14v28H20z" fill="#d98a98"/><path d="M20 62c8 10 12 10 20 0 6 10 14 10 20 0 8 10 12 10 20 0v-6q-2-10-14-10H34q-12 0-14 10z" fill="#ffffff"/>`,
  cat: `<path class="a-tail" d="M68 84c22 2 22-20 12-26" ${INK}/><path d="M28 88c-4-30 6-36 20-36s26 8 24 36z" fill="var(--ink)"/><path d="M26 22l12 8h20l12-8v24q0 16-22 16T26 46z" fill="var(--ink)"/><g class="a-blink" fill="#f0d48c"><ellipse cx="39" cy="42" rx="5" ry="6"/><ellipse cx="57" cy="42" rx="5" ry="6"/><g data-eyes="2.4" fill="var(--ink)"><ellipse cx="39" cy="42" rx="1.8" ry="3"/><ellipse cx="57" cy="42" rx="1.8" ry="3"/></g></g><path d="M45 51h6l-3 4z" fill="#e8bcbc"/>`,
  wifi: `<g class="a-waves" ${INK} style="stroke-width:8"><path d="M18 42q32-30 64 0"/><path d="M30 56q20-19 40 0"/></g><circle cx="50" cy="74" r="8" fill="var(--ink)"/>`,
  case: `<g class="a-sway"><path d="M38 36V24h24v12" ${INK}/><rect x="16" y="34" width="68" height="50" rx="10" fill="#d9825b"/><path d="M32 34v50M68 34v50" stroke="var(--ink)" stroke-width="5"/><circle cx="50" cy="58" r="9" fill="#f0d48c"/></g>`,
};
const art = (name: string) =>
  `<svg class="art" viewBox="0 0 100 100" aria-hidden="true" focusable="false">${ART[name]}</svg>`;

/** A row of gables between two sections, in the colour of the one below. */
const roofs = (colour: string) => `<div class="roofs" style="--next: var(--${colour})"></div>`;

const ZIP = `<svg class="zip" viewBox="0 0 60 72" aria-hidden="true" focusable="false"><path d="M4 8q0-6 6-6h28l18 18v44q0 6-6 6H10q-6 0-6-6z" fill="#fff"/><path d="M38 2v18h18z" fill="#e5ab57"/><path d="M20 4v34" stroke="#35294a" stroke-width="6" stroke-dasharray="5 4"/><text x="30" y="60" text-anchor="middle" font-size="17" font-weight="800" fill="#35294a">ZIP</text></svg>`;

/** A page folded into a plane: it crosses the sky, and a second one follows the mouse. */
const PLANE = `<svg viewBox="0 0 90 60"><path d="M2 26 88 2 52 58 38 38z" fill="#fff"/><path d="M88 2 38 38l2 18 12-10z" fill="#e5ab57"/></svg>`;

const commands = (edit: string) => `mkdir -p domuspagina/data domuspagina/backup
cd domuspagina
curl -O ${REPOSITORY.replace("github.com", "raw.githubusercontent.com")}/main/docker-compose.yml
# ${edit}
docker compose up -d`;

export function startPage(language: Language): string {
  const t = texts[language];
  const { hero, name, pages, how, who, look, start } = t;
  const manual = (slug: string) => `manual/${slug}${slug ? "/" : ""}`;

  const window = ([picture, title, , answer]: (typeof t.sheets)[number], index: number) =>
    `<button type="button" class="window window--${index}" aria-pressed="false"${index ? "" : " data-live"}><span class="window__turn"><span class="window__front">${art(picture)}<span>${escape(title)}</span></span><span class="window__back">${escape(answer)}</span></span></button>`;

  const sheet = ([picture, title, question]: (typeof t.sheets)[number], index: number) =>
    `<li class="sheet sheet--${index % 4}" style="--nr: ${index}">${art(picture)}<strong>${escape(title)}</strong><span>${escape(question)}</span></li>`;
  const sheets = t.sheets.map(sheet).join("\n");
  // The lower ring shows the same posters again, half a turn further.
  const below = [...t.sheets.slice(4), ...t.sheets.slice(0, 4)].map(sheet).join("\n");

  const said = escape(JSON.stringify({ ...hero.said, bins: hero.bins }));

  return frame({
    language,
    path: "",
    title: t.title,
    description: t.description,
    current: "website",
    style: "start.css",
    script: "start.js",
    sections: t.sections,
    main: `<main id="content" class="loud">
<button type="button" class="still" data-stop="${t.still[0]}" data-go="${t.still[1]}" hidden><span class="still__sign" aria-hidden="true"></span><span class="still__word">${t.still[0]}</span></button>

${PLANE.replace("<svg", '<svg class="pilot" aria-hidden="true" focusable="false"')}
<section class="hero" data-said="${said}">
<div class="hero__sky" aria-hidden="true"><i class="cloud cloud--1"></i><i class="cloud cloud--2"></i><i class="cloud cloud--3"></i>${PLANE.replace("<svg", '<svg class="plane"')}</div>
<button type="button" class="sun" data-night="${hero.sky[0]}" data-day="${hero.sky[1]}" aria-label="${hero.sky[0]}" title="${hero.sky[0]}"><svg viewBox="0 0 200 200" aria-hidden="true" focusable="false"><g class="sun__rays">${Array.from({ length: 12 }, (_, i) => `<path d="M92 34 100 4l8 30z" transform="rotate(${i * 30} 100 100)"/>`).join("")}</g><circle class="sun__face" cx="100" cy="100" r="58"/><g data-eyes="7"><g class="sun__eyes"><ellipse cx="82" cy="94" rx="6" ry="8"/><ellipse cx="118" cy="94" rx="6" ry="8"/></g></g><path class="sun__smile" d="M78 114q22 22 44 0"/></svg></button>
<div class="ba-site-wrap hero__grid">
<div class="hero__words">
<h1><span>${hero.heading[0]}</span> <span class="hero__pop">${hero.heading[1]}</span></h1>
<p class="big">${hero.lead}</p>
<p class="buttons"><a class="fat fat--main" href="#start">${hero.start}</a><a class="fat" href="${manual("")}">${hero.manual}</a></p>
</div>
<div class="toy">
<div class="house">
<svg class="house__roof" viewBox="0 0 600 220" aria-hidden="true" focusable="false"><defs><pattern id="tiles" width="50" height="44" patternUnits="userSpaceOnUse"><path d="M0 0h50v44H0z" fill="#4f6690"/><path d="M0 0h50v22a25 22 0 0 1-50 0z" fill="#5f78a6"/><path d="M0 22a25 22 0 0 0 50 0" fill="none" stroke="#3b4a73" stroke-width="4"/></pattern></defs><g class="smoke"><rect x="452" y="20" width="26" height="32" rx="3"/><rect x="452" y="20" width="26" height="32" rx="3"/><rect x="452" y="20" width="26" height="32" rx="3"/></g><path d="M436 60h58v110h-58z" fill="#d9825b"/><path d="M428 52h74v20h-74z" fill="#b8654a"/><path d="M300 14 586 214H14z" fill="url(#tiles)" stroke="#3b4a73" stroke-width="14" stroke-linejoin="round"/><circle cx="300" cy="140" r="36" fill="#f0d48c" stroke="#3b4a73" stroke-width="10"/><path d="M300 106v68M266 140h68" stroke="#3b4a73" stroke-width="7"/></svg>
<svg class="awning" viewBox="0 0 540 62" aria-hidden="true" focusable="false">${Array.from({ length: 9 }, (_, i) => `<path d="M${i * 60} 0h60v34a30 26 0 0 1-60 0z" fill="${i % 2 ? "#e5ab57" : "#fdf7ea"}"/>`).join("")}<path d="M0 0h540v7H0z" fill="#3b4a73" opacity="0.25"/></svg>
<div class="house__walls">
${t.sheets.slice(0, 6).map(window).join("\n")}
<p class="plate"><span>${hero.version}</span> <b>3</b></p>
</div>
<span class="house__ear" aria-hidden="true"></span>
${ZIP}
</div>
<div class="play" hidden>
<p class="play__try">${hero.try}</p>
<div class="play__buttons"><button type="button" data-do="good">${hero.good}</button><button type="button" data-do="broken">${hero.broken}</button><button type="button" data-do="back">${hero.back}</button></div>
<p class="play__said" role="status">${hero.hint}</p>
</div>
</div>
</div>
</section>
${roofs("sun")}
<section class="name" id="name"><div class="ba-site-wrap">
<h2>${name.heading}</h2>
<div class="name__grid">
${name.words
  .map(
    ([word, meaning, more], index) =>
      `<div class="word word--${index}"><p class="word__latin" lang="la">${[...word].map((letter, at) => `<span style="--at: ${at}">${letter}</span>`).join("")}</p><p class="word__means">${meaning}</p><p>${more}</p></div>`,
  )
  .join("\n")}
<figure class="fold"><div class="fold__paper" aria-hidden="true"><div class="fold__sheet"><i></i><i></i><i></i></div><span class="fold__ear"></span></div><figcaption>${name.foldText}</figcaption></figure>
</div>
<p class="name__together">${name.together}</p>
<p>${name.say}</p>
</div></section>
${roofs("mint")}
<section class="pages" id="pages"><div class="ba-site-wrap pages__grid">
<div>
<h2>${pages.heading}</h2>
<p class="big">${pages.lead}</p>
<p class="pages__end">${pages.end}</p>
</div>
<div class="column">
<svg class="column__roof" viewBox="0 0 600 130" aria-hidden="true" focusable="false"><path d="M300 0v24" stroke="#3f6b66" stroke-width="10" stroke-linecap="round"/><circle cx="300" cy="12" r="11" fill="#e5ab57"/><path d="M90 88Q120 22 300 22t210 66z" fill="#5d8d86"/><path d="M180 88Q200 34 300 22M420 88Q400 34 300 22M300 22v66" fill="none" stroke="#3f6b66" stroke-width="5"/><rect x="40" y="84" width="520" height="22" rx="8" fill="#3f6b66"/><path d="M60 106h480v24H60z" fill="#5d8d86"/></svg>
<div class="column__drum"><div class="column__spin"><div class="column__turn">
<ul class="ring">
${sheets}
</ul>
<ul class="ring ring--below" aria-hidden="true">
${below}
</ul>
</div></div></div>
<div class="column__foot" aria-hidden="true"></div>
<button type="button" class="fat column__button" hidden>${pages.turn}</button>
</div>
</div>
</section>
${roofs("night")}
<section class="how" id="how"><div class="ba-site-wrap">
<h2>${how.heading}</h2>
<ol class="steps">
<li><div class="steps__art"><pre tabindex="0"><code><b>${language === "de" ? "muell" : "bins"}/</b>
├ site.json
└ public/
  └ index.html</code></pre></div><h3>${how.steps[0]![0]}</h3><p>${how.steps[0]![1]}</p></li>
<li><div class="steps__art">${ZIP}</div><h3>${how.steps[1]![0]}</h3><p>${how.steps[1]![1]}</p></li>
<li><div class="steps__art"><span class="tile">${art("bin")}${how.file}</span></div><h3>${how.steps[2]![0]}</h3><p>${how.steps[2]![1]}</p></li>
</ol>
<dl class="promises">
${how.promises.map(([title, text]) => `<div><dt>${title}</dt><dd>${text}</dd></div>`).join("\n")}
</dl>
<p><a class="fat fat--main" href="${manual("first-site")}">${how.more}</a></p>
</div></section>
${roofs("orange")}
<section class="who" id="who"><div class="ba-site-wrap">
<h2>${who.heading}</h2>
<div class="street">
${who.people
  .map(
    ([person, what, quote, text], index) =>
      `<article class="home home--${index}"><div class="home__roof" aria-hidden="true"></div><div class="home__walls"><h3>${person} <small>${what}</small></h3><blockquote>${language === "de" ? "„" : "“"}${quote}${language === "de" ? "“" : "”"}</blockquote><p>${text}</p></div></article>`,
  )
  .join("\n")}
</div>
</div></section>
${roofs("lilac")}
<section class="look" id="look"><div class="ba-site-wrap">
<h2>${look.heading}</h2>
<p class="big">${look.lead}</p>
<div class="look__pictures">
${look.pictures.map(([file, alt, caption]) => `<figure><a href="../images/${file}"><img src="../images/${file}" alt="${escape(alt)}" loading="lazy" /></a><figcaption>${caption}</figcaption></figure>`).join("\n")}
</div>
</div></section>
${roofs("pink")}
<section class="start" id="start"><div class="ba-site-wrap">
<h2>${start.heading}</h2>
<p class="big">${start.lead}</p>
<pre class="commands" tabindex="0" role="region" aria-label="${start.label}"><code>${commands(start.edit)}</code></pre>
<p>${start.note}</p>
<p class="buttons"><a class="fat fat--main" href="${manual("setup")}">${start.setup}</a><a class="fat" href="${manual("first-site")}">${start.first}</a></p>
<p class="start__state">${start.state}</p>
</div></section>
</main>`,
  });
}
