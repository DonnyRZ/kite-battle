import { paths } from "./icons.js";
export const $ = (selector) => document.querySelector(selector);
export const screen = $("#screen"),
  dialog = $("dialog");
export const esc = (v) =>
  String(v).replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
export const number = (n) => n.toLocaleString("id-ID");
export const icon = (name) =>
  `<svg aria-hidden="true" class="glyph" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">${paths[name]}</svg>`;
export const btn = (act, label, kind = "", symbol = "") =>
  `<button type="button" data-action="${act}" class="btn ${kind}">${symbol ? icon(symbol) : ""}${label}</button>`;
export const small = (act, symbol, name) =>
  `<button type="button" aria-label="${name}" class="btn small" data-action="${act}">${icon(symbol)}</button>`;
let toastTimer;
export function toast(message) {
  const out = $("output");
  out.textContent = message;
  out.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (out.hidden = true), 3200);
}
export function modal(title, body, close = "close") {
  dialog.innerHTML = `<div class="head"><h2 id="caption">${title}</h2>${small(close, "x", "Tutup")}</div><div class="content">${body}</div>`;
  dialog.dataset.close = close;
  if (!dialog.open) dialog.showModal();
}
export const kites = {
  garuda: {
    name: "Garuda",
    perk: "Bulu Emas",
    hint: "Saat bulu emas menyala, segera pakai skill untuk bonus serangan.",
  },
  petir: {
    name: "Petir",
    perk: "Arus Berantai",
    hint: "Gunakan dua skill berbeda berturut-turut. Tiga tap berikutnya jadi lebih kuat.",
  },
  pari: {
    name: "Pari Laut",
    perk: "Ombak Susulan",
    hint: "Skill 2 dan Ultimate mengirim gelombang susulan. Saat tertinggal, ombak datang lebih cepat.",
  },
};
export const thumb = (type, skin = "asli", trail = "asli") =>
  skin === "asli" && trail === "asli"
    ? `<span role="img" aria-label="${kites[type].name}" class="kite ${type}"></span>`
    : `<canvas class="kite" role="img" aria-label="${kites[type].name}" data-kite="${type}" data-skin="${skin}" data-trail="${trail}"></canvas>`;
export function money(p) {
  return `<button class="wallet" data-action="topup"><i></i><b id="balance">${number(p.kp)} KP</b>${icon("plus")}</button>`;
}
export function page(title, p, body, back = "home") {
  return `<div class="page"><header>${small(back, "chevron-left", "Kembali")}<h1>${title}</h1>${money(p)}</header><div class="scroll">${body}</div></div>`;
}
// Only control artwork is sampled. The playfield underneath has its own animation loop.
function sprite(view, shape, src = "home") {
  const [w, h] = src === "home" ? [916, 1717] : [941, 1672];
  return `<svg aria-hidden="true" viewBox="${view}" preserveAspectRatio="none"><image href="/art/${src}.webp" width="${w}" height="${h}" style="clip-path:path('${shape}')"/></svg>`;
}
export const logo = () =>
  `<div class="logo">${sprite("20 12 492 262", "M24 150L20 120L45 113L55 114L85 94L57 74L112 12L175 43L206 37L239 41L316 32L386 37L395 43L451 25L480 94L444 111L462 132L490 119L512 149L492 184L483 184Q506 245 438 250L396 245Q353 290 257 249L206 272L174 245L124 250Q75 288 27 247L29 206L57 180L26 179Z")}</div>`;
function control(action, title, view, path, src) {
  return `<button aria-label="${title}" class="art ${action}" data-action="${action}">${sprite(view, path, src)}</button>`;
}
export function home(p) {
  return `<canvas id="sky"></canvas>${logo()}<div class="hud">${money(p)}${small("menu", "menu", "Menu")}</div>
 <button class="status" data-action="sync"></button>
 ${control("shop", "Shop", "520 916 386 179", "M529 1001Q544 966 600 966H816L827 918L860 921L857 937L883 925L904 964L878 988Q927 1083 830 1090H575Q515 1088 529 1001Z")}
 ${control("modes", "Play Battle", "288 1088 616 277", "M290 1245Q291 1145 386 1141H461L483 1128L481 1106L551 1091L570 1110L579 1143L595 1105L673 1124L674 1141H807Q904 1144 901 1245Q902 1350 798 1354H396Q291 1351 290 1245Z")}
 <nav>${[
   ["collection", "Koleksi", 15, 295],
   ["upgrade", "Upgrade", 316, 286],
   ["profile", "Profil", 604, 296],
 ]
   .map(([a, l, x, w]) =>
     control(
       a,
       l,
       `${x} 1402 ${w} 260`,
       `M${x + 3} 1470q0 -65 70 -65h${w - 145}q70 0 70 65v119q0 69 -70 69h-${w - 145}q-70 0 -70 -69Z`,
     ),
   )
   .join("")}</nav>`;
}
export function modes(p) {
  const choice = (id, title, y, h) =>
    control(
      id,
      title,
      `16 ${y} 908 ${h}`,
      `M18 ${y + 95}q0 -95 95 -95h714q95 0 95 95v${h - 190}q0 95 -95 95h-714q-95 0 -95 -95Z`,
      "modes",
    );
  return page(
    "Pilih Battle",
    p,
    `<div class="choices">${choice("bot", "Lawan Bot", 612, 506)}<b>Duel berhadiah atau latihan bebas</b>${choice("online", "Online 1v1", 1132, 481)}<b>Tantang teman atau cari lawan</b><button class="loadout" data-action="collection">${thumb(p.kite, p.skin)}<div><h3>${kites[p.kite].name}</h3>${kites[p.kite].perk}</div>${icon("chevron-right")}</button>${btn("help", "Cara bermain", "plain", "circle-help")}</div>`,
  );
}
