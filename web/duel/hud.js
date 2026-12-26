import { portrait } from "./faces.js";
const { min, max, abs, PI, sin, cos } = Math,
  clip = (x) => min(1, max(0, x)),
  need = [0, 12, 24, 36];
const names = {
  garuda: ["Sambar", "Kepak Silang", "Garuda Membelah Langit"],
  petir: ["Kilat Kait", "Silang Halilintar", "Mahkota Guntur"],
  pari: ["Belah Buih", "Ombak Kembar", "Pusaran Selat"],
};
export function makeHud(c, scene, players, mode) {
  const art = scene.art,
    pressed = [];
  let meter = 300,
    en = 0,
    mark = null,
    until = 0;
  function box(x, y, w, h, r, col, edge, line = 3) {
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fillStyle = col;
    c.fill();
    if (edge) {
      c.lineWidth = line;
      c.strokeStyle = edge;
      c.stroke();
    }
  }
  function paint(y, h, ...colors) {
    const g = c.createLinearGradient(0, y, 0, y + h);
    colors.forEach((k, j) => g.addColorStop(j / (colors.length - 1), k));
    return g;
  }
  function text(str, x, y, z, color = "#fff", o = 6, maxWidth = 880) {
    c.font = "italic 1000 " + z + 'px "Arial Black",system-ui';
    c.lineJoin = "round";
    c.textAlign = "center";
    c.strokeStyle = "#061b3f";
    c.lineWidth = o;
    if (o) c.strokeText(str, x, y, maxWidth);
    c.fillStyle = color;
    c.fillText(str, x, y, maxWidth);
  }
  const sprites = {
    eagle: [0, 0, 1254, 792],
    wing: [0, 798, 631, 456],
    slice: [647, 784, 607, 235],
    feather: [816, 1020, 336, 224],
  };
  const smooth = (x) => clip(x) * clip(x) * (3 - 2 * clip(x));
  function stamp(name, x, y, w, angle = 0, alpha = 1, ys = 1, flip = 1) {
    if (alpha < 0.002 || w < 0.1) return;
    const [sx, sy, sw, sh] = sprites[name],
      h = (w * sh) / sw;
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.scale(flip, ys);
    c.globalAlpha *= clip(alpha);
    c.drawImage(art.fx, sx, sy, sw, sh, -w * 0.5, -h * 0.5, w, h);
    c.restore();
  }
  function sparkle(x, y, size, col = "#fff", angle = 0) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.scale(size, size);
    c.fillStyle = col;
    c.fill(
      new Path2D(
        "M0 -1 Q.032 -.06 .65 0 Q.032 .044 0 1 Q-.044 .04 -.65 0 Q-.044 -.05 0 -1",
      ),
    );
    c.restore();
  }
  function goldFeather(x, y, angle, scale) {
    c.save();
    c.shadowColor = "#a54000";
    c.shadowBlur = 4;
    stamp("feather", x, y, 72 * scale, angle - 0.38);
    c.restore();
  }
  function wings(x, y, z, angle) {
    for (let i of [-1, 1])
      stamp("wing", x + i * 47, y - 5, 96, angle * i, 1, 0.74, i);
  }
  function hud(t) {
    const sheet = art["control-source"];
    function artpart(x, y, w, h, r) {
      c.save();
      c.beginPath();
      c.roundRect(x, y, w, h, r);
      c.clip();
      c.drawImage(sheet, x, y, w, h, x, y, w, h);
      c.restore();
    }
    for (let i = 0; i < 2; i++) {
      const id = players[i].avatar === 1 ? 1 : 0;
      const x = i ? 783 : 16;
      const mood = scene.rigs[i].mood;
      const border = mood === "happy" ? "#ffde35" : i ? "#ffb2bd" : "#aaffff";
      const tile = i
        ? paint(148, 127, "#ffbcc4", "#ff4157", "#c61c3f")
        : paint(148, 127, "#91ffee", "#00c2ff", "#035ed1");
      box(x, 145, 141, 130, 39, "#081631", border, 5);
      box(x + 6, 151, 129, 118, 34, tile);
      c.save();
      c.beginPath();
      c.roundRect(x + 6, 151, 129, 118, 34);
      c.clip();
      portrait(c, art.players, id, mood, i, x + 6, 151, 129, 118);
      c.restore();
    }
    text("Kamu", 88, 302, 32);
    text(mode === "bot" ? "BOT" : "Rival", 858, 302, 32);
    text("BATTLE HP", 466, 189, 34, "#ffe34a", 8);
    box(152, 206, 637, 75, 37, "#0b1940", "#fff", 6);
    const f = 163 + (615 * meter) / 600;
    c.save();
    c.beginPath();
    c.roundRect(163, 216, 615, 55, 28);
    c.clip();
    c.fillStyle = paint(
      216,
      55,
      "#fff9d8",
      "#ff7375",
      "#ed1e37",
      "#b00032",
      "#ff3a43",
    );
    c.fillRect(163, 216, 615, 55);
    c.fillStyle = paint(
      216,
      55,
      "#e6fffc",
      "#36fcff",
      "#00bff6",
      "#0764e4",
      "#03b4ff",
    );
    c.fillRect(163, 216, f - 163, 55);
    c.fillStyle = "#ffffff8a";
    c.fillRect(175, 218, 575, 4);
    c.restore();
    let perc = Math.round(meter / 6);
    if (perc >= 16) text(perc + "%", (163 + f) * 0.5, 258, 40);
    if (perc <= 84) text(100 - perc + "%", (778 + f) * 0.5, 258, 40);
    box(
      f - 6,
      194,
      12,
      94,
      6,
      paint(194, 90, "#fff660", "#f8ac00", "#ffdb30"),
      "#11162c",
      5,
    );
    c.save();
    c.translate(f, 210);
    c.fillStyle = "#ff3a37";
    c.strokeStyle = "#151d3a";
    c.lineWidth = 4;
    const p = new Path2D("M0 30V-15L39 0L0 11");
    c.fill(p);
    c.stroke(p);
    c.restore();
    if (mark !== null) goldFeather(163 + (615 * mark) / 600, 282, 0.36, 0.95);
    const charge = en;
    const width = (696 * charge) / 36;
    box(125, 328, 794, 82, 41, "#031a53", "#eaffff", 5);
    box(
      175,
      340,
      736,
      58,
      29,
      paint(340, 58, "#59719c", "#0e2150", "#081539"),
      "#3f50a2",
      3,
    );
    if (width > 0) {
      c.save();
      c.beginPath();
      c.roundRect(204, 345, max(width, 14), 48, 24);
      c.clip();
      c.fillStyle = paint(345, 48, "#fff9bc", "#ffef13", "#ffc000", "#ff9f08");
      c.fillRect(202, 344, 699, 52);
      c.fillStyle = "#fff4c470";
      for (let x = 209; x < 934; x += 48) {
        c.beginPath();
        c.moveTo(x, 342);
        c.lineTo(x + 20, 342);
        c.lineTo(x - 15, 395);
        c.lineTo(x - 35, 395);
        c.fill();
      }
      c.fillStyle = "#fffcecaa";
      c.fillRect(207, 348, 689, 5);
      c.restore();
    }
    for (let j = 1; j <= 2; j++)
      box(196 + 232 * j, 341, 12, 56, 5, "#fff49e", "#111435", 5);
    artpart(16, 322, 199, 91, 43);
    text(Math.floor(en) + " / 36", 549, 381, 31);
    for (let j = 1; j <= 3; j++)
      if (charge >= j * 12)
        sparkle(177 + 232 * j, 348, 26 + 12 * sin(t * 4 + j), "#fff");
  }
  function controls(x, y, w, h, r, k) {
    c.save();
    c.translate(x + w / 2, y + h / 2);
    const wait = pressed[k] - scene.t,
      scale = wait > 0 ? 1 - 0.078 * sin((PI * wait) / (k ? 0.125 : 0.1)) : 1;
    c.scale(scale, scale);
    c.translate(-x - w / 2, -y - h / 2);
    const active = !k || en >= need[k];
    if (k && active) {
      c.save();
      c.shadowBlur = scene.t < until ? 27 : 12;
      c.shadowColor = scene.t < until ? "#fff303" : "#fffbd6";
      box(
        x - 1,
        y - 1,
        w + 2,
        h + 2,
        r + 1,
        "#fff7a1",
        scene.t < until ? "#ffe428" : "white",
        scene.t < until ? 11 : 5,
      );
      c.restore();
    }
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.clip();
    c.drawImage(art["control-source"], x, y, w, h, x, y, w, h);
    if (k) {
      if (players[0].kite === "petir") {
        const [a, b] = [
          [20, 735],
          [735, 1434],
          [1434, 2149],
        ][k - 1];
        c.drawImage(
          art.buttons,
          a,
          0,
          b - a,
          art.buttons.height,
          x - 4,
          y - 3,
          w + 8,
          h + 6,
        );
      } else {
        c.save();
        c.beginPath();
        c.roundRect(x + 13, y + 10, w - 26, 104, [45, 45, 9, 9]);
        c.clip();
        const themes = [
          null,
          ["#9ef9ff", "#14c7ff", "#0d58d9"],
          ["#fff148", "#ff9600", "#ff4e00"],
          ["#ff92ff", "#bb21fb", "#5522cb"],
        ];
        c.fillStyle = paint(y + 9, 104, ...themes[k]);
        c.fillRect(x, y, w, 125);
        c.translate(x + w / 2, y + 70);
        for (let j = 0; j < 16; j++) {
          c.rotate(PI / 8);
          c.fillStyle = "#ffffff30";
          c.fill(new Path2D("M0 0L-8 -89L6 -79Z"));
        }
        c.fillStyle = "#ffffff9d";
        c.fill(new Path2D("M-58 -32Q-50 -55 -11 -51Q-39 -46 -58 -32"));
        c.shadowBlur = 4;
        c.shadowColor = "#480909";
        c.shadowOffsetY = 2;
        if (players[0].kite === "pari") {
          const [a, b, d, e] = [
            [12, 100, 609, 460],
            [632, 71, 620, 470],
            [0, 650, 621, 579],
          ][k - 1];
          const f = art.water.width / 1254;
          c.drawImage(
            art.water,
            a * f,
            b * f,
            d * f,
            e * f,
            -77,
            -62,
            154,
            108,
          );
        } else if (k === 1) {
          stamp("slice", 0, -2, 134, -0.21);
          stamp("feather", -21, -13, 64, -0.08);
        } else if (k === 2) {
          stamp("wing", 0, -4, 126, 0.06);
        } else if (k === 3) {
          stamp("eagle", 0, 2, 148);
        }
        c.restore();
        if (k === 3) {
          c.fillStyle = "#8c22ee";
          c.fill(new Path2D("M606 1317L625 1317 619 1336 606 1336Z"));
        }
      }
      if (!active) {
        c.fillStyle = "#071737b8";
        c.fillRect(x, y, w, h);
        box(x + 55, y + 24, 67, 62, 26, "#132445", "#fff", 6);
        box(
          x + 36,
          y + 54,
          105,
          57,
          17,
          paint(y + 54, 57, "#fff582", "#ffc116", "#de8615"),
          "#21112e",
          5,
        );
        text(need[k] + "", x + w / 2, y + 98, 42, "#2e1f34", 0);
      }
    }
    c.restore();
  }

  const pops = [];
  const casts = [null, null];
  let tip = "",
    tipEnd = 0;
  function note(s) {
    tip = s;
    tipEnd = scene.t + 1.05;
  }
  function status(view, side) {
    const p = players[side],
      i = side === 0 ? view.side : 1 - view.side,
      s = view.snap;
    if (!s) return "";
    if (p.kite === "petir") {
      const n = s.sparks[i],
        prev = s.previous[i];
      return n
        ? n + " sambaran"
        : prev
          ? side
            ? "Tanda " + prev
            : "Tanda " + prev + " • Ganti skill"
          : "";
    }
    if (p.kite === "pari") {
      const pending = s.waves.filter((w) => w.side === i);
      return pending.length
        ? (pending[0].fast ? "Arus Balik • " : "") + pending.length + " ombak"
        : "";
    }
    if (s.until[i] > s.tick) return "Bulu Emas!";
    if (s.marks[i] != null) return side ? "Bulu Emas" : "Kejar bulu emas";
    return "";
  }
  function draw(view) {
    const { snap, side } = view,
      t = scene.t;
    if (snap) {
      meter = side ? 600 - snap.meter : snap.meter;
      en = snap.energy[side];
      mark = view.ended ? null : snap.marks[side];
      until = t + (snap.until[side] - snap.tick) * 0.05;
    }
    const artbox = (x, y, w, h, shape) => {
      c.save();
      c.clip(shape);
      c.drawImage(art["control-source"], x, y, w, h, x, y, w, h);
      c.restore();
    };
    artbox(
      0,
      0,
      300,
      140,
      new Path2D(
        "M4 87L19 65L31 57L37 22L72 0L106 13H200L247 1L282 46L265 65L290 81V119L263 135H230L200 141L124 139L119 132L58 140L33 133L8 127Z",
      ),
    );
    const menu = new Path2D();
    menu.roundRect(814, 8, 114, 107, 32);
    artbox(814, 8, 114, 107, menu);
    box(
      321,
      24,
      453,
      74,
      37,
      paint(24, 75, "#7686ff", "#342aca", "#160a60"),
      "#edffff",
      6,
    );
    text(
      view.training
        ? "LATIHAN"
        : { bot: "VS BOT", friend: "DUEL TEMAN", match: "ONLINE 1V1" }[mode],
      548,
      77,
      41,
    );
    text(
      (players[0].name || "Kamu") + "  vs  " + (players[1].name || "Rival"),
      548,
      133,
      26,
      "white",
      5,
      441,
    );
    hud(t);
    for (let i = 0; i < 2; i++) {
      const message = i === 0 && t < tipEnd ? tip : status(view, i);
      if (!message || view.ended || (casts[i]?.k === 3 && casts[i].end > t))
        continue;
      const x = i ? 713 : 222;
      box(x - 190, 432, 380, 53, 28, "#101e59db", "#ccf5ff", 3);
      text(message, x, 469, 29, "#fff392", 4, 357);
    }
    // Each side owns an independent caption, including simultaneous casts.
    for (let i = 0; i < 2; i++) {
      const move = casts[i];
      if (!move || move.end <= t || view.ended) continue;
      const x = i ? 699 : 242;
      const owner = i ? (mode === "bot" ? "BOT" : "RIVAL") : "KAMU";
      const type = players[i].kite;
      const label = type === "pari" ? "PARI LAUT" : type.toUpperCase();
      c.save();
      c.globalAlpha = smooth((move.end - t) * 4);
      box(
        x - 201,
        902,
        402,
        82,
        29,
        i
          ? paint(902, 82, "#ad2253", "#570d38")
          : paint(902, 82, "#204ed1", "#062461"),
        i ? "#ffa3aa" : "#8cfffb",
        4,
      );
      text(owner + "  •  " + label, x, 934, 24, "#fff", 5, 361);
      text(names[type][move.k - 1], x, 970, 31, "#ffec65", 5, 363);
      c.restore();
    }
    while (pops.length && t - pops[0].t > 0.43) pops.shift();
    for (const p of pops) {
      const q = (t - p.t) / 0.43;
      c.save();
      c.globalAlpha = 1 - q * q;
      text(
        (p.side ? "−" : "+") + p.amount,
        p.side ? 234 : 689,
        862 - q * 129,
        p.crit ? 64 : 48,
        p.crit ? "#ffff59" : p.side ? "#ff9d9b" : "#fff",
      );
      c.restore();
    }
    for (let k = 1; k < 4; k++) {
      const x = 114 + k * 182,
        chain =
          players[0].kite === "petir" &&
          snap?.previous[side] &&
          snap.previous[side] !== k;
      if (en >= need[k] && t < until)
        wings(x, 1202, 0.33, 0.1 + 0.13 * sin(t * 20));
      controls([0, 208, 389, 571][k], 1203, k === 3 ? 180 : 178, 185, 60, k);
      if (en >= need[k] && chain) text("Rantai", x, 1204, 27, "#fff235", 6);
    }
    controls(125, 1403, 652, 255, 128, 0);
    if (view.banner) {
      c.save();
      if (!view.ended) {
        c.fillStyle = paint(320, 670, "#071f4600", "#071f4655", "#071f4600");
        c.fillRect(0, 320, 941, 670);
      }
      const count = /^[123]$/.test(view.banner);
      const shift = view.ended ? 130 : 0;
      if (!count) box(83, 689 + shift, 775, 142, 57, "#09276be6", "#d3f1ff", 6);
      text(
        view.banner,
        470,
        count ? 829 : 781 + shift,
        count ? 204 : 48,
        "#ffea59",
        count ? 17 : 9,
        730,
      );
      c.restore();
    }
  }
  return {
    draw,
    note,
    press(k) {
      pressed[k] = scene.t + (k ? 0.125 : 0.1);
    },
    cast(side, k) {
      casts[side] = { k, end: scene.t + (k === 3 ? 1.5 : 1.15) };
    },
    hit(side, event) {
      pops.push({
        t: scene.t,
        amount: Math.round(event.damage),
        crit: event.crit,
        side,
      });
    },
  };
}
