import { preloadDuel } from "../duel/arena.js";
import { DuelRenderer } from "../duel/renderer.js";
import { skin, trail } from "../duel/cosmetics.js";
import { catalog } from "../shared/progression.js";
import { btn, icon, number, page, thumb } from "./kit.js";

const backdrops = { senja: 0, embun: 1, rasi: 2, emas: 0, es: 2, kunang: 1 };
const product = (p, i) => ({ ...p, [i.slot]: i.id });

export function shop(p, selected = catalog[0].id) {
  const current = catalog.find((i) => i.id === selected) ?? catalog[0];
  const { slot } = current;
  const preview = product(p, current);
  const list = catalog
    .filter((i) => i.slot === slot)
    .map((i) => {
      const owned = p.owned.includes(i.id),
        active = p[slot] === i.id;
      const loadout = product(p, i);
      return `<article class="product ${current === i ? "chosen" : ""}">
    <button class="try" aria-pressed="${current === i}" aria-label="Lihat ${i.name}" data-action="preview:${i.id}">${thumb(p.kite, loadout.skin, slot === "trail" ? i.id : "asli")}<b>${i.name}</b></button>
    ${btn(owned ? `equip:${slot}:${i.id}` : "buy:" + i.id, owned ? (active ? "Dipakai" : "Pakai") : number(i.price) + " KP", owned ? (active ? "green" : "") : "gold", active ? "check" : owned ? "" : "shopping-bag")}
   </article>`;
    })
    .join("");
  return page(
    "Shop",
    p,
    `<div class="shop-page">
 <section class="hero-art" style="background-position:50% ${backdrops[current.id] * 50}%">
 <canvas data-preview data-kite="${p.kite}" data-skin="${preview.skin}" data-trail="${preview.trail}" aria-label="Pratinjau ${current.name}"></canvas>
 <h2>${current.name}</h2></section>
 <div class="segments">${btn("preview:senja", "Motif", slot === "skin" ? "gold" : "", "palette")}${btn("preview:emas", "Jejak", slot === "trail" ? "gold" : "", "sparkles")}</div>
 ${list}
 <p class="note">${icon("sparkles")} Kosmetik tidak mengubah kekuatan.</p>
 ${btn("soon", "Top up KP • Coming Soon", "plain", "lock")}
 </div>`,
  );
}

// The shop and inventory use the same textures and particle system as a live duel.
function drawPreview(canvas, art) {
  const { kite, skin: style, trail: effect } = canvas.dataset;
  const hero = canvas.hasAttribute("data-preview");
  const profile = { kite, skin: style, trail: effect };
  const rig = { index: 0, dir: 1, profile, type: kite };
  const texture = skin(art, profile);
  const c = canvas.getContext("2d");
  canvas.width = hero ? 840 : canvas.closest(".rank") ? 104 : 396;
  canvas.height = hero ? 420 : Math.round(canvas.width / 1.27);
  const hasTrail = effect && effect !== "asli";
  const zoom = hero ? 1.41 : canvas.width / (hasTrail ? 472 : 370);
  const frame = (t) => {
    c.clearRect(0, 0, canvas.width, canvas.height);
    c.save();
    c.translate(
      canvas.width * (hasTrail ? 0.59 : 0.5),
      canvas.height * (hero ? 0.43 : 0.51),
    );
    c.scale(zoom, zoom);
    const pose = {
      x: hero ? 15 * Math.sin(t * 1.7) : 0,
      y: hero ? 6 * Math.sin(t * 2) : 0,
      a: hero ? 0.1 * Math.sin(t * 1.4) : 0,
    };
    if (hasTrail) trail(c, rig, pose, t);
    DuelRenderer.layers.kite(c, texture, rig, pose);
    c.restore();
  };
  frame(1);
  return frame;
}
export function mountPreviews(root) {
  const nodes = root.querySelectorAll("canvas[data-kite]");
  if (!nodes.length) return;
  let disposed = false,
    raf;
  preloadDuel()
    .then((art) => {
      if (disposed) return;
      for (const node of nodes) {
        const draw = drawPreview(node, art);
        if (
          !node.hasAttribute("data-preview") ||
          matchMedia("(prefers-reduced-motion: reduce)").matches
        )
          continue;
        const frame = (ms) => {
          if (disposed) return;
          draw(ms / 1000);
          raf = requestAnimationFrame(frame);
        };
        raf = requestAnimationFrame(frame);
      }
    })
    .catch(() => {
      if (!disposed)
        for (const node of nodes)
          node.replaceWith(document.createTextNode("Gagal memuat pratinjau"));
    });
  return () => {
    disposed = true;
    cancelAnimationFrame(raf);
  };
}
