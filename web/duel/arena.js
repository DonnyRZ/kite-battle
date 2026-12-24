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
const angles = {
  garuda: { senja: 35, embun: 205 },
  petir: { senja: 120, embun: -65 },
  pari: { senja: 175, embun: -26 },
};
export function skinFilter(profile = {}) {
  const angle = angles[profile.kite]?.[profile.skin];
  return typeof angle === "number" ? "hue-rotate(" + angle + "deg)" : "none";
}
export function skin(art, profile) {
  const filter = skinFilter(profile);
  if (filter === "none") return art;
  const slot = profile.kite === "pari" ? "pari" : "kites",
    img = art[slot];
  const sheet = document.createElement("canvas");
  sheet.width = img.width;
  sheet.height = img.height;
  const ctx = sheet.getContext("2d");
  ctx.filter = filter;
  ctx.drawImage(img, 0, 0);
  return { ...art, [slot]: sheet };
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
  return {
    end(loser) {
      const rig = scene.rigs[loser];
      rig.cutAt = scene.t;
      rig.cutX = rig.x + rig.dir * 38;
      rig.cutY = rig.y + 202;
    },
    advance(dt) {
      scene.advance(dt);
    },
    draw() {
      scene.draw(c);
      hud.draw(view);
    },
    note: hud.note,
    press: hud.press,
    trigger(e) {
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
        if (!index) hud.cast(k);
      }
    },
  };
}
