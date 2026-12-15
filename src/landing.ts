import "@fontsource-variable/geist/index.css";
import "@fontsource-variable/sora/index.css";
import "./landing.css";
import { gsap } from "gsap";
import Lenis from "lenis";
const examples = [
  [
    "Maya",
    "Let’s open early access on Thursday, starting with the design team.",
    "Decision",
    "Early access starts Thursday.",
  ],
  [
    "Theo",
    "I’ll send the invite list to Maya by Wednesday afternoon.",
    "Action item",
    "Theo · Send the list by Wednesday.",
  ],
  [
    "Maya",
    "Before we invite everyone else, can we check the first round of feedback?",
    "Open question",
    "What did the first group think?",
  ],
];
const el = (id: string) => document.getElementById(id)!;
const slider = el("time") as HTMLInputElement;
const play = el("play") as HTMLButtonElement;
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
let position = 0,
  playing = false,
  scene = -1;
const bars = Array.from({ length: 120 }, (_, i) => {
  const b = document.createElement("i");
  b.style.height =
    10 +
    80 *
      Math.abs(Math.cos(i * 1.35) * Math.sin(i * 0.119) * Math.cos(0.033 * i)) +
    "%";
  el("bars").appendChild(b);
  return b;
});
function draw(t: number) {
  position = t;
  slider.value = String(t);
  el("stamp").textContent = "00:" + String(Math.floor(t)).padStart(2, "0");
  bars.forEach((bar, i) =>
    bar.classList.toggle("lit", i <= (t / 18) * bars.length),
  );
  const next = Math.min(2, Math.floor(t / 6));
  if (next === scene) return;
  scene = next;
  document
    .querySelectorAll<HTMLButtonElement>(".cue")
    .forEach((button, i) => {
      button.setAttribute("aria-pressed", String(i === scene));
    });
    ["speaker", "said", "type", "note"].forEach(
      (id, i) => (el(id).textContent = examples[scene][i]),
    );
  if (!reduced.matches)
    gsap.fromTo(
      ".sample-text",
      { opacity: 0.55, y: 3 },
      { opacity: 1, y: 0, duration: 0.32, ease: "power3.out", overwrite: true },
    );
}
function toggle(run: boolean) {
  if (run && position >= 18) draw(0);
  playing = run;
  play.setAttribute("aria-label", run ? "Pause example" : "Play example");
  play.classList.toggle("playing", run);
}
play.onclick = () => toggle(!playing);
slider.oninput = () => {
  toggle(false);
  draw(Number(slider.value));
};
el("demo").onclick = () => {
  el("example").scrollIntoView({
    block: "center",
    behavior: reduced.matches ? "instant" : "smooth",
  });
  toggle(true);
};
document.querySelectorAll<HTMLButtonElement>(".cue").forEach(
  (button) =>
    (button.onclick = () => {
      toggle(false);
      draw(Number(button.dataset.time));
      if (matchMedia("(max-width:800px)").matches) return;
      slider.focus({ preventScroll: true });
      el("example").scrollIntoView({
        block: "center",
        behavior: reduced.matches ? "instant" : "smooth",
      });
    }),
);
draw(0);
const hero = el("glass");
let visible = true;
const watch = new IntersectionObserver(
  ([entry]) => (visible = entry.isIntersecting),
);
watch.observe(hero);
const lenis = reduced.matches
  ? null
  : new Lenis({ autoRaf: false, smoothWheel: false, anchors: true });
const tick = (time: number, delta: number) => {
  lenis?.raf(time * 1000);
  if (!reduced.matches && visible)
    hero.style.scale = String(1.005 + Math.sin(time * 0.85) * 0.005);
  if (!reduced.matches && visible)
    hero.style.opacity = String(
      0.91 + 0.09 * Math.cos((position * Math.PI) / 3),
    );
  if (playing && !document.hidden) {
    draw(Math.min(18, position + delta / 1000));
    if (position === 18) toggle(false);
  }
};
gsap.ticker.add(tick);
window.addEventListener("pagehide", () => {
  toggle(false);
});
window.addEventListener("pageshow", () => {
  if (!reduced.matches)
    gsap.from(".intro", {
      y: 7,
      duration: 0.6,
      ease: "power3.out",
      stagger: 0.05,
    });
});
