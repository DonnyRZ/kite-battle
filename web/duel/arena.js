import { expression } from "./faces.js";
import { skin } from "./cosmetics.js";
export { skin } from "./cosmetics.js";
import { DuelRenderer } from "./renderer.js";
import { garudaEffects } from "./garuda.js";
import { petirEffects } from "./petir.js";
import { pariEffects } from "./pari.js";
import { makeHud } from "./hud.js";
import { ACTIONS } from "../../shared/combat.js";

const assets = [
  "arena",
  "players",
  "kites",
  "prints",
  "control-source",
  "fx",
  "pari",
  "water",
  "buttons",
  "crown",
];
let cache;
export function preloadDuel() {
  if (!cache)
    cache = Promise.all(
      assets.map(async (name) => {
        const img = new Image();
        img.src = new URL("./art/" + name + ".webp", import.meta.url).href;
        await img.decode();
        return [name, img];
      }),
    )
      .then(Object.fromEntries)
      .catch((err) => {
        cache = undefined;
        throw err;
      });
  return cache;
}
const kits = { garuda: garudaEffects, petir: petirEffects, pari: pariEffects };
export function createArena(canvas, art, players, mode, view) {
  const c = canvas.getContext("2d", { alpha: false });
  const scene = new DuelRenderer(art, players);
  const hud = makeHud(c, scene, players, mode);
  const fx = players.map((p, i) => {
    scene.rigs[i].texture = skin(art, p);
    return kits[p.kite](c, scene, i);
  });
  function effects(pass) {
    for (let i = 0; i < 2; i++) {
      c.save();
      // The lightning atlas faces left, other two face right.
      if ((players[i].kite === "petir") !== !!i) {
        c.translate(941, 0);
        c.scale(-1, 1);
      }
      fx[i][pass](view.snap?.sparks[i ? 1 - view.side : view.side] || 0);
      c.restore();
    }
  }
  scene.behind = () => effects("behind");
  scene.front = () => effects("front");
  let defeated = null,
    finishedAt = 0;
  return {
    end(loser) {
      defeated = loser;
      finishedAt = scene.t;
      const rig = scene.rigs[loser];
      rig.cutAt = scene.t;
      rig.cutX = rig.x + rig.dir * 38;
      rig.cutY = rig.y + 202;
    },
    advance(dt) {
      scene.advance(dt);
    },
    draw() {
      for (const r of scene.rigs) {
        r.mood = expression(view.phase, r.index, defeated);
        r.resultTime = defeated === null ? 0 : scene.t - finishedAt;
      }
      scene.draw(c);
      hud.draw(view);
    },
    note: hud.note,
    press: hud.press,
    trigger(e) {
      if ((e.side !== 0 && e.side !== 1) || defeated !== null) return;
      const index = Number(e.side !== view.side);
      if (e.kind === "hit") {
        scene.rigs[1 - index].kick = Math.min(1.5, 0.53 + e.damage / 85);
        fx[index].impact(ACTIONS.indexOf(e.action), e);
        hud.hit(index, e);
      } else {
        const k = ACTIONS.indexOf(e.kind);
        if (k < 0) return;
        scene.rigs[index].strike(k);
        fx[index].cast(k, e);
        if (k) hud.cast(index, k);
      }
    },
  };
}
