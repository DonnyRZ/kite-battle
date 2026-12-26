const { sin, cos, PI, min, max, abs } = Math,
  clip = (x) => min(1, max(0, x)),
  clamp = clip;

export function pariEffects(c, scene, index) {
  const { art } = scene,
    g = { casts: [], sparks: [] };
  function path(p, col) {
    c.fillStyle = col;
    c.fill(new Path2D(p));
  }
  // Pari VFX. All schedules are read-only views of the local simulation clock.
  const uv = [
    [12, 100, 609, 460],
    [632, 71, 620, 470],
    [0, 650, 621, 579],
    [633, 650, 620, 552],
  ];
  function sheet(n, x, y, w, h, angle = 0, alpha = 1, flip = 1) {
    if (alpha <= 0 || !w || !h) return;
    const [sx, sy, sw, sh] = uv[n],
      scale = art.water.width / 1254;
    c.save();
    c.globalAlpha *= clamp(alpha);
    c.translate(x, y);
    c.rotate(angle);
    c.scale(flip, 1);
    c.drawImage(
      art.water,
      sx * scale,
      sy * scale,
      sw * scale,
      sh * scale,
      -w / 2,
      -h / 2,
      w,
      h,
    );
    c.restore();
  }
  function twinkle(x, y, r, opacity = 1, color = "#fff") {
    if (r <= 0) return;
    c.save();
    c.globalAlpha *= clamp(opacity);
    c.translate(x, y);
    c.scale(r, r);
    path(
      "M0 -1Q.08 -.09 .8 0Q.08 .09 0 1Q-.08 .09 -.8 0Q-.08 -.09 0 -1",
      color,
    );
    c.restore();
  }
  function spray(x, y, scale, age, seed, count, angle = 0) {
    if (age < 0 || age > 0.75) return;
    c.save();
    c.translate(x, y);
    for (let j = 0; j < count; j++) {
      const n = seed + 87.6 * j,
        ttl = 0.37 + 0.31 * (0.5 + 0.5 * sin(n * 4.13)),
        p = age / ttl;
      if (p >= 1) continue;
      const h = ((n * 7.2) % 2.7) - 1.28 + angle,
        v = scale * (180 + 220 * (1 + cos(8.9 * n)));
      const dx = sin(h) * v,
        dy = -cos(h) * v;
      const ax = dx * age,
        ay = dy * age + 630 * age * age;
      if (ay + y < 420 || ay + y > 1050) continue;
      let r = (3 + 3.5 * (1 + sin(n))) * scale * (1 - p * 0.68);
      c.save();
      c.translate(ax, ay);
      c.rotate(Math.atan2(dy + 1260 * age, dx));
      c.globalAlpha *= clamp((1 - p) * 3);
      c.beginPath();
      c.ellipse(0, 0, r * (1.7 - p * 0.5), r * 0.78, 0, 0, 2 * PI);
      c.fillStyle = j % 3 ? "#20e6fa" : "#fff";
      c.fill();
      c.strokeStyle = "#eeffff";
      c.lineWidth = 1.9;
      c.stroke();
      c.beginPath();
      c.ellipse(-0.25 * r, -0.25 * r, 0.53 * r, 0.24 * r, 0, 0, PI * 2);
      c.fillStyle = "white";
      c.fill();
      c.restore();
    }
    c.restore();
  }
  function sweep(n, t, u) {
    // Two crossing wakes give the attack perspective. The retreating wake falls under gravity.
    const side = n % 2 ? -1 : 1;
    const phase = clamp((t - u.begin) / (u.time - u.begin));
    return {
      x: 296 + phase * 320,
      y: 706 + side * 92 * sin(PI * phase) - 50 * phase,
      p: phase,
    };
  }
  function underwater(c, t) {
    for (const z of g.casts) {
      const dt = t - z.t,
        remain = z.duration - dt;
      if (z.k === 3) {
        const p = clamp(dt / 0.4) * clamp(remain / 0.53);
        const w = (330 + min(1, dt / 0.85) * 244) * (0.8 + 0.2 * p);
        // Vortex behind the wing tips. A second surface passes in front later.
        sheet(
          2,
          607,
          745 + 17 * sin(dt * 6),
          w,
          w * 0.65,
          -0.22 + 0.19 * sin(8 * dt),
          p * 0.9,
        );
        sheet(0, 512, 769, 381, 106, -0.11, 0.49 * p);
      }
      if (z.k >= 2) {
        for (let m of z.moves) {
          if (t < m.begin || t > m.time + 0.42) continue;
          const { x, y, p } = sweep(m.n, t, m);
          const tail = 1 - clamp((t - m.time) / 0.42);
          sheet(
            0,
            x - 65,
            y + 31 + 43 * (1 - tail),
            221 + 117 * p,
            164 - 86 * p,
            -0.24 + cos(p * 4) * 0.4,
            0.6 * tail,
          );
          spray(x - 46, y + 63, 0.53, t - m.begin, 12.7 + m.n, 12, -0.4);
        }
      }
    }
  }
  function effects(c, t) {
    for (const z of g.casts) {
      const dt = t - z.t,
        end = z.duration - dt;
      const pending = z.moves.filter((m) => t < m.time - 1e-7);
      for (const m of z.moves) {
        if (t < m.begin || t > m.time + 0.48) continue;
        const { x, y, p } = sweep(m.n, t, m);
        const d = t - m.time,
          tail = clamp(1 - max(0, d) / 0.47),
          rise = 1 - (1 - p) ** 2;
        const sx = x + max(0, d) * 63,
          sy = y + max(0, d) ** 2 * 325;
        if (z.k === 1) {
          sheet(
            0,
            345 + 213 * rise,
            692 - 58 * rise,
            174 + 263 * rise,
            118 + 69 * rise,
            0.02 - 0.34 * rise,
            tail ** 2,
          );
          sheet(
            0,
            348 + 239 * rise,
            724 - 58 * rise,
            213 + 170 * rise,
            120,
            -0.12,
            0.7 * tail ** 3,
          );
        }
        if (z.k === 2) {
          if (!m.n)
            sheet(
              1,
              sx - 29,
              sy + 52,
              141 + 172 * rise,
              91 + 130 * rise,
              -0.15 - 0.13 * p,
              tail ** 1.5,
            );
          else
            sheet(
              1,
              sx - 52,
              sy + 26,
              181 + 164 * rise,
              112 + 124 * rise,
              0.71 - 0.6 * rise,
              tail ** 1.5,
            );
        }
        if (z.k === 3) {
          if (!m.n)
            sheet(
              0,
              sx - 59,
              sy + 16,
              237 + 143 * rise,
              176 + 44 * rise,
              -0.1 - 0.36 * rise,
              tail ** 2,
            );
          if (m.n === 1) {
            sheet(
              1,
              821 - 156 * p,
              698 + 69 * sin(PI * p),
              190 + 125 * rise,
              158 + 48 * rise,
              -0.44 + 0.5 * p,
              tail ** 1.5,
              -1,
            );
            sheet(0, 519 + 98 * p, 718, 308, 108, -0.14, 0.72 * tail);
          }
          if (m.n === 2) {
            const h = clamp((t - m.begin) / (m.time - m.begin));
            sheet(
              1,
              402 + 102 * h,
              851 - 141 * h + 86 * (1 - tail),
              280 + 176 * h,
              153 + 151 * h,
              0.15 - 0.25 * h,
              0.98 * tail ** 1.3,
            );
            sheet(
              0,
              578,
              823 + 22 * sin(8 * t),
              478,
              130,
              0.1 - 0.25 * h,
              0.7 * tail,
            );
            spray(457, 763, 1.16, t - m.time + 0.25, 39, 18, 0.12);
          }
        }
      }
    }
    for (const z of g.sparks) {
      const age = t - z.time,
        p = clamp(age / (z.k ? 0.52 : 0.28)),
        hero = z.k === 3 && z.n === 2;
      let x = z.x,
        y = z.y,
        r = z.k ? 1 + z.n * 0.12 : 0.53;
      const swell = clamp(age / 0.1);
      if (!z.k) {
        if (z.dir > 0)
          sheet(
            0,
            x - 102,
            y + 16,
            182 + 24 * p,
            73,
            z.flip ? -0.08 : 0.55,
            (1 - p) * 0.98,
          );
        else {
          c.save();
          c.translate(x + 45, y);
          c.globalAlpha = 1 - p;
          path("M-81 27L30 -39L15 -14L112 -38L-3 8L8 -11Z", "#ffef19");
          c.restore();
        }
      }
      if (age < 0.53) {
        if (z.dir > 0)
          sheet(
            3,
            x + 24,
            y + 32,
            (hero ? 376 : 213) * r * (0.63 + swell * 0.37),
            (hero ? 294 : 196) * r * (0.66 + 0.34 * swell),
            -0.17 + p * 0.2,
            (1 - p) ** 1.36,
          );
        if (hero) sheet(3, x - 80, y + 44, 350, 316, 0.1, (1 - p) ** 1.4, -1);
        twinkle(x, y, (1 - p) ** 2 * 107 * r, 1 - p, "#fff5a8");
        twinkle(x + 8, y - 3, (1 - p) * 55 * r, 1 - p, "white");
      }
      spray(x, y + 19, r, age, z.time, z.k ? 26 : 9, 0.31);
      if (hero) spray(x - 20, y + 38, 1.2, age, z.time + 10, 25, -0.8);
    }
  }

  return {
    cast(k, e) {
      if (!k) return;
      const t = scene.t,
        first = e.delay * 0.05,
        delay = e.fast ? 0.4 : 0.6;
      const moves = Array.from({ length: k }, (_, n) => ({
        k,
        time: t + first + n * delay,
        n,
        begin: t + (n ? first + (n - 1) * delay : 0),
      }));
      g.casts.push({ k, t, moves, duration: first + (k - 1) * delay + 0.56 });
    },
    impact(k, e) {
      const other = scene.rigs[1 - index];
      g.sparks.push({
        time: scene.t,
        k,
        n: Math.max(0, (e.wave || 0) - 1),
        dir: 1,
        x: (index ? 941 - other.x : other.x) - (k ? 76 : 52),
        y: other.y + (k ? 12 : -28),
        flip: scene.clock.ticks % 2,
      });
    },
    behind() {
      while (g.casts.length && scene.t - g.casts[0].t > g.casts[0].duration)
        g.casts.shift();
      underwater(c, scene.t);
    },
    front() {
      while (g.sparks.length && scene.t - g.sparks[0].time > 0.82)
        g.sparks.shift();
      effects(c, scene.t);
    },
  };
}
