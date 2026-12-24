import { icon } from "./kit.js";
// Source bank, onset, duration, relative level. All banks contain recorded effects.
const clips = {
  click: ["cues", 0.2, 0.25, 0.78],
  tap: ["cues", 1.47, 0.25, 0.5],
  hit: ["cues", 4.48, 0.25, 0.32],
  crit: ["cues", 7.47, 0.42, 0.85],
  skill1: ["cues", 2.97, 0.73, 0.88],
  skill2: ["cues", 5.96, 0.77, 0.85],
  ulti: ["cues", 8.43, 2.45, 0.72],
  go: ["cues", 7.92, 0.48, 0.84],
  count: ["cues", 0.21, 0.24, 0.95],
  garuda1: ["special", 0.34, 0.91, 0.94],
  garuda2: ["special", 2.14, 1.79, 0.87],
  garuda3: ["special", 3.89, 1.98, 0.64],
  petir1: ["surge", 0, 0.65, 0.73],
  petir2: ["surge", 0, 1.5, 0.93],
  petir3: ["thunder", 0, 3.4, 0.9],
  pari1: ["special", 6.03, 0.72, 0.87],
  pari2: ["special", 6.01, 1.88, 0.96],
  pari3: ["special", 10.15, 4.05, 0.95],
};
const volumes = {
  music: Number(localStorage.getItem("kite.music") ?? 42),
  effects: Number(localStorage.getItem("kite.effects") ?? 82),
};
let ctx,
  theme,
  musicBus,
  effectsBus,
  scene = "login";
const buffers = {},
  last = {};
function refresh() {
  const button = document.querySelector(".music");
  if (button)
    button.innerHTML = icon(
      ctx?.state === "running" && volumes.music ? "volume-2" : "volume-x",
    );
  if (!ctx) return;
  const now = ctx.currentTime;
  const level = scene === "duel" || document.hidden ? 0 : volumes.music / 100;
  musicBus.gain.setTargetAtTime(level, now, scene === "duel" ? 0.055 : 0.22);
  effectsBus.gain.setTargetAtTime(
    document.hidden ? 0 : volumes.effects / 100,
    now,
    0.025,
  );
}
async function decode(bank) {
  const response = await fetch("/audio/" + bank + ".mp3");
  if (!response.ok) throw Error();
  const buffer = await ctx.decodeAudioData(await response.arrayBuffer());
  if (bank !== "langit") {
    buffers[bank] = buffer;
    return;
  }
  theme = ctx.createBufferSource();
  theme.buffer = buffer;
  theme.loop = true;
  theme.connect(musicBus);
  theme.start();
}
async function unlock() {
  if (!window.AudioContext) return;
  try {
    if (!ctx) {
      ctx = new AudioContext();
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -9;
      limiter.ratio.value = 8;
      limiter.connect(ctx.destination);
      effectsBus = ctx.createGain();
      effectsBus.connect(limiter);
      musicBus = ctx.createGain();
      musicBus.gain.value = 0;
      musicBus.connect(limiter);
      ctx.onstatechange = refresh;
      for (const bank of ["cues", "langit", "special", "surge", "thunder"])
        decode(bank).catch(() => {});
    }
    if (ctx.state !== "running") await ctx.resume();
    refresh();
  } catch {
    /* Retry when a user gesture permits playback. */
  }
}
addEventListener("pointerdown", unlock, { passive: true });
addEventListener("keydown", unlock);
addEventListener("click", unlock);
document.addEventListener("visibilitychange", refresh);
export function sfx(name, kite) {
  const stage = { skill1: 1, skill2: 2, ulti: 3 }[name];
  const key =
    kite && stage && buffers[clips[kite + stage]?.[0]] ? kite + stage : name;
  if (!ctx || !clips[key] || !volumes.effects || document.hidden) return;
  const [bank, start, length, level] = clips[key],
    now = ctx.currentTime;
  if (!buffers[bank] || now - (last[key] ?? -1) < 0.075) return;
  last[key] = now;
  const src = ctx.createBufferSource(),
    gain = ctx.createGain();
  src.buffer = buffers[bank];
  gain.gain.setValueAtTime(level, now);
  gain.gain.setValueAtTime(level, now + length * 0.8);
  gain.gain.linearRampToValueAtTime(0, now + length);
  src.connect(gain).connect(effectsBus);
  src.start(now, start, length);
}
function setVolume(key, n) {
  volumes[key] = n;
  localStorage.setItem("kite." + key, String(n));
  refresh();
}
document.addEventListener("input", (e) => {
  const key = e.target.dataset.volume;
  if (key === "music" || key === "effects")
    setVolume(key, e.target.valueAsNumber);
});
document.addEventListener("click", (e) => {
  if (!e.target.closest(".music")) return;
  if (
    !theme ||
    ctx?.state !== "running" ||
    e.target.closest(".music").dataset.play === "true"
  ) {
    if (!volumes.music) setVolume("music", 42);
    unlock();
  } else setVolume("music", volumes.music ? 0 : 42);
});
document.addEventListener(
  "pointerdown",
  (e) => {
    const button = e.target.closest(".music");
    if (button)
      button.dataset.play = String(
        !theme || ctx?.state !== "running" || !volumes.music,
      );
  },
  { capture: true },
);
export const sound = {
  scene(next) {
    scene = next;
    refresh();
  },
  controls: () =>
    [
      ["music", "Musik menu"],
      ["effects", "Efek suara"],
    ]
      .map(
        ([key, text]) =>
          `<label class="volume">${text}<input type="range" min="0" max="100" data-volume="${key}" value="${volumes[key]}"></label>`,
      )
      .join(""),
  loginButton: () =>
    `<button class="music" aria-label="Musik menu">${icon("volume-x")}</button>`,
};
