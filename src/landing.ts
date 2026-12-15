import "@fontsource-variable/geist/index.css";
import "@fontsource-variable/sora/index.css";
import "./landing.css";
import { gsap } from "gsap";
import peaks from "./peaks";
import { sculpture } from "./sculpture";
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
const audio = el("dialogue") as HTMLAudioElement;
let scene = -1,
  previous = -1;
const bars = peaks.map((height) => {
  const b = document.createElement("i");
  b.style.height = height + "%";
  el("bars").appendChild(b);
  return b;
});
function draw(t: number) {
  if (previous === Math.floor(t * 10)) return;
  previous = Math.floor(t * 10);
  slider.value = String(t);
  el("stamp").textContent = "00:" + String(Math.floor(t)).padStart(2, "0");
  bars.forEach((bar, i) =>
    bar.classList.toggle("lit", i <= (t / 18) * bars.length),
  );
  const next = Math.min(2, Math.floor(t / 6));
  if (next === scene) return;
  scene = next;
  document.querySelectorAll<HTMLButtonElement>(".cue").forEach((button, i) => {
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
function sync() {
  draw(audio.currentTime);
}
function state() {
  const run = !audio.paused;
  play.setAttribute("aria-label", run ? "Pause example" : "Play example");
  play.classList.toggle("playing", run);
  gsap.ticker.remove(sync);
  if (run) gsap.ticker.add(sync);
  sync();
}
audio.onplay = audio.onpause = audio.onended = state;
audio.onseeked = sync;
async function start() {
  if (audio.ended || audio.currentTime >= 18) audio.currentTime = 0;
  try {
    await audio.play();
    el("speaker").textContent = examples[scene][0];
  } catch (error) {
    if ((error as Error).name !== "AbortError")
      el("speaker").textContent = "Audio unavailable · Press play to retry";
  }
}
play.onclick = () => (audio.paused ? void start() : audio.pause());
slider.oninput = () => {
  audio.currentTime = Number(slider.value);
  sync();
};
el("demo").onclick = () => {
  el("example").scrollIntoView({
    block: "center",
    behavior: reduced.matches ? "instant" : "smooth",
  });
  void start();
};
document.querySelectorAll<HTMLButtonElement>(".cue").forEach(
  (button) =>
    (button.onclick = () => {
      audio.currentTime = Number(button.dataset.time);
      sync();
      void start();
      if (!matchMedia("(max-width:800px)").matches)
        slider.focus({ preventScroll: true });
      el("example").scrollIntoView({
        block: "center",
        behavior: reduced.matches ? "instant" : "smooth",
      });
    }),
);
draw(0);
sculpture(el("glass") as HTMLCanvasElement, reduced);
window.addEventListener("pagehide", () => audio.pause());
window.addEventListener("pageshow", () => {
  if (!reduced.matches)
    gsap.from(".intro", {
      y: 7,
      duration: 0.6,
      ease: "power3.out",
      stagger: 0.05,
    });
});
