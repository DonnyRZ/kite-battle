// Canvas renderer, independent from combat rules. The art atlas is sampled in local coordinates.
import { face } from "./faces.js";
import { trail } from "./cosmetics.js";
import { KitePhysics } from "./physics.js";
export const DuelRenderer = (() => {
  const { sin, cos, PI, hypot, abs, max, min } = Math;
  const mix = (a, b, u) => a + (b - a) * u;
  const spriteMask = [
    new Path2D("M0 0H768V582H477Q451 608 415 581H0Z"),
    new Path2D("M768 0H1536V587H1090Q1052 611 1018 582H768Z"),
  ];
  const arms = [
    "M509 431L531 376L540 308H671V450L580 467L558 455L538 441Z",
    "M847 312H967L1013 417L967 451L948 473L865 459Z",
  ].map((s) => new Path2D(s));
  const rigInfo = [
    {
      x: 175,
      hip: 379,
      h: 664,
      shoulder: [538, 440],
      hand: [583, 354],
      size: 0.423,
      foot: 985,
    },
    {
      x: 773,
      hip: 1165,
      h: 666,
      shoulder: [971, 440],
      hand: [917, 367],
      size: 0.44,
      foot: 974,
    },
  ];
  function pose(r, u) {
    const o = {};
    for (const k of ["x", "y", "a", "kick", "tug"])
      o[k] = mix(r.prev[k], r[k], u);
    return o;
  }
  function player(c, img, r, o, t, draw) {
    const i = r.index,
      s = r.dir,
      m = rigInfo[i],
      x = m.x,
      y = 1375 - (m.foot - m.h) * m.size;
    c.save();
    c.translate(x, y);
    c.scale(m.size, m.size);
    c.translate(-m.hip, -m.h);
    const body = (clip, invert = false) => {
      c.save();
      const mask = new Path2D();
      if (invert) mask.rect(i * 768, 0, 768, 1024);
      mask.addPath(clip);
      c.clip(mask, "evenodd");
      c.drawImage(img, i * 768, 0, 768, 1024, i * 768, 0, 768, 1024);
      c.restore();
    };
    if (draw) {
      const lower = new Path2D();
      lower.rect(i * 768, 619, 768, 405);
      body(lower);
    }
    c.translate(m.hip, m.h);
    const celebrate = r.mood === "happy",
      downcast = r.mood === "sad";
    const settle = 1 - Math.exp(-8 * (r.resultTime || 0));
    // Torso pivots about the hips. Keep the feet and the string attachment fixed.
    const lean = celebrate
      ? -0.07 * settle - 0.045 * Math.sin(13 * r.resultTime)
      : downcast
        ? 0.16 * settle
        : 0;
    c.rotate(s * (lean - 0.054 * o.tug + 0.008 * sin(4 * t + i)));
    c.translate(-m.hip, -m.h);
    if (draw) {
      c.save();
      c.beginPath();
      c.rect(768 * i, 0, 768, 660);
      c.clip();
      body(arms[i], true);
      face(c, i, r.mood || "smile");
      c.restore();
    }
    c.translate(...m.shoulder);
    const pull = celebrate ? -0.12 * settle : downcast ? 0.065 * settle : 0;
    c.rotate(s * (pull - 0.24 * o.tug + 0.024 * sin(4 * t + i)));
    c.translate(-m.shoulder[0], -m.shoulder[1]);
    if (draw) body(arms[i]);
    const hand = c
      .getTransform()
      .transformPoint({ x: m.hand[0], y: m.hand[1] });
    c.restore();
    return c.getTransform().inverse().transformPoint(hand);
  }
  function pilot(c, img, r, o, t, draw) {
    const slot =
      r.profile.avatar === 1 ? 1 : r.profile.avatar === 0 ? 0 : r.index;
    if (slot === r.index) return player(c, img, r, o, t, draw);
    const mirror = rigInfo[slot].x + rigInfo[r.index].x;
    c.save();
    c.translate(mirror, 0);
    c.scale(-1, 1);
    const hand = player(
      c,
      img,
      { index: slot, dir: -r.dir, mood: r.mood, resultTime: r.resultTime },
      o,
      t,
      draw,
    );
    c.restore();
    return { x: mirror - hand.x, y: hand.y };
  }
  function string(c, r, o, p, t, u) {
    const n = r.ribbons[0].nodes[0],
      bx = mix(n.oldX, n.x, u),
      by = mix(n.oldY, n.y, u);
    const slack = (1 - o.tug) * r.dir * (105 + 24 * sin(t * 3));
    if (r.cutAt !== null) {
      const f = min(1, (t - r.cutAt) / 0.52),
        xx = mix(r.cutX, p.x, f),
        yy = mix(r.cutY, p.y + 130, f);
      c.beginPath();
      c.moveTo(p.x, p.y);
      c.quadraticCurveTo(p.x + 55 * r.dir, p.y - 43, xx, yy);
      c.moveTo(bx, by);
      c.quadraticCurveTo(bx + 28 * r.dir, by + 60, bx - 18 * r.dir, by + 82);
      c.lineWidth = 5;
      c.strokeStyle = "#482610ab";
      c.stroke();
      c.lineWidth = 3;
      c.strokeStyle = "#fff";
      c.stroke();
      glint(c, r.cutX, r.cutY, 37 * (1 - f), "#fff695");
      return;
    }
    c.beginPath();
    c.moveTo(p.x, p.y);
    c.bezierCurveTo(
      mix(p.x, bx, 0.3) + slack,
      p.y - 90,
      bx + slack * 0.84,
      by + 110,
      bx,
      by,
    );
    c.lineWidth = 6;
    c.strokeStyle = "#672a1799";
    c.stroke();
    c.lineWidth = 3.6;
    c.strokeStyle = "#fffeeb";
    c.stroke();
  }
  function silk(c, r, type, u, t) {
    const i = type === "petir";
    const pts = r.nodes.map((p) => [mix(p.oldX, p.x, u), mix(p.oldY, p.y, u)]);
    const L = pts.length - 1;
    // Cross sections follow the simulated centreline. Highlights only affect appearance.
    const verts = pts.map(([x, y], j) => {
      let a = pts[max(0, j - 1)],
        b = pts[min(L, j + 1)],
        dx = b[0] - a[0],
        dy = b[1] - a[1],
        len = hypot(dx, dy) || 1;
      let f = j / L,
        w =
          (i ? 18 : 15) *
          (0.73 + 0.27 * cos(f * 12 - 4 * t + r.side)) *
          (j === L ? 0.09 : j === 0 ? 0.5 : 1);
      return [x, y, (dy / len) * w, (-dx / len) * w];
    });
    function band(a, b, fill, stroke) {
      const p = new Path2D();
      for (const [side, rev] of [
        [a, false],
        [b, true],
      ]) {
        const pt = (j) => {
          let [x, y, n, m] = verts[rev ? L - j : j];
          return [x + n * side, y + m * side];
        };
        let q = pt(0);
        if (rev) p.lineTo(...q);
        else p.moveTo(...q);
        for (let j = 1; j < L; j++) {
          let a = pt(j),
            b = pt(j + 1);
          p.quadraticCurveTo(...a, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
        }
        p.lineTo(...pt(L));
      }
      p.closePath();
      c.fillStyle = fill;
      c.fill(p);
      if (stroke) {
        c.lineWidth = 3.6;
        c.strokeStyle = "#130d21";
        c.stroke(p);
      }
    }
    band(-1, 1, i ? "#301749" : "#f52d38");
    if (type === "pari") {
      band(-1, 1, "#0434cc");
      band(-1, 0.03, "#16d3e0");
      band(-0.35, -0.07, "#fcffff");
      band(-1, -0.65, "#04e7ee");
      band(0.7, 1, "#ffda4d");
    } else if (!i) {
      band(-1, 0.03, "#fffdfc");
      band(-1, -0.65, "#ced4ee");
      band(0.7, 1, "#a50c2a");
    } else {
      for (let j = 0; j < L; j += 4) {
        const p = new Path2D(),
          pt = (k, s) => {
            let [x, y, n, m] = verts[min(k, L)];
            return [x + n * s, y + m * s];
          };
        p.moveTo(...pt(j, -1));
        p.quadraticCurveTo(...pt(j + 1, 0), ...pt(j + 1, 1));
        p.lineTo(...pt(j + 2, 1));
        p.lineTo(...pt(j + 3, 1));
        p.quadraticCurveTo(...pt(j + 2, 0), ...pt(j + 2, -1));
        p.lineTo(...pt(j + 1, -1));
        p.closePath();
        c.fillStyle = "#c2fa2d";
        c.fill(p);
      }
    }
    band(-0.52, -0.3, "#ffffff66");
    band(-1, 1, "#0000", true);
  }
  function kite(c, art, r, o) {
    const i = Number(r.type === "petir"),
      img = r.type === "pari" ? art.pari : art.kites;
    c.save();
    c.translate(o.x, o.y);
    c.rotate(o.a);
    if ((i === 1) !== !!r.index && r.type !== "pari") c.scale(-1, 1);
    if (r.type === "pari") {
      c.scale(0.25, 0.25);
      c.drawImage(img, -768, -470);
      c.restore();
      return;
    }
    c.scale(0.45, 0.45);
    c.translate(i ? -1139 : -397, -345);
    c.clip(spriteMask[i]);
    c.drawImage(img, 768 * i, 0, 768, 606, 768 * i, 0, 768, 606);
    c.restore();
  }
  function glint(c, x, y, r, col) {
    c.save();
    c.translate(x, y);
    c.scale(r, r);
    c.fillStyle = col;
    c.fill(
      new Path2D(
        "M0 -1Q.06 -.05 .8 0Q.06 .05 0 1Q-.06 .05 -.8 0Q-.06 -.05 0 -1",
      ),
    );
    c.restore();
  }
  function air(c, r, o, t) {
    c.save();
    c.translate(o.x, o.y);
    c.globalAlpha = 0.6 + 0.4 * o.tug;
    c.rotate(o.a);
    c.scale(r.dir, 1);
    for (let i = 0; i < 3; i++) {
      c.save();
      c.translate(-155 - i * 16, 20 + i * 24);
      c.rotate(-0.42);
      c.scale(1 + o.tug * 0.7, 1);
      c.fillStyle =
        { emas: "#ffdf36", es: "#71fff7" }[r.profile.trail] || "#f5ffff";
      c.fill(new Path2D("M0 0 Q-75 3 -93 42 Q-89 12 0 0"));
      c.restore();
    }
    c.restore();
  }
  class Scene {
    constructor(art, players) {
      this.art = art;
      this.rigs = players.map((p, i) => new KitePhysics.Rig(i, p));
      this.t = 0;
      this.clock = new KitePhysics.Clock();
    }
    advance(elapsed) {
      this.u = this.clock.advance(elapsed, () => {
        this.t += KitePhysics.dt;
        for (const r of this.rigs) r.step();
      });
    }
    draw(c) {
      const { art, t, rigs, u = 1 } = this;
      c.save();
      c.lineJoin = "round";
      c.lineCap = "round";
      c.drawImage(art.arena, 0, 0, 941, 1672);
      if (rigs[0].wind)
        for (let i = 0; i < 10; i++) {
          let x = ((i * 147 + t * 86) % 1100) - 80,
            y = 445 + ((i * 143) % 564) + 28 * sin(2 * t + 3 * i);
          c.save();
          c.translate(x, y);
          c.rotate(t * 2 + i);
          c.scale(0.5 + abs(cos(t * 2 + i)) * 0.65, 0.66);
          c.fillStyle = "#76c815";
          c.fill(new Path2D("M-24 0Q-10 -23 24 0Q-14 11 -24 0"));
          c.fillStyle = "#ddf842";
          c.fill(new Path2D("M-24 0Q-10 -23 24 0Q-9 -12 -24 0"));
          c.restore();
        }
      this.behind?.(c);
      const poses = rigs.map((r) => pose(r, u));
      // After the string snaps, let the kite fall behind the players rather
      // than across their faces. Keep the live kite on its normal layer.
      for (const r of rigs) {
        if (r.cutAt === null) continue;
        for (const ribbon of r.ribbons) silk(c, ribbon, r.type, u, t);
        kite(c, r.texture || art, r, poses[r.index]);
      }
      for (let r of rigs) {
        const i = r.index,
          o = poses[i],
          m = rigInfo[i];
        c.fillStyle = "#33590c66";
        c.beginPath();
        c.ellipse(m.x - 30 * r.dir, 1363, 137, 20, 0, 0, PI * 2);
        c.fill();
        string(c, r, o, pilot(c, art.players, r, o, t, false), t, u);
        pilot(c, art.players, r, o, t, true);
      }
      for (let r of rigs) {
        if (r.cutAt !== null) continue;
        const o = poses[r.index];
        for (const ribbon of r.ribbons) silk(c, ribbon, r.type, u, t);
        air(c, r, o, t);
        trail(c, r, o, t);
        kite(c, r.texture || art, r, o);
      }
      this.front?.(c);
      c.restore();
    }
  }
  Scene.layers = { player, silk, kite, glint };
  return Scene;
})();
