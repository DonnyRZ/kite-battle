const { sin, cos, PI, min, max, abs } = Math,
  clip = (x) => min(1, max(0, x)),
  clamp = clip;

export function petirEffects(c, scene, index) {
  const { art } = scene,
    effects = [],
    timings = [0, 0.2, 0.35, 0.55];
  const pos = (i) => ({
    x: index ? scene.rigs[i].x : 941 - scene.rigs[i].x,
    y: scene.rigs[i].y,
  });
  let hero,
    foe,
    bonus = 0,
    cast,
    alt = 1;
  function grad(y, h, ...cols) {
    let g = c.createLinearGradient(0, y, 0, y + h);
    cols.forEach((col, i) => g.addColorStop(i / (cols.length - 1), col));
    return g;
  }
  function glow(x, y, r, color) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, "#9f42ff00");
    c.fillStyle = g;
    c.fillRect(x - r, y - r, 2 * r, 2 * r);
  }

  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = (t) => 1 - (1 - clamp(t)) ** 3;
  const ease2 = (t) => (1 - cos(clamp(t) * PI)) * 0.5;
  const fade = (t, l, r) => clamp((r - t) / (r - l));
  function light(x, y, r, col, alpha = 1) {
    c.save();
    c.globalCompositeOperation = "lighter";
    c.globalAlpha *= alpha;
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, col);
    g.addColorStop(1, "#00000000");
    c.fillStyle = g;
    c.fillRect(x - r, y - r, r * 2, r * 2);
    c.restore();
  }
  function star(x, y, r, color, angle = 0) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.scale(r, r);
    c.fillStyle = color;
    c.fill(
      new Path2D(
        "M-1 0Q-.13 -.08 -.26 -.27Q-.04 -.1 0 -1.23Q.07 -.12 .26 -.27Q.15 -.05 1 0Q.09 .08 .26 .25Q.05 .1 0 1.23Q-.06 .1 -.25 .25Q-.11 .05 -1 0",
      ),
    );
    c.restore();
  }
  const palettes = [
    ["#4015ab", "#02bfff", "#a9ffff"],
    ["#7d1ae0", "#ff8314", "#fff55b"],
    ["#470bab", "#bc4dff", "#fedfff"],
  ];
  function blade(arr, palette = 0, power = 1) {
    if (arr.length < 2) return;
    const colors = palettes[palette];
    let sides = arr.map(([x, y, w], i) => {
      let [a, b] = arr[max(i - 1, 0)],
        [p, q] = arr[min(arr.length - 1, i + 1)],
        dx = p - a,
        dy = q - b,
        L = Math.hypot(dx, dy) || 1;
      return [x, y, (-dy / L) * w * power, (dx / L) * w * power];
    });
    for (const [radius, col, alpha, g] of [
      [3.8, colors[0], 0.18, 0],
      [2.45, colors[1], 0.28, 1],
      [1.4, colors[0], 0.74, 0],
      [1.03, colors[1], 1, 0],
      [0.7, colors[2], 1, 0],
      [0.38, "#fff", 1, 0],
    ]) {
      c.save();
      if (g) c.globalCompositeOperation = "lighter";
      c.globalAlpha *= alpha;
      let p = new Path2D();
      for (let j = 0; j < sides.length * 2; j++) {
        let first = j < sides.length,
          [x, y, dx, dy] = sides[first ? j : 2 * sides.length - 1 - j],
          r = radius * (first ? 1 : -1);
        p.lineTo(x + dx * r, y + dy * r);
      }
      p.closePath();
      c.fillStyle = col;
      c.fill(p);
      c.restore();
    }
  }
  function lightning(
    x,
    y,
    X,
    Y,
    width,
    seed,
    col = 0,
    phase = 0,
    branches = 2,
  ) {
    const dx = X - x,
      dy = Y - y,
      L = Math.hypot(dx, dy);
    if (L < 2) return;
    const nx = -dy / L,
      ny = dx / L,
      n = Math.min(17, max(7, Math.round(L / 16))),
      points = [];
    for (let j = 0; j <= n; j++) {
      const f = j / n,
        s = sin(f * PI),
        drift =
          (sin(j * 2.57 + seed) +
            0.55 * cos(j * 4.2 + seed * 0.62) +
            0.42 * sin(j * 1.4 + phase * 9 + seed)) *
          min(15, L * 0.082) *
          s;
      const skip = f + sin(j * 4.3 + seed) * 0.028 * s;
      points.push([
        x + dx * skip + nx * drift,
        y + dy * skip + ny * drift,
        width *
          (0.13 + 0.82 * (1 - f) + 0.48 * s) *
          (0.87 + 0.28 * cos(j * 3.3 + phase * 6)),
      ]);
    }
    for (let j = 0; j < branches; j++) {
      const f = Math.floor(((j + 1) / (branches + 1)) * n),
        [px, py, w] = points[f],
        sg = j % 2 ? -1 : 1,
        sz = min(81, L * 0.47);
      const sub = [];
      for (let h = 0; h <= 5; h++) {
        let t = h / 5,
          r =
            sg *
            (t * 0.8 + 0.093 * sin(h * 4.1 + seed + phase * 3) * sin(t * PI)) *
            sz;
        sub.push([
          px + (dx / L) * t * sz * 0.56 + nx * r,
          py + (dy / L) * t * sz * 0.56 + ny * r,
          w * (1 - t) * 0.43,
        ]);
      }
      blade(sub, col);
    }
    blade(points, col);
  }
  function curve(ctrl, progress, w, col, off = 0) {
    const [a, b, d, e] = ctrl,
      pts = [];
    for (let j = 0; j <= 30; j++) {
      let u = j / 30,
        q = progress * u,
        r = 1 - q,
        X =
          r ** 3 * a[0] +
          3 * r * r * q * b[0] +
          3 * r * q * q * d[0] +
          q ** 3 * e[0],
        Y =
          r ** 3 * a[1] +
          3 * r * r * q * b[1] +
          3 * r * q * q * d[1] +
          q ** 3 * e[1];
      pts.push([
        X,
        Y + off * sin(u * PI),
        w * sin(u * PI) ** 0.73 * (0.31 + u),
      ]);
    }
    blade(pts, col);
  }
  function maskTop(t) {
    if (!cast) return;
    let k = cast.k,
      a = t - cast.t,
      peak = timings[k],
      m = clamp((a / peak) * 1.6) * fade(a, peak, peak + 0.61);
    if (!m) return;
    c.save();
    c.globalAlpha = m * [0, 0.3, 0.5, 0.92][k];
    c.fillStyle = grad(
      225,
      910,
      "#14195500",
      "#19125ee0",
      "#290c57a8",
      "#50189000",
    );
    c.fillRect(0, 225, 941, 910);
    c.restore();
  }
  function hit(x, y, age, k) {
    let f = age / [0.23, 0.35, 0.48, 0.65][k];
    if (f < 0 || f >= 1) return;
    c.save();
    c.translate(x, y);
    c.globalAlpha *= fade(f, 0.25, 1);
    let sz = [40, 74, 89, 112][k],
      s = ease(f);
    light(0, 0, sz * (1.4 + s * 0.8), "#a177ff", 1 - f);
    light(0, 0, sz * 0.96, "#ffcc52", 1 - f);
    for (let j = 0; j < 9 + k * 2; j++) {
      c.save();
      c.rotate(2.4 * j + 0.73 * k);
      const offset = sz * (0.08 + s * (0.55 + 0.94 * sin(j * 1.3) ** 2)),
        l = sz * (0.24 + 0.61 * cos(j * 2.7) ** 2) * (1 - f);
      c.translate(offset, 0);
      const p = new Path2D();
      p.moveTo(0, 0);
      p.lineTo(0.32 * l, -0.09 * l);
      p.lineTo(l, 0);
      p.lineTo(0.23 * l, 0.05 * l);
      p.closePath();
      c.fillStyle = j % 3 ? "#ffdc43" : "#83f7ff";
      c.fill(p);
      c.fillStyle = "white";
      c.scale(0.8, 0.54);
      c.fill(p);
      c.restore();
    }
    star(0, 0, sz * (1 - s) * 1.1, "#ffe315", 0.3);
    star(0, 0, sz * (1 - s), "#ffffff", -0.42);
    c.restore();
  }
  function storm(e, a, T, U, V, W) {
    const h = 0.55,
      fall = fade(a, 0.65, 1.25),
      scale =
        0.54 +
        0.46 * ease(a / 0.32) +
        0.09 * sin(min(1, max(0, (a - h) * 6)) * PI);
    // The lightning atlas always faces left here. The canvas is mirrored
    // once by arena.js when the local (left) kite owns this cast. Keep the
    // crown on the caster's half even when both kites are lunging to center.
    const x = 682 + max(-54, min(45, (T - 682) * 0.42)),
      y =
        526 +
        max(-12, min(38, (U - 654) * 0.32)) -
        11 * sin(PI * clamp(a / 0.57)) -
        14 * (1 - fall);
    c.save();
    c.globalAlpha *= ease(a / 0.26) * fall;
    if (a < 0.56) {
      const fly = ease2(a / 0.33);
      lightning(
        T + 18,
        U - 60,
        lerp(T + 18, x, fly),
        lerp(U - 60, y + 30, fly),
        6.4,
        24,
        0,
        a,
        3,
      );
    }
    glow(x, y, 230, "#9350ebad");
    for (let dir of [-1, 1]) {
      lightning(
        x + dir * 118,
        y - 21,
        x + dir * 218,
        y + 51,
        3.7,
        dir * 4,
        2,
        a,
        2,
      );
    }
    if (a > 0.39) {
      let reach = ease2((a - 0.39) / 0.16),
        v = lerp(y + 48, W, reach);
      for (let i = -1; i <= 1; i++) {
        const dx = 81 * i;
        lightning(
          x + dx,
          y + 40 - 21 * abs(i),
          lerp(x + dx, V + i * 55, reach),
          v - (1 - reach) * abs(i) * 15,
          (i ? 6.6 : 13.5) * fade(a, 0.68, 1.08),
          i * 23 + 12,
          i ? 0 : 1,
          a,
          3,
        );
      }
    }
    c.drawImage(
      art.crown,
      x - 178 * scale,
      y - 87 * scale,
      356 * scale,
      174 * scale,
    );
    star(x, y + 31 * scale, 25 + sin(13 * a) * 9, "#fff", 0.22);
    if (a >= h) {
      const q = clamp((a - h) / 0.45);
      for (let i of [-1, 1]) {
        const r = (98 + 130 * ease(q)) * i;
        lightning(
          V,
          W,
          V + r,
          W + 65 * sin(PI * q) + 54,
          6 * (1 - q),
          3 * i,
          1,
          a,
          2,
        );
        if (q < 0.75) star(V + r, W + 65 * sin(PI * q) + 54, 12, "white");
      }
    }
    c.restore();
  }
  function showFX(t) {
    for (const e of effects) {
      const x = hero.x,
        y = hero.y,
        X = foe.x,
        Y = foe.y;
      const a = t - e.t,
        k = e.k,
        h = timings[k],
        T = X + 60;
      c.save();
      if (k === 0 && a < 0.18) {
        c.globalAlpha = fade(a, 0.045, 0.18);
        let u = e.chain ? [0, -134, -38, 144][e.chain] : -122,
          v = e.chain ? [0, -10, 103, 18][e.chain] : 16 * e.alt;
        light(x + u, y + v, 46, "#54caff");
        lightning(
          x + u,
          y + v,
          T,
          Y,
          e.chain ? 6.6 : 3.9,
          e.alt + 2,
          e.chain ? 1 : 0,
          a,
          e.chain ? 3 : 1,
        );
      }
      if (k === 1 && a < 0.59) {
        c.globalAlpha = fade(a, 0.2, 0.59);
        let ctrl = [
          [717, 552],
          [684, 849],
          [416, 791],
          [T, Y - 14],
        ];
        curve(ctrl, ease2(a / 0.2), 13, 0);
        curve(ctrl, ease2(a / 0.21), 6, 1, 27);
        if (a > 0.115)
          lightning(
            493,
            737,
            lerp(493, T, ease2((a - 0.115) / 0.085)),
            lerp(737, Y, ease2((a - 0.115) / 0.085)),
            5,
            37,
            0,
            a,
            3,
          );
      }
      if (k === 2 && a < 0.84) {
        c.globalAlpha = fade(a, 0.35, 0.84);
        const u = ease2((a - 0.04) / 0.16),
          v = ease2((a - 0.16) / 0.19);
        if (u > 0) {
          curve(
            [
              [702, 407],
              [574, 504],
              [410, 701],
              [179, 777],
            ],
            u,
            15,
            1,
          );
          lightning(
            620,
            485,
            lerp(620, T, u),
            lerp(485, Y + 68, u),
            5,
            3,
            1,
            a,
            2,
          );
        }
        if (v > 0) {
          curve(
            [
              [663, 793],
              [495, 669],
              [417, 526],
              [154, 437],
            ],
            v,
            15,
            2,
          );
          lightning(
            588,
            736,
            lerp(588, T, v),
            lerp(736, Y - 80, v),
            5,
            8,
            2,
            a,
            2,
          );
        }
        if (a >= h) {
          lightning(447, 616, T, Y, 9, 9, 0, a, 3);
          light(447, 616, 74, "#e8a8ff");
        }
      }
      if (k === 3 && a < 1.26) storm(e, a, x, y, X, Y);
      c.restore();
      if (a < h) continue;
      let q = a - h;
      hit(k === 3 ? X : T, Y, q, k);
    }
    if (bonus) {
      for (let i = 3 - bonus; i < 3; i++) {
        let px = hero.x + [-132, -38, 141][i],
          py = hero.y + [-10, 103, 18][i];
        light(px, py, 46, "#deff19");
        star(px, py, 18, "white", 0.6 + t);
      }
    }
  }

  return {
    cast(k, e) {
      const a = { k, t: scene.t, chain: e.bonus ? 3 : 0, alt: (alt = -alt) };
      if (k) cast = a;
      effects.push(a);
    },
    impact() {},
    behind() {
      maskTop(scene.t);
    },
    front(pips) {
      hero = pos(index);
      foe = pos(1 - index);
      bonus = pips;
      while (effects.length && scene.t - effects[0].t > 1.28) effects.shift();
      showFX(scene.t);
    },
  };
}
