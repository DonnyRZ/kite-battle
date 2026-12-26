// Motifs are clipped to the sail. Knots, silhouette and animated silk stay on the original rig.
const fabrics = {
  garuda: {
    path: "M82 381 Q233 217 394 108 L710 317 Q557 447 447 554 Q288 441 82 381Z",
    center: [404, 325],
    width: 684,
    height: 505,
    angle: -0.11,
  },
  petir: {
    path: "M831 316 Q953 194 1162 122 Q1353 244 1461 401 Q1241 433 1057 557 Q978 411 831 316Z",
    center: [1121, 321],
    width: 696,
    height: 511,
    angle: 0.14,
  },
  pari: {
    path: "M58 182 Q185 403 550 341 Q662 323 768 370 Q910 314 1002 346 Q1330 404 1478 183 Q1448 494 1086 591 Q860 672 768 849 Q668 674 446 596 Q92 486 58 182Z",
    center: [768, 498],
    width: 1480,
    height: 782,
    angle: 0,
  },
};
const panels = { senja: 0, embun: 1, rasi: 2 };
const cache = new WeakMap();
export function skin(art, profile) {
  const motif = panels[profile.skin],
    f = fabrics[profile.kite];
  if (!Number.isInteger(motif) || !f || !art.prints) return art;
  const key = profile.kite + ":" + profile.skin;
  if (!cache.has(art)) cache.set(art, new Map());
  const textures = cache.get(art);
  if (textures.has(key)) return textures.get(key);
  const slot = profile.kite === "pari" ? "pari" : "kites",
    img = art[slot];
  const sheet = document.createElement("canvas");
  sheet.width = img.width;
  sheet.height = img.height;
  const c = sheet.getContext("2d");
  c.drawImage(img, 0, 0);
  const frame = new Path2D(f.path);
  c.save();
  c.clip(frame);
  c.translate(...f.center);
  c.rotate(f.angle);
  const sw = art.prints.width / 3,
    sh = art.prints.height;
  if (profile.kite === "pari") {
    // Keep the artwork's face on the narrow belly and extend the edges to the wings.
    const sx = motif * sw + 2,
      w = sw - 4;
    for (const [start, portion, x, width] of [
      [0, 0.25, -740, 470],
      [0.25, 0.5, -270, 540],
      [0.75, 0.25, 270, 470],
    ]) {
      c.drawImage(
        art.prints,
        sx + start * w,
        2,
        portion * w,
        sh - 4,
        x,
        -250,
        width,
        576,
      );
    }
  } else
    c.drawImage(
      art.prints,
      motif * sw + 2,
      2,
      sw - 4,
      sh - 4,
      -f.width / 2,
      -f.height / 2,
      f.width,
      f.height,
    );
  const shine = c.createLinearGradient(0, -f.height * 0.5, 0, f.height * 0.5);
  shine.addColorStop(0, "#fff5");
  shine.addColorStop(0.36, "#fff0");
  shine.addColorStop(0.65, "#0000");
  shine.addColorStop(1, "#16063399");
  c.fillStyle = shine;
  c.fillRect(-f.width / 2, -f.height / 2, f.width, f.height);
  c.restore();
  c.lineJoin = "round";
  for (const [w, color] of [
    [16, "#201029"],
    [9, "#f5a42a"],
    [4, "#ffefa1"],
  ]) {
    c.lineWidth = w;
    c.strokeStyle = color;
    c.stroke(frame);
  }
  const result = { ...art, [slot]: sheet };
  textures.set(key, result);
  // At most one duel pair remains cached on memory-constrained devices.
  if (textures.size > 2) textures.delete(textures.keys().next().value);
  return result;
}
const spark = new Path2D(
  "M0 -1Q.14 -.13 .83 0Q.13 .12 0 1Q-.12 .12 -.83 0Q-.13 -.13 0 -1",
);
const facet = new Path2D("M0 -1L.6 0L0 .3Z");
const crystal = new Path2D("M0 -1L.6 0L0 1L-.6 0Z");
const wake = new Path2D("M.1 -0.18Q-1 -.88 -4 -.5Q-1 -.41 .1 .33Z");
export function trail(c, r, o, t) {
  const id = r.profile.trail;
  if (!["emas", "es", "kunang"].includes(id)) return;
  const fire = id === "emas",
    ice = id === "es";
  const tint = fire ? "#ff8022" : ice ? "#52efff" : "#cdff32";
  c.save();
  c.translate(o.x, o.y);
  c.rotate(o.a);
  c.scale(r.dir, 1);
  for (let i = 0; i < 15; i++) {
    const u = (i * 0.618 + t * (0.54 + (i % 4) * 0.093)) % 1,
      phase = i * 2.4 + u * 4;
    const x = -60 - u * 240 + 26 * Math.sin(phase),
      y = 33 + u * 139 + Math.cos(phase * 1.4) * 54;
    const size = (7 + (i % 5) * 2) * Math.sin(Math.PI * u) ** 0.6;
    c.save();
    c.translate(x, y);
    c.scale(size, size);
    c.globalAlpha = 0.84;
    const glow = c.createRadialGradient(0, 0, 0, 0, 0, 2.2);
    glow.addColorStop(0, tint);
    glow.addColorStop(1, tint + "00");
    c.fillStyle = glow;
    c.fillRect(-2.2, -2.2, 4.4, 4.4);
    if (fire) {
      c.rotate(-0.51);
      c.fillStyle = "#ff9512";
      c.fill(wake);
      c.scale(0.88, 0.88);
      c.fillStyle = "#fff697";
      c.fill(spark);
    } else if (ice) {
      c.rotate(t * 2 + i);
      c.fillStyle = "#17dfff";
      c.strokeStyle = "#f3ffff";
      c.lineWidth = 0.14;
      c.fill(crystal);
      c.stroke(crystal);
      c.fillStyle = "#d7ffff";
      c.fill(facet);
    } else {
      c.rotate(phase);
      c.fillStyle = "#eaffe1b8";
      c.beginPath();
      c.ellipse(0.31, -0.44, 0.25, 0.48, 0.6, 0, Math.PI * 2);
      c.ellipse(-0.31, -0.44, 0.25, 0.48, -0.6, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "#fbff82";
      c.beginPath();
      c.arc(0, 0.05, 0.41, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();
  }
  c.restore();
}
