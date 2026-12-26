// Face animation is registered to the head in the original 1536×1024 player
// atlas. Only brows, lids, tears and mouth move, never the character silhouette.
// Cache the small expression layers once and reuse them for the HUD and arena.
const layers = new Map();
const eyes = [
  [
    [363, 291, 35, 36, -0.4],
    [449, 263, 19, 31, -0.45],
  ],
  [
    [1182, 306, 34, 31, 0.24],
    [1087, 297, 18, 26, 0.39],
  ],
];
const mouth = [
  [432, 359, -0.245],
  [1126, 376, 0.133],
];
export function expression(phase, index, loser) {
  if (loser === 0 || loser === 1) return index === loser ? "sad" : "happy";
  return ["load", "waiting", "intro", "count"].includes(phase)
    ? "smile"
    : "serious";
}
function build(id, mood) {
  const layer = document.createElement("canvas");
  const x = id ? 1034 : 302,
    y = 196;
  layer.width = 210;
  layer.height = 240;
  const c = layer.getContext("2d");
  c.translate(-x, -y);
  c.lineJoin = "round";
  c.lineCap = "round";
  const ink = "#210e12";
  const grad = (lo, hi, ...colors) => {
    const g = c.createLinearGradient(0, lo, 0, hi);
    colors.forEach((color, i) =>
      g.addColorStop(i / (colors.length - 1), color),
    );
    return g;
  };
  const path = (d, fill, stroke, w = 4) => {
    const p = new Path2D(d);
    if (fill) {
      c.fillStyle = fill;
      c.fill(p);
    }
    if (fill === cheek) {
      c.save();
      c.globalAlpha = 0.34;
      c.strokeStyle = fill;
      c.lineWidth = 5;
      c.stroke(p);
      c.restore();
    }
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = w;
      c.stroke(p);
    }
  };
  const oval = (cx, cy, rx, ry, fill) => {
    c.beginPath();
    c.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    c.fillStyle = fill;
    c.fill();
  };
  const sad = mood === "sad",
    happy = mood === "happy",
    serious = mood === "serious";
  // Skin mattes follow individual facial planes, preserving hair, cheek paint and nose.
  const cheek = grad(232, 420, "#ffcf99", "#ffdaaa", "#ffd19d", "#ffb77f");
  if (!id) {
    path(
      "M386 336 Q388 326 411 324 L471 309 Q490 359 458 396 Q424 418 394 383Z",
      cheek,
    );
  } else {
    path(
      "M1061 343 Q1134 325 1166 340 Q1203 369 1181 407 Q1170 427 1124 411 Q1082 402 1061 398Z",
      cheek,
    );
    // The original red headband sprite has a fixed bead of sweat.
    path("M1205 379L1221 347Q1238 378 1225 389Q1210 392 1205 379Z", cheek);
  }
  if (!(id && serious)) {
    if (!id) {
      path(
        "M303 269Q301 212 353 226L384 242L396 278Q417 333 356 331Q319 327 305 270Z",
        cheek,
      );
      path(
        "M415 246Q414 200 429 204L444 209L457 231Q476 262 474 290Q444 300 427 277Z",
        cheek,
      );
    } else {
      path(
        "M1140 273L1179 255L1204 256L1229 265L1233 292Q1226 335 1181 335Q1143 331 1140 273Z",
        cheek,
      );
      path(
        "M1062 311L1070 284L1083 249L1096 247L1111 267L1121 273L1110 310L1093 324L1064 322Z",
        cheek,
      );
    }
    for (let i = 0; i < 2; i++) {
      const [cx, cy, rx, ry, a] = eyes[id][i];
      c.save();
      c.translate(cx, cy);
      c.rotate(a);
      c.scale(rx / 34, ry / 34);
      if (happy) {
        path("M-31 11 Q-6 -30 30 6", null, ink, 12);
        path("M-29 16Q-11 24 10 17", null, "#ef8e69", 4);
      } else {
        c.save();
        const sclera = new Path2D(
          "M-33 -2C-31 -44 23 -43 32 -6Q40 35 5 34Q-32 32 -33 -2Z",
        );
        c.fillStyle = grad(-33, 28, "#b7add2", "#fff", "#fff");
        c.fill(sclera);
        c.clip(sclera);
        const px = (id ? -1 : 1) * (sad ? 7 : 12),
          py = sad ? 5 : -4;
        oval(px, py, 20, 30, "#180f19");
        oval(
          px,
          py + 3,
          16,
          25,
          grad(-11, 29, "#261016", "#902606", "#ffab43"),
        );
        oval(px, py - 6, 14, 19, "#0f0a12");
        oval(px - 4, py - 11, 7.5, 9, "white");
        oval(px + 7, py + 11, 3, 3, "#ffe4aa");
        c.restore();
        path("M-33 6C-38 -39 20 -51 32 -6", null, ink, 6);
        if (sad) {
          path(
            "M-32 17Q-10 29 29 19Q18 34 -10 34Q-29 34 -32 17",
            "#5cdbff",
            "#f1ffff",
            2,
          );
          path("M-26 22Q-14 32 -3 28", null, "#fff", 3);
        }
      }
      c.restore();
      c.save();
      c.translate(cx, cy - ry - (id ? 1 : 6));
      c.scale((i ? -1 : 1) * (id ? -1 : 1) * (i ? 0.51 : 1), 1);
      c.rotate(serious ? (i ? 0.09 : 0.26) : sad ? -0.47 : -0.15);
      path(
        serious
          ? "M-34 -13 Q-18 -23 32 1 L31 10Q-13 -4 -34 -13Z"
          : "M-33 1Q-12 -24 26 -8L31 0Q-1 -10 -33 7Z",
        grad(-17, 7, "#78361c", "#291313"),
        ink,
        3,
      );
      c.restore();
      if (sad) {
        const side = id ? -1 : 1;
        c.save();
        c.translate(cx + (i ? 8 : -20) * side, cy + ry * 0.84);
        c.scale((i ? 0.72 : 1) * side, i ? 0.72 : 1);
        path(
          "M0 -3C-3 9 -14 21 -14 37C-13 56 14 52 12 36Q4 15 5 0",
          grad(0, 41, "#fff", "#5ddfff", "#1384f1"),
          "#f7ffff",
          3,
        );
        oval(-6, 34, 3.7, 7, "white");
        c.restore();
      }
    }
  }
  c.save();
  c.translate(...mouth[id].slice(0, 2));
  c.rotate(mouth[id][2]);
  c.scale(id ? 1.2 : 1, 1);
  if (happy) {
    const d =
      "M-42 -24 Q-4 -17 40 -29 Q49 -7 29 22 Q3 53 -29 23 Q-45 7 -42 -24Z";
    path(d, grad(-14, 29, "#4a0712", "#ce0c20"));
    c.save();
    c.clip(new Path2D(d));
    oval(3, 34, 34, 23, grad(12, 37, "#f44258", "#ffb099"));
    path("M-43 -31H46L33 -13Q5 -2 -37 -9Z", "#fff", ink, 2);
    c.restore();
    path(d, null, ink, 5);
  } else if (sad) {
    path(
      "M-39 21 Q-5 -19 37 15 Q18 8 6 18Q-5 12 -16 16Q-30 13 -39 21Z",
      "#8e3026",
      ink,
      4,
    );
    path("M-15 25Q2 20 12 25", null, "#e4885d", 4);
  } else if (serious) {
    path(
      "M-40 11 Q-33 -13 9 -12 Q31 -13 39 -5 Q42 5 31 15 Q3 4 -40 16Z",
      grad(-13, 8, "#b7b4c8", "#fff", "#fff"),
      ink,
      5,
    );
    path("M-38 5Q-12 -1 11 1M38 0L27 1", null, ink, 2.8);
    path("M-26 21Q-4 15 12 19", null, "#e4885d", 4);
  } else {
    path("M-41 -8Q-9 3 39 -12Q15 43 -23 16Q-33 10 -41 -8Z", "#a51d20", ink, 4);
    path("M-35 -4Q-5 5 34 -8Q9 19 -24 6Z", "#fff");
  }
  c.restore();
  return { layer, x, y };
}
export function face(c, id, mood) {
  const key = id + mood;
  if (!layers.has(key)) layers.set(key, build(id, mood));
  const { layer, x, y } = layers.get(key);
  c.drawImage(layer, x, y);
}
export function portrait(c, img, id, mood, slot, x, y, w, h) {
  c.save();
  c.translate(x + w / 2, y + h / 2);
  const size = id ? 360 : 390,
    flip = slot === id ? 1 : -1;
  c.scale((flip * w) / size, h / (size * 0.92));
  c.translate(id ? -1177 : -342, id ? -299 : -266);
  c.drawImage(img, id * 768, 0, 768, 520, id * 768, 0, 768, 520);
  face(c, id, mood);
  c.restore();
}
