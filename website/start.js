/* The toys of the start page. Without this script the page says the same, it only holds still more. */
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const hero = document.querySelector(".hero");

/* Stop and play everything that moves by itself. */
const still = document.querySelector(".still");
still.hidden = calm.matches;
calm.addEventListener("change", () => (still.hidden = calm.matches));
still.addEventListener("click", () => {
  const stopped = document.documentElement.toggleAttribute("data-still");
  still.querySelector(".still__word").textContent = stopped ? still.dataset.go : still.dataset.stop;
});

/* The sun: a click makes it night. */
const sun = document.querySelector(".sun");
function sky(night) {
  hero.toggleAttribute("data-night", night);
  const label = night ? sun.dataset.day : sun.dataset.night;
  sun.setAttribute("aria-label", label);
  sun.title = label;
}
sky(matchMedia("(prefers-color-scheme: dark)").matches);
sun.addEventListener("click", () => sky(!hero.hasAttribute("data-night")));

/* Windows turn round and show what the page says. */
const turn = (pane, open) => pane.setAttribute("aria-pressed", String(open));
for (const pane of document.querySelectorAll(".window"))
  pane.addEventListener("click", () => turn(pane, pane.getAttribute("aria-pressed") !== "true"));

/* The house as a toy: what DomusPagina does with a new, a broken and an old version. */
const { bins, ...words } = JSON.parse(hero.dataset.said);
const COLOURS = ["#2f6bff", "#12a05c", "#ffb01f", "#5b4a66"];
const live = document.querySelector("[data-live]");
const plate = document.querySelector(".plate b");
const house = document.querySelector(".house");
const zip = house.querySelector(".zip");
const said = document.querySelector(".play__said");
const play = document.querySelector(".play");
play.hidden = false;

/* As in DomusPagina: numbers only rise, and a version that was left is not used again. */
let last = 3;
let now = 3;
const kept = [1, 2, 3];
let busy = false;

function show() {
  plate.textContent = now;
  live.querySelector(".window__back").textContent = bins[(now + 1) % bins.length];
  live.style.setProperty("--bin", COLOURS[(now + 1) % COLOURS.length]);
  turn(live, true);
  plate.parentElement.animate?.(
    [
      { transform: "scale(1)" },
      { transform: "scale(1.35) rotate(-5deg)" },
      { transform: "scale(1)" },
    ],
    { duration: calm.matches ? 0 : 450, easing: "ease-out" },
  );
}

async function fly(broken) {
  if (calm.matches) return;
  const at = live.getBoundingClientRect();
  const all = house.getBoundingClientRect();
  const x = at.left - all.left + at.width / 2 - 30;
  const y = at.top - all.top + at.height / 2 - 36;
  const from = { opacity: 1, transform: `translate(${x - 190}px, ${y + 330}px) rotate(-200deg)` };
  const hit = {
    opacity: 1,
    transform: `translate(${x}px, ${y}px) rotate(0deg) scale(${broken ? 1 : 0.7})`,
  };
  await zip.animate([from, hit], { duration: 650, easing: "cubic-bezier(0.2, 0.7, 0.4, 1)" })
    .finished;
  if (!broken) return;
  live.animate(
    [0, -9, 8, -5, 3, 0].map((by) => ({ transform: `translateX(${by}px)` })),
    { duration: 380 },
  );
  await zip.animate(
    [
      hit,
      { opacity: 1, transform: `translate(${x - 90}px, ${y - 70}px) rotate(-90deg)`, offset: 0.35 },
      { opacity: 0, transform: `translate(${x - 170}px, ${y + 430}px) rotate(-330deg)` },
    ],
    { duration: 850, easing: "ease-in" },
  ).finished;
}

function confetti() {
  if (calm.matches) return;
  const at = live.getBoundingClientRect();
  const all = house.getBoundingClientRect();
  for (let i = 0; i < 26; i += 1) {
    const bit = document.createElement("i");
    bit.className = "bit";
    bit.style.cssText = `left:${at.left - all.left + at.width / 2}px;top:${at.top - all.top + at.height / 2}px;background:${["#ff4fa0", "#ffd02e", "#14c7ad", "#3a36ea", "#ff6b2c"][i % 5]}`;
    house.append(bit);
    const way = (i / 26) * Math.PI * 2;
    const far = 90 + Math.random() * 130;
    bit
      .animate(
        [
          { transform: "translate(0, 0)", opacity: 1 },
          {
            transform: `translate(${Math.cos(way) * far}px, ${Math.sin(way) * far + 50}px) rotate(${400 + i * 30}deg)`,
            opacity: 0,
          },
        ],
        { duration: 1000 + Math.random() * 500, easing: "cubic-bezier(0.1, 0.7, 0.4, 1)" },
      )
      .finished.then(() => bit.remove());
  }
}

const actions = {
  async good() {
    await fly(false);
    last += 1;
    now = last;
    kept.push(now);
    // DomusPagina keeps the last ten.
    if (kept.length > 10) kept.shift();
    show();
    confetti();
    return "good";
  },
  async broken() {
    await fly(true);
    return "broken";
  },
  async back() {
    const before = kept[kept.indexOf(now) - 1];
    if (!before) return "end";
    now = before;
    show();
    return "back";
  },
};

play.addEventListener("click", async ({ target }) => {
  const action = actions[target.dataset.do];
  if (!action || busy) return;
  busy = true;
  try {
    said.textContent = words[await action()].replace("#", now);
  } finally {
    busy = false;
  }
});
