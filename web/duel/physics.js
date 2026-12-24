// Pure simulation. Coordinates are scene units, Y points down, time is in seconds.
// References for the method (parameters below are original tuning): see README.md.
export const KitePhysics = (() => {
  const dt = 1 / 120,
    clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const P = {
    gravity: 3000,
    damping: 4.8,
    segments: 16,
    iterations: 12,
    bend: 0.19,
  };
  const point = (x, y) => ({ x, y, oldX: x, oldY: y });
  function project(a, b, rest, k, pin) {
    const dx = b.x - a.x,
      dy = b.y - a.y,
      len = Math.sqrt(dx * dx + dy * dy);
    if (len < 1e-8) return;
    const d = (1 - rest / len) * k * (pin ? 1 : 0.5);
    if (!pin) {
      a.x += dx * d;
      a.y += dy * d;
    }
    b.x -= dx * d;
    b.y -= dy * d;
  }
  class Ribbon {
    constructor(x, y, length, side = 0) {
      this.side = side;
      this.rest = length / P.segments;
      this.nodes = Array.from({ length: P.segments + 1 }, (_, i) =>
        point(x, y + i * this.rest),
      );
    }
    tick(x, y, wind = 0, gravity = P.gravity) {
      const a = this.nodes,
        n = P.segments,
        r = this.rest,
        d = Math.exp(-P.damping * dt);
      a[0].oldX = a[0].x;
      a[0].oldY = a[0].y;
      a[0].x = x;
      a[0].y = y;
      for (let i = 1; i <= n; i++) {
        const p = a[i],
          vx = (p.x - p.oldX) * d,
          vy = (p.y - p.oldY) * d;
        p.oldX = p.x;
        p.oldY = p.y;
        // Two streamers share a knot. A small spread close to the knot keeps them distinct.
        const spread = this.side * (i <= 4 ? 2250 : 430);
        p.x += vx + (wind + spread) * dt * dt;
        p.y += vy + gravity * dt * dt;
      }
      for (let pass = 0; pass < P.iterations; pass++) {
        // Long-range attachment: cap the distance to the moving knot without pulling slack fabric taut.
        for (let j = 2; j <= n; j++) {
          const dx = a[j].x - x,
            dy = a[j].y - y,
            limit = r * j,
            len2 = dx * dx + dy * dy;
          if (len2 > limit * limit) {
            const f = limit / Math.sqrt(len2);
            a[j].x = x + dx * f;
            a[j].y = y + dy * f;
          }
        }
        for (let i = 0; i < n - 1; i++)
          project(a[i], a[i + 2], 2 * r, P.bend, i === 0);
        for (let i = n - 1; i >= 0; i--) project(a[i], a[i + 1], r, 1, i === 0);
        for (let i = 0; i < n; i++) project(a[i], a[i + 1], r, 1, i === 0);
      }
    }
  }
  class Clock {
    constructor() {
      this.left = 0;
      this.ticks = 0;
    }
    advance(elapsed, step) {
      this.left += clamp(elapsed, 0, 0.1);
      while (this.left + 1e-10 >= dt) {
        step(this.ticks++);
        this.left -= dt;
      }
      return Math.max(0, this.left / dt);
    }
  }
  const hitTime = [0.1, 0.15, 0.3, 0.55],
    smooth = (x) => x * x * (3 - 2 * x);
  const patterns = [
    [
      [0, 0, 0],
      [0.057, 106, -15],
      [0.12, 40, 4],
      [0.23, 0, 0],
    ],
    [
      [0, 0, 0],
      [0.078, 56, 108],
      [0.164, 217, -32],
      [0.265, 152, -98],
      [0.48, 0, 0],
    ],
    [
      [0, 0, 0],
      [0.06, -42, -113],
      [0.154, 196, 95],
      [0.246, 212, -122],
      [0.34, 90, 81],
      [0.5, -52, -45],
      [0.79, 0, 0],
    ],
    [
      [0, 0, 0],
      [0.21, -39, -95],
      [0.37, 78, -113],
      [0.5, 203, 10],
      [0.68, 144, 56],
      [1.14, 0, 0],
    ],
  ];
  class Rig {
    constructor(index, profile) {
      this.profile = profile;
      this.type = profile.kite;
      this.index = index;
      this.dir = index ? -1 : 1;
      this.home = index ? 688 : 253;
      this.x = this.home;
      this.y = 654;
      this.a = this.vx = this.vy = this.va = this.t = this.tug = this.kick = 0;
      this.wind = true;
      this.action = null;
      this.cutAt = null;
      this.prev = {};
      this.save();
      const [x, y] = this.knot();
      this.ribbons =
        this.type !== "garuda"
          ? [new Ribbon(x, y, 238)]
          : [new Ribbon(x, y, 246, -1), new Ribbon(x, y, 202, 1)];
    }
    knot() {
      const u =
          this.dir *
          (this.type === "garuda" ? 21 : this.type === "petir" ? 38 : 0),
        v = this.type === "pari" ? 101 : 103;
      return [
        this.x + u * Math.cos(this.a) - v * Math.sin(this.a),
        this.y + u * Math.sin(this.a) + v * Math.cos(this.a),
      ];
    }
    save() {
      for (const key of ["x", "y", "a", "tug", "kick"])
        this.prev[key] = this[key];
    }
    strike(k) {
      if (k === 0 && this.action && this.action.k > 0 && !this.action.fired)
        return false;
      this.turn = -(this.turn || 1);
      this.action = { k, age: 0, fired: false };
      return true;
    }
    step() {
      this.save();
      this.t += dt;
      const s = this.dir,
        t = this.t + this.index * 3.4,
        w = this.wind ? 1 : 0;
      let dx = this.home + w * 12 * Math.sin(2.2 * t),
        dy = 654 + w * 15 * Math.cos(t * 2.7),
        force = 0;
      const m = this.action;
      if (this.cutAt !== null) {
        const age = this.t - this.cutAt;
        this.vx = -s * (215 + 42 * Math.sin(9 * age));
        this.vy = -290 + 1900 * age;
        this.x += this.vx * dt;
        this.y += this.vy * dt;
        this.a -= s * 3.9 * dt;
        const [x, y] = this.knot();
        for (const ribbon of this.ribbons) ribbon.tick(x, y, 140 * s);
        return;
      }
      if (m) {
        m.age += dt;
        const h = (
          this.type === "garuda"
            ? hitTime
            : this.type === "petir"
              ? [0.085, 0.2, 0.35, 0.55]
              : [0.125, 0.1, 0.15, 0.2]
        )[m.k];
        if (this.type === "garuda") {
          const end = h + [0.19, 0.3, 0.51, 0.78][m.k];
          const launch = clamp(m.age / (h - 0.047), 0, 1),
            recover = clamp((m.age - h) / (end - h), 0, 1);
          const q = smooth(launch),
            back = smooth(recover);

          const rise = Math.sin(Math.PI * q);
          let ax = 0,
            ay = 0;
          if (m.k === 0) {
            ax = 155 * q;
            ay = -11 * rise;
          }
          if (m.k === 1) {
            ax = 188 * q - 18 * rise;
            ay = 41 * rise;
          }
          if (m.k === 2) {
            ax = 183 * q - 52 * rise;
            ay = -109 * rise + 31 * q;
          }
          if (m.k === 3) {
            const up = smooth(clamp(launch / 0.55, 0, 1)),
              dive = smooth(clamp((launch - 0.58) / 0.42, 0, 1));
            ax = -36 * up + 225 * dive;
            ay = 39 * up - 28 * dive;
          }
          dx +=
            s *
            (ax * (1 - back) +
              Math.sin(2 * Math.PI * back) * [0, 4, 31, -12][m.k]);
          dy +=
            ay * (1 - back) + Math.sin(Math.PI * back) * [11, -43, 98, 60][m.k];
          force = (ax * (1 - back)) / 189;
          if (m.age >= end) this.action = null;
        } else if (this.type === "petir") {
          const frames = patterns[m.k];
          let j = 1;
          while (j < frames.length - 1 && frames[j][0] < m.age) j++;
          const a = frames[j - 1],
            b = frames[j],
            f = smooth(clamp((m.age - a[0]) / (b[0] - a[0]), 0, 1));
          force = (a[1] + (b[1] - a[1]) * f) / 210;
          dx += s * force * 210;
          dy += (a[2] + (b[2] - a[2]) * f) * (m.k === 0 ? this.turn : 1);
          if (m.age >= frames.at(-1)[0]) this.action = null;
        } else {
          const end = h + 0.21 + 0.059 * m.k;
          force =
            m.age < h
              ? smooth(m.age / h)
              : 1 - smooth(clamp((m.age - h) / (end - h), 0, 1));
          dx += s * [84, 189, 184, 205][m.k] * force;
          if (m.k === 0) dy += 25 * this.turn * force;
          if (m.k === 1) dy -= 18 * force;
          if (m.k === 2)
            dy +=
              120 * Math.sin(3.14 * clamp(m.age / 0.2, 0, 1)) -
              68 * Math.sin(3.14 * clamp((m.age - 0.2) / 0.24, 0, 1));
          if (m.k === 3)
            dy -=
              112 * Math.sin(3.14 * clamp(m.age / 0.18, 0, 1)) -
              76 * Math.sin(3.14 * clamp((m.age - 0.18) / 0.25, 0, 1));
          if (m.age >= end) this.action = null;
        }
        if (!m.fired && m.age + 1e-9 >= h) {
          m.fired = true;
        }
      }
      this.kick *= Math.exp(-dt * 6);
      dx -= s * this.kick * 49;
      dy -= this.kick * 24;
      const speed = 34;
      // A driven, damped chase for the body. No teleport when releasing a drag or retriggering.
      this.vx += ((dx - this.x) * speed * speed - 1.83 * speed * this.vx) * dt;
      this.vy += ((dy - this.y) * speed * speed - 1.83 * speed * this.vy) * dt;
      this.vx = clamp(this.vx, -2550, 2550);
      this.vy = clamp(this.vy, -1850, 1850);
      this.x += dt * this.vx;
      this.y += dt * this.vy;
      const pitch =
        this.type === "pari" && m
          ? s *
            (m.k === 0
              ? this.turn * 0.23 * force
              : m.k === 1
                ? -0.44 * force
                : m.k === 2
                  ? 0.48 * Math.sin(m.age * 17)
                  : -0.62 * Math.sin(m.age * 14))
          : 0;
      const target =
        pitch +
        clamp(this.vx / 4700, -0.26, 0.26) +
        0.07 * Math.sin(2.8 * t) * w +
        s * (0.12 * force - 0.21 * this.kick);
      this.va += (450 * (target - this.a) - 35 * this.va) * dt;
      this.a += this.va * dt;
      this.tug +=
        (clamp(Math.abs(this.vx) / 1250 + this.kick + 0.34 * force, 0, 1) -
          this.tug) *
        0.16;
      const [x, y] = this.knot();
      for (const ribbon of this.ribbons)
        ribbon.tick(
          x,
          y,
          w *
            (510 * Math.sin(3.1 * t) +
              295 * Math.cos(t * 4.7) +
              ribbon.side * 290 * Math.sin(5 * t)),
        );
    }
  }
  return { dt, Clock, Rig, Ribbon, hitTime, P };
})();
