import test from "node:test";
import assert from "node:assert/strict";
import { expression } from "../web/duel/faces.js";
import { petirEffects } from "../web/duel/petir.js";

test("both players smile through the countdown and focus when play starts", () => {
  for (const slot of [0, 1]) {
    for (const phase of ["load", "waiting", "intro", "count"])
      assert.equal(expression(phase, slot, null), "smile");
    for (const phase of ["play", "paused", "checking"])
      assert.equal(expression(phase, slot, null), "serious");
  }
});

test("result expressions follow the winning and losing slots", () => {
  for (const slot of [0, 1]) {
    assert.equal(expression("end", slot, slot), "sad");
    assert.equal(expression("end", slot, 1 - slot), "happy");
  }
});

test("Mahkota Guntur belongs to the casting Petir and expires independently", (t) => {
  // Record the actual sprite blit. The test does not need to rasterize the
  // surrounding lightning paths or gradients.
  const savedPath = globalThis.Path2D;
  globalThis.Path2D = class {
    moveTo() {}
    lineTo() {}
    closePath() {}
  };
  t.after(() => {
    if (savedPath) globalThis.Path2D = savedPath;
    else delete globalThis.Path2D;
  });
  const crown = {},
    calls = [];
  const ctx = {
    globalAlpha: 1,
    save() {},
    restore() {},
    fill() {},
    fillRect() {},
    rotate() {},
    scale() {},
    translate() {},
    createRadialGradient() {
      return { addColorStop() {} };
    },
    drawImage(img, x, y, width) {
      assert.equal(img, crown);
      calls.push(x + width / 2);
    },
  };
  const scene = {
    art: { crown },
    t: 0,
    rigs: [
      { x: 252, y: 650 },
      { x: 685, y: 659 },
    ],
  };
  const fx = [0, 1].map((i) => petirEffects(ctx, scene, i));
  function check(i, expected) {
    calls.length = 0;
    fx[i].front(0);
    assert.equal(calls.length, expected ? 1 : 0);
    if (expected) {
      // Petir is authored facing left. The arena mirrors it for slot 0.
      const screenX = i === 0 ? 941 - calls[0] : calls[0];
      assert.ok(i === 0 ? screenX < 941 / 2 : screenX > 941 / 2);
    }
  }
  fx[0].cast(3, {});
  fx[1].cast(1, {});
  scene.t = 0.44;
  check(0, true);
  check(1, false);
  fx[1].cast(3, {});
  scene.t = 0.9;
  scene.rigs[0].x = 451;
  scene.rigs[1].x = 495;
  check(0, true);
  check(1, true);
  scene.t = 1.35;
  check(0, false);
  check(1, true);
  scene.t = 1.8;
  check(0, false);
  check(1, false);
  fx[1].cast(2, {});
  scene.t = 1.98;
  check(1, false);
});
