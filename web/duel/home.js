// Main menu shares the duel sprites, hand pose and fixed-step ribbon simulation.
import { DuelRenderer } from "./renderer.js";
import { preloadDuel, skin } from "./arena.js";
import { trail } from "./cosmetics.js";
import { KitePhysics } from "./physics.js";

const { player, silk, kite, glint } = DuelRenderer.layers;
const { sin, cos, PI } = Math;
const leaf = new Path2D(
  "M-30 3Q-17 -21 12 -7Q24 -2 31 -1Q12 -2 0 6Q-14 13 -30 3",
);
const vein = new Path2D("M-30 3Q-16 -9 21 -2Q-12 -6 -30 3");
const gust = new Path2D(
  "M-55 35Q-46 -22 82 -39Q-27 -15 -55 35M-25 44Q-21 10 42 -10Q-10 14 -25 44",
);

function clouds(img) {
  // Pan an overscanned upper layer. Feather its lower edge above the trees.
  const layer = document.createElement("canvas");
  layer.width = 1056;
  layer.height = 670;
  const c = layer.getContext("2d");
  c.drawImage(img, 0, -184, 1056, 1901);
  c.globalCompositeOperation = "destination-in";
  const fade = c.createLinearGradient(0, 480, 0, 670);
  fade.addColorStop(0, "black");
  fade.addColorStop(1, "transparent");
  c.fillStyle = fade;
  c.fillRect(0, 0, 1056, 670);
  return layer;
}
function wind(c, t) {
  for (let i = 0; i < 7; i++) {
    const speed = 72 + i * 12;
    const x = ((i * 437 + speed * t) % 1116) - 95;
    const y =
      560 + ((i * 257) % 490) + 29 * sin(t * 2.7 + i * 51) + 40 * sin(t + i);
    c.save();
    c.translate(x, y);
    c.rotate(-0.23 + 0.53 * sin(2.5 * t + i));
    c.scale(0.65 + i * 0.08, 0.97 * cos(t * 4.1 + i));
    const g = c.createLinearGradient(0, -10, 0, 9);
    g.addColorStop(0, "#ecff46");
    g.addColorStop(0.45, "#aadc07");
    g.addColorStop(0.6, "#63a607");
    g.addColorStop(1, "#247708");
    c.fillStyle = g;
    c.fill(leaf);
    c.fillStyle = "#ecf842";
    c.fill(vein);
    c.restore();
  }
}
function hero(c, art, avatar, t, tug, draw) {
  c.save();
  c.translate(avatar ? 185 : 167, 1377);
  c.scale(avatar ? -1.36 : 1.36, 1.42);
  c.translate(avatar ? -773 : -175, -1375);
  const m = c.getTransform();
  const h = player(
    c,
    art.players,
    { index: avatar, dir: avatar ? -1 : 1 },
    { tug },
    t,
    draw,
  );
  c.restore();
  return c.getTransform().inverse().multiply(m).transformPoint(h);
}
export function mountHome(canvas, profile = {}) {
  let stopped = false,
    raf;
  // Leave the arena CSS backdrop visible while atlas files decode.
  canvas.style.visibility = "hidden";
  canvas.width = 916;
  canvas.height = 1717;
  const c = canvas.getContext("2d", { alpha: false });
  c.lineJoin = "round";
  c.lineCap = "round";
  const avatar = profile.avatar === 1 ? 1 : 0,
    type = profile.kite || "garuda";
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const clock = new KitePhysics.Clock(),
    size = type === "pari" ? 1.09 : 1.16;
  const rig = new KitePhysics.Rig(0, { ...profile, kite: type });
  const ribbons =
    type === "garuda"
      ? [
          new KitePhysics.Ribbon(575, 543, 289, -1),
          new KitePhysics.Ribbon(575, 543, 226, 1),
        ]
      : [new KitePhysics.Ribbon(575, 543, 265)];
  let t = 0,
    last = 0,
    tug = 0,
    bx,
    by;
  function step() {
    t += KitePhysics.dt;
    tug =
      0.1 +
      0.75 * Math.pow(0.5 + 0.5 * cos(2.17 * t + 0.43 * sin(t * 1.62)), 5);
    rig.x = 551 + 29 * sin(1.5 * t) + 10 * cos(3.6 * t) - 27 * tug;
    rig.y = 426 + 19 * cos(1.74 * t) + 21 * tug;
    rig.a = -0.12 + 0.12 * sin(2.35 * t) + 0.07 * cos(3.47 * t);
    const [x, y] = rig.knot();
    bx = rig.x + (x - rig.x) * size;
    by = rig.y + (y - rig.y) * size;
    for (const r of ribbons) {
      const air = 1850 + 950 * sin(3.5 * t) + 540 * sin(5.5 * t) + 490 * r.side;
      r.tick(
        bx,
        by,
        air,
        2450 + r.side * 200 + 600 * sin(2.8 * t + 1.35 * r.side),
      );
    }
  }
  preloadDuel().then(
    (art) => {
      if (stopped) return;
      const texture = skin(art, profile),
        sky = clouds(art.arena);
      for (let i = 0; i < 145; i++) step();
      const color =
        { es: "#8affff", emas: "#ffdf36" }[profile.trail] || "#ffffff";
      function frame(now) {
        if (stopped) return;
        const dt = last ? (now - last) * 0.001 : 0;
        last = now;
        const u = clock.advance(dt, step);
        c.drawImage(art.arena, -70, -184, 1056, 1901);
        c.drawImage(sky, -70 + 48 * sin(0.27 * t), 0);
        wind(c, t);
        c.fillStyle = "#45701088";
        c.beginPath();
        c.ellipse(144, 1358, 184, 26, -0.08, 0, PI * 2);
        c.fill();
        const hand = hero(c, art, avatar, t, tug, false);
        c.beginPath();
        c.moveTo(hand.x, hand.y);
        c.bezierCurveTo(
          hand.x + 65 * (1 - tug),
          hand.y - 184,
          bx - 97 * (1 - tug),
          by + 179,
          bx,
          by,
        );
        c.lineWidth = 7;
        c.strokeStyle = "#472c21";
        c.stroke();
        c.lineWidth = 4;
        c.strokeStyle = "#fffde7";
        c.stroke();
        hero(c, art, avatar, t, tug, true);
        for (const r of ribbons) silk(c, r, type, u, t);
        c.save();
        trail(c, rig, rig, t);
        c.translate(rig.x, rig.y);
        c.scale(size, size);
        kite(c, texture, rig, { x: 0, y: 0, a: rig.a });
        c.restore();
        for (const i of [-1, 1]) {
          c.save();
          c.translate(rig.x + i * (146 + tug * 21), rig.y + i * 107);
          c.scale(-i, -i);
          const g = c.createLinearGradient(-57, 0, 75, 0);
          g.addColorStop(0, color + "00");
          g.addColorStop(0.34, color);
          g.addColorStop(1, color + "00");
          c.globalAlpha = 0.7 + 0.28 * sin(t * 5.35 + i);
          c.fillStyle = g;
          c.fill(gust);
          c.restore();
        }
        glint(
          c,
          rig.x - 116,
          rig.y - 39,
          25 * Math.pow(Math.max(0, sin(2.9 * t)), 6),
          "#fff7c8",
        );
        if (!reduced) raf = requestAnimationFrame(frame);
      }
      frame(performance.now());
      canvas.style.visibility = "visible";
    },
    () => {
      if (!stopped) canvas.style.visibility = "hidden";
    },
  );
  return () => {
    stopped = true;
    cancelAnimationFrame(raf);
  };
}
