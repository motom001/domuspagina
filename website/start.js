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
const COLOURS = ["#6688b4", "#6f9f78", "#e5ab57", "#857a8c"];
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
    bit.style.cssText = `left:${at.left - all.left + at.width / 2}px;top:${at.top - all.top + at.height / 2}px;background:${["#d98a98", "#f0d48c", "#86b8ad", "#5f78a6", "#d9825b"][i % 5]}`;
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

/* The column turns by itself; the mouse, a finger or the button turns it further. */
const drum = document.querySelector(".column__drum");
const further = document.querySelector(".column__button");
let turned = 0;
let from = null;
/* Where the mouse was a moment ago, while it is over the column. */
let before = null;
const turnColumn = (degrees) => {
  turned += degrees;
  drum.style.setProperty("--turned", `${turned}deg`);
};
further.hidden = calm.matches;
calm.addEventListener("change", () => (further.hidden = calm.matches));
further.addEventListener("click", () => turnColumn(-45));
drum.addEventListener("pointerleave", () => (before = null));
drum.addEventListener("pointerdown", (event) => {
  from = event.clientX;
  drum.setPointerCapture(event.pointerId);
});
drum.addEventListener("pointermove", (event) => {
  // A mouse turns it just by passing, a finger has to hold it.
  if (event.pointerType !== "mouse" && from === null) return;
  if (
    event.pointerType === "mouse" &&
    document.documentElement.hasAttribute("data-still") &&
    from === null
  )
    return;
  if (from !== null) {
    turnColumn((event.clientX - from) * 0.35);
    from = event.clientX;
  } else if (before !== null) turnColumn((event.clientX - before) * 0.12);
  before = event.clientX;
});
for (const end of ["pointerup", "pointercancel"]) drum.addEventListener(end, () => (from = null));

/*
 * What follows the mouse: a paper plane, the eyes of the sun and the cats, the letters of the name, and the house and
 * the folded page lean towards it. Only with a real mouse, and never while the animations are stopped.
 */
const mouse = matchMedia("(hover: hover) and (pointer: fine)");
const pilot = document.querySelector(".pilot");
const clouds = document.querySelector(".hero__sky");
const eyes = [...document.querySelectorAll("[data-eyes]")];
const letters = [...document.querySelectorAll(".word__latin span")];
const leaning = [house, document.querySelector(".fold__paper")];
const plane = { x: 0, y: 0, angle: 0, seen: false };
const goal = { x: 0, y: 0 };
let frame = 0;

const within = (value, most) => Math.max(-most, Math.min(most, value));
/** Only what is on the screen is measured and moved. */
const middle = (element) => {
  const at = element.getBoundingClientRect();
  if (at.bottom < 0 || at.top > innerHeight || at.right < 0 || at.left > innerWidth) return null;
  return { x: at.left + at.width / 2, y: at.top + at.height / 2 };
};

function follow() {
  frame = 0;
  if (calm.matches || document.documentElement.hasAttribute("data-still")) return;
  // Measured first, moved afterwards: otherwise the browser works out the page again for every part.
  const moves = [];
  for (const eye of eyes) {
    // The box around the eye, which does not move itself.
    const at = middle(eye.closest("svg"));
    if (!at) continue;
    const way = Math.atan2(goal.y - at.y, goal.x - at.x);
    const far = Math.min(1, Math.hypot(goal.x - at.x, goal.y - at.y) / 160) * eye.dataset.eyes;
    moves.push(() =>
      eye.setAttribute("transform", `translate(${Math.cos(way) * far} ${Math.sin(way) * far})`),
    );
  }
  for (const thing of leaning) {
    const at = middle(thing);
    if (!at) continue;
    moves.push(() => {
      thing.style.setProperty("--side", `${within((goal.x - at.x) / 110, 6)}deg`);
      thing.style.setProperty("--up", `${within((at.y - goal.y) / 130, 4)}deg`);
    });
  }
  for (const letter of letters) {
    const at = middle(letter.parentElement);
    if (!at) continue;
    const x =
      letter.parentElement.getBoundingClientRect().left +
      letter.offsetLeft +
      letter.offsetWidth / 2;
    const near = Math.max(0, 1 - Math.hypot(goal.x - x, goal.y - at.y) / 190);
    moves.push(() => (letter.style.translate = `0 ${-near * 26}px`));
  }
  for (const move of moves) move();
  clouds.style.setProperty("--drift-x", `${(innerWidth / 2 - goal.x) / 45}px`);
  clouds.style.setProperty("--drift-y", `${(innerHeight / 2 - goal.y) / 45}px`);

  // The plane stays a little behind, so it never covers what is pointed at.
  const dx = goal.x - plane.x;
  const dy = goal.y - plane.y;
  const gap = Math.hypot(dx, dy);
  if (gap > 62) {
    const step = (gap - 60) * 0.09;
    plane.x += (dx / gap) * step;
    plane.y += (dy / gap) * step;
    // The drawing points up to the right; turning takes the short way round.
    const turnTo = (Math.atan2(dy, dx) * 180) / Math.PI + 33;
    plane.angle +=
      within(
        Math.atan2(
          Math.sin(((turnTo - plane.angle) * Math.PI) / 180),
          Math.cos(((turnTo - plane.angle) * Math.PI) / 180),
        ) * 57.3,
        180,
      ) * 0.12;
    pilot.style.transform = `translate(${plane.x}px, ${plane.y}px) rotate(${plane.angle}deg)`;
    frame = requestAnimationFrame(follow);
  }
}

addEventListener(
  "pointermove",
  (event) => {
    if (!mouse.matches || event.pointerType !== "mouse" || calm.matches) return;
    goal.x = event.clientX;
    goal.y = event.clientY;
    if (!plane.seen) {
      plane.seen = true;
      plane.x = goal.x - 160;
      plane.y = goal.y + 120;
    }
    // Header and footer stay quiet.
    pilot.classList.toggle("pilot--here", Boolean(event.target.closest?.(".loud")));
    frame ||= requestAnimationFrame(follow);
  },
  { passive: true },
);
document.documentElement.addEventListener("pointerleave", () =>
  pilot.classList.remove("pilot--here"),
);
