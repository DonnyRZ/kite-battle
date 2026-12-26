import { KitePhysics } from "./physics.js";
const { sin, cos, PI, min, max, abs } = Math,
  clip = (x) => min(1, max(0, x)),
  clamp = clip;

export function garudaEffects(c, scene, index) {
  const { art } = scene,
    rig = scene.rigs[index],
    hits = [];
  function paint(y, h, ...colors) {
    const g = c.createLinearGradient(0, y, 0, y + h);
    colors.forEach((k, j) => g.addColorStop(j / (colors.length - 1), k));
    return g;
  }
  const hero = () => ({ x: index ? 941 - rig.x : rig.x, y: rig.y });
  let anim;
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
  function light(x, y, length, rise, a) {
    c.save();
    c.translate(x, y);
    c.scale(length, rise);
    c.globalAlpha *= clip(a);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, "#fffbc5");
    g.addColorStop(0.22, "#ffed71e3");
    g.addColorStop(0.54, "#ff8d0096");
    g.addColorStop(1, "#ff6b0000");
    c.fillStyle = g;
    c.fillRect(-1, -1, 2, 2);
    c.restore();
  }
  function arcWing(x, y, w, angle, alpha, flip = 1) {
    stamp("wing", x, y, w, angle, alpha, 0.84, flip);
    stamp(
      "slice",
      x - 10,
      y + 13,
      w * 1.21,
      angle - 0.12 * flip,
      alpha * 0.76,
      0.78,
      flip,
    );
    stamp(
      "slice",
      x + 11,
      y - 6,
      w * 0.99,
      angle - 0.24 * flip,
      alpha * 0.9,
      0.64,
      flip,
    );
  }
  function back(c) {
    if (!anim) return;
    const age = scene.t - anim.start,
      k = anim.k,
      h = KitePhysics.hitTime[k],
      u = age / h,
      d = age - h,
      o = hero();
    if (k === 3 && d < 0.87) {
      const grow = smooth((age - 0.05) / 0.28),
        fall = smooth((age - 0.42) / 0.22),
        fade = 1 - smooth((d + 0.03) / 0.24);
      const q = smooth(age / 0.27) * (1 - smooth(d / 0.75));
      const x = 272 + 186 * grow + 108 * fall,
        y = 643 - 21 * grow + 36 * fall;
      const span = (135 + 638 * grow) * (1 - 0.75 * fall);
      c.save();
      c.globalAlpha = q;
      const sky = paint(
        364,
        717,
        "#20145300",
        "#0e1160c9",
        "#210b55ed",
        "#691a4a90",
        "#39154400",
      );
      c.fillStyle = sky;
      c.fillRect(0, 360, 941, 730);
      c.save();
      c.translate(x, y);
      c.rotate(0.1 * age);
      for (let i = 0; i < 22; i++) {
        c.rotate((2 * PI) / 22);
        c.fillStyle = i % 2 ? "#ffcb5326" : "#fff8c617";
        const w = 10 + 13 * sin(i * 8 + age * 7);
        c.beginPath();
        c.moveTo(30, 0);
        c.lineTo(355, w);
        c.lineTo(377, -w * 0.5);
        c.fill();
      }
      c.restore();
      light(x, y, 426, 302, 0.74);
      for (let j = 0; j < 3; j++) {
        let scale = 1 - j * 0.09;
        for (let sign of [-1, 1])
          stamp(
            "slice",
            x + sign * (305 + j * 18) * grow,
            y + 105 + j * 36,
            284 * scale,
            0.09 * sign,
            fade * (1 - j * 0.21),
            0.73,
            sign,
          );
      }
      c.restore();
      c.save();
      c.globalAlpha = smooth(age / 0.17) * fade;
      c.shadowColor = "#ffb21a";
      c.shadowBlur = 18;
      stamp(
        "eagle",
        x,
        y,
        span,
        -0.11 * (1 - grow) + 0.46 * fall,
        1,
        0.95 + 0.06 * sin(age * 12),
      );
      c.shadowBlur = 0;
      for (let j = 0; j < 15; j++) {
        const a = j * 2.4 + age * 0.6,
          r = span * (0.3 + 0.18 * abs(sin(j * 11)));
        sparkle(
          x + r * cos(a),
          y + sin(a) * r * 0.62,
          8 + 13 * abs(sin(14 * age + j * 1.8)),
          "#fff9c0",
        );
      }
      c.restore();
      if (age < 0.44) {
        for (let i = 0; i < 9; i++) {
          const p = (age * 2.6 + i * 0.16) % 1,
            a = i * 2.4,
            r = 240 * (1 - p);
          stamp(
            "feather",
            x + cos(a) * r,
            y + sin(a) * r * 0.64,
            36 + 18 * p,
            a + 0.55,
            sin(PI * p),
          );
        }
      }
    }
    if (k && d < 0) {
      const a = sin(u * PI);
      light(o.x, o.y, 232, 162, a * 0.73);
      for (let i = 0; i < 4; i++)
        stamp(
          "slice",
          o.x + 115 * cos(u * 4 + 0.5 * PI * i),
          o.y + 98 * sin(u * 4 + 0.5 * PI * i),
          164,
          2.05 + u * 4 + 0.5 * PI * i,
          a * 0.8,
          0.51,
        );
    }
  }
  function spray(x, y, p, n, rad, off, a) {
    c.save();
    c.globalAlpha *= clip(a);
    for (let j = 0; j < n; j++) {
      const th = off + sin(j * 3.793) * 1.45,
        sp = rad * (0.46 + 0.54 * abs(cos(j * 1.16)));
      const d = sp * (1 - (1 - p) ** 2),
        xx = x + d * cos(th),
        yy = y + d * sin(th) + 118 * p * p;
      if (j % 3 === 0)
        stamp(
          "feather",
          xx,
          yy,
          (36 + 38 * abs(cos(j * 5))) * (1 - 0.45 * p),
          th + 0.55 + 1.5 * p,
          1,
          0.88,
          j % 2 ? -1 : 1,
        );
      else {
        c.save();
        c.translate(xx, yy);
        c.rotate(th);
        c.fillStyle = j % 2 ? "#fff963" : "#fffbd7";
        c.strokeStyle = "#ef8118";
        c.lineWidth = 1.1;
        const shard = new Path2D("M-11 0L-3 -4L21 0L-2 4Z");
        c.fill(shard);
        c.stroke(shard);
        c.restore();
      }
    }
    c.restore();
  }
  function front(c) {
    if (!anim) return;
    const age = scene.t - anim.start,
      k = anim.k,
      h = KitePhysics.hitTime[k],
      u = age / h,
      d = age - h,
      o = hero();
    if (k === 0 && d < 0.15) {
      stamp(
        "slice",
        o.x - 100,
        o.y + 42,
        173,
        0.24,
        1 - smooth(d / 0.12),
        0.58,
      );
      stamp("feather", o.x - 146, o.y - 25, 48, 0.25, 1 - smooth(d / 0.14));
    }
    if (k === 1 && d < 0.4) {
      const q = smooth(age / 0.17),
        a = smooth(age / 0.055) * (1 - smooth(d / 0.33));
      const x = 210 + q * 292 + max(0, d) * 190,
        y = 698 - q * 51;
      stamp("slice", x, y, 240 + q * 164, -0.06, a, 1.07);
      stamp("slice", x - 45, y + 21, 220 + q * 145, 0.016, a * 0.9, 0.72);
      for (let i = 0; i < 4; i++)
        stamp(
          "feather",
          x - 120 + 44 * i,
          y + 62 - i * 10,
          65 - i * 6,
          0.23 - i * 0.11,
          a * 0.94,
        );
    }
    if (k === 2 && d < 0.57) {
      const p = smooth((age - 0.1) / 0.2),
        q = smooth((age - 0.2) / 0.19);
      arcWing(
        386 + 114 * p,
        534 + 118 * p,
        p * 322,
        0.087,
        1 - smooth((d + 0.02) / 0.32),
      );
      arcWing(
        644 - 96 * q,
        525 + 154 * q,
        q * 324,
        -0.13,
        1 - smooth((d - 0.06) / 0.36),
        -1,
      );
      if (d > 0)
        spray(541, 644, clip(d / 0.57), 12, 237, -0.25, 1 - smooth(d / 0.57));
    }
    if (k === 3 && d > -0.17 && d < 0.88) {
      const q = smooth((d + 0.17) / 0.26),
        a = 1 - smooth(d / 0.39);
      stamp("slice", 350 + q * 135, 520 + q * 98, 430 * q, 1.08, a, 0.78);
      stamp("slice", 304 + q * 135, 544 + q * 95, 328 * q, 1.09, a, 0.94);
      if (d >= 0) {
        const p = clip(d / 0.83);
        spray(534, 646, p, 28, 397, -0.34, 1 - smooth(p));
        spray(534, 646, p, 17, 283, PI, 1 - smooth(p));
        for (let j = 0; j < 2; j++)
          arcWing(
            519 + 60 * j,
            640 + 60 * j,
            355 + 160 * smooth(d / 0.52),
            -0.31 + j * 0.49,
            (1 - smooth(d / 0.4)) * 0.82,
            j ? -1 : 1,
          );
      }
    }
  }
  function burst(c, e, t) {
    const p = (t - e.time) / [0.19, 0.26, 0.38, 0.57][e.k];
    if (p < 0 || p >= 1) return;
    const size = [0.6, 0.86, 1, 1.25][e.k],
      a = 1 - smooth(p);
    c.save();
    c.translate(e.x, e.y);
    c.scale((e.dir || 1) * size, size);
    c.rotate(-0.14);
    c.globalAlpha = a;
    light(0, 0, 134, 90, 0.78);
    for (let j = 0; j < 12; j++) {
      c.save();
      c.rotate((PI * 2 * j) / 12 + 0.25 * sin(j * 3.81));
      const extent = (52 + 66 * abs(cos(j * 1.4))) * (1 + p * 0.8),
        start = 72 * p;
      c.translate(start, 0);
      c.scale(extent / 100, 1 - 0.6 * p);
      let spike = new Path2D("M0 -9L28 -8L55 -13L100 0L59 6L34 4L0 9Z");
      c.fillStyle = "#ffe339";
      c.strokeStyle = "#ff881a";
      c.lineWidth = 1.9;
      c.fill(spike);
      c.stroke(spike);
      c.fillStyle = "#fff";
      c.fill(new Path2D("M0 -7L42 -4L89 0L30 3L0 5Z"));
      c.restore();
    }
    sparkle(0, 0, 93 * (1 - p), "#fffdf6", 0.4);
    sparkle(0, 0, 81 * (1 - p), "#fffdf6", -0.26);
    spray(0, 0, p, 9, 176, 0, 1);
    c.restore();
  }

  return {
    cast(k) {
      if (
        k ||
        !anim ||
        !anim.k ||
        scene.t - anim.start > [0, 0.55, 0.88, 1.43][anim.k]
      )
        anim = { k, start: scene.t };
    },
    impact(k) {
      const other = scene.rigs[1 - index];
      hits.push({
        k,
        x: (index ? 941 - other.x : other.x) - 143,
        y: other.y,
        time: scene.t,
      });
    },
    behind() {
      back(c);
    },
    front() {
      front(c);
      while (hits.length && scene.t - hits[0].time > 0.6) hits.shift();
      for (const h of hits) burst(c, h, scene.t);
    },
  };
}
