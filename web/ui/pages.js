import {
  catalog,
  maxUpgrade,
  nextXp,
  upgradeCost,
} from "../shared/progression.js";
import { page, kites, icon, thumb, btn, esc, number } from "./kit.js";
import qr from "../vendor/qr.js";
const stats = {
  attack: ["Serangan", "swords", "+2% kekuatan tap"],
  defense: ["Pertahanan", "shield", "−1% dampak serangan"],
  charge: ["Energi", "zap", "+2% pengisian energi"],
};
const slotTitle = { trail: "Jejak", skin: "Warna" };
const future = (label) =>
  btn("soon", label + " • Coming Soon", "plain", "lock");
export function collection(p, chosen = p.kite) {
  const info = kites[chosen];
  const gear = ["skin", "trail"]
    .map(
      (slot) =>
        `<h3>${slotTitle[slot]}</h3><div class="row">${[
          { id: "asli", name: "Asli" },
          ...catalog.filter((i) => i.slot === slot),
        ]
          .map((i) => {
            const owned = i.id === "asli" || p.owned.includes(i.id);
            return btn(
              owned ? `equip:${slot}:${i.id}` : "shop",
              i.name,
              p[slot] === i.id ? "green" : "ice",
              !owned ? "lock" : p[slot] === i.id ? "check" : "",
            );
          })
          .join("")}</div>`,
    )
    .join("");
  return page(
    "Koleksi",
    p,
    `<div class="spot">${thumb(chosen, p.skin)}<h2>${info.name}</h2></div>
 <div class="row roster">${Object.entries(kites)
   .map(
     ([id, k]) =>
       `<button class="tile ${id === chosen ? "selected" : ""}" data-action="choose:${id}">${thumb(id, p.skin)}${k.name}</button>`,
   )
   .join("")}</div>
 <article><h3>${icon("sparkles")} ${info.perk}</h3><p>${info.hint}</p>
 ${btn("equip:kite:" + chosen, p.kite === chosen ? "Dipakai" : "Pakai " + info.name, p.kite === chosen ? "green" : "gold", p.kite === chosen ? "check" : "play")}</article>
 <article>${gear}</article>${future("Layangan baru")}`,
  );
}
export function shop(p) {
  return page(
    "Shop",
    p,
    `<div class="shophead">${icon("shopping-bag")}<div><h2>Gaya terbang</h2>Gunakan KP dari hasil duel.</div></div>
 <div class="grid">${catalog
   .map((i) => {
     const has = p.owned.includes(i.id),
       active = p[i.slot] === i.id;
     return `<article><div class="sample ${i.id}">${thumb(p.kite, i.slot === "skin" ? i.id : p.skin)}</div><h3>${slotTitle[i.slot]} ${i.name}</h3>
 ${btn(has ? `equip:${i.slot}:${i.id}` : "buy:" + i.id, has ? (active ? "Dipakai" : "Pakai") : i.price + " KP", has ? (active ? "green" : "") : "gold", active ? "check" : has ? "" : "shopping-bag")}</article>`;
   })
   .join(
     "",
   )}</div><p class="note">Warna dan jejak berlaku untuk semua layangan. Kekuatan tetap sama.</p>${future("Top up KP")}`,
  );
}
export function profile(p) {
  return page(
    "Profil",
    p,
    `<div class="spot"><div class="avatar a${p.avatar}"></div><h2>${esc(p.name)}</h2></div>
 <article>${level(p)}${btn("edit", "Ubah profil", "", "pencil")}</article>
 <article><h3>Catatan duel</h3>
 ${[
   ["Lawan Bot", p.botWins, p.botLosses],
   ["Cari Lawan", p.wins, p.losses],
 ]
   .map(
     ([s, w, l]) => `<p class="split"><b>${s}</b>${w} menang • ${l} kalah</p>`,
   )
   .join("")}
 <div class="split">Rating <b>${number(p.rating)}</b></div>${btn("ranking", "Peringkat", "gold", "trophy")}</article>
 ${btn("sync", "Simpanan akun", "", "cloud-check")}${btn("logout", "Keluar akun", "plain", "log-out")}`,
  );
}
export const level = (p) =>
  `<div class="split">Level ${p.level}<b>${p.level === 30 ? "MAKS" : p.xp + " / " + nextXp(p.level) + " XP"}</b></div><progress max="${nextXp(p.level)}" value="${p.level === 30 ? nextXp(p.level) : p.xp}"></progress>`;
export function upgrade(p) {
  return page(
    "Upgrade",
    p,
    `<article>${level(p)}Atribut berlaku untuk ketiga layangan.</article>
 ${Object.entries(stats)
   .map(([id, [name, symbol, desc]]) => {
     const value = p.upgrades[id],
       cost = upgradeCost(p, id),
       locked = value >= maxUpgrade(p.level);
     return `<article><h3>${icon(symbol)} ${name}<b>${value}/10</b></h3><div class="blocks">${Array.from({ length: 10 }, (_, i) => `<i class="${i < value ? "on" : ""}"></i>`).join("")}</div>
 <p>${desc} per tingkat</p>${btn("upgrade:" + id, !cost ? "Maksimum" : locked ? "Terbuka di level " + (3 * value + 1) : "Naikkan • " + cost + " KP", locked ? "ice" : "gold", locked ? "lock" : "arrow-up")}</article>`;
   })
   .join("")}`,
  );
}
export function online(p) {
  return page(
    "Online 1v1",
    p,
    `<div class="spot">${thumb(p.kite, p.skin)}<h2>${kites[p.kite].name}</h2></div>
 <article><h3>${icon("users")} Tantang Teman</h3><p>Bagikan kode, tautan, atau QR. Kekuatan setara, tanpa hadiah atau perubahan rating.</p>
 ${btn("create", "Buat ruang", "green", "user-plus")}${btn("join", "Masukkan kode", "", "qr-code")}</article>
 <article><h3>${icon("crosshair")} Cari Lawan</h3><p>Selisih maksimal 3 level. Duel ini memengaruhi rating.</p>${btn("queue", "Cari lawan", "gold", "swords")}</article>${btn("ranking", "Peringkat", "plain", "trophy")}`,
    "modes",
  );
}
export const shareUrl = (code) =>
  "https://kite-battle.my.id/?join=" + encodeURIComponent(code);
export function room(p, code) {
  const image = qr(0, "M");
  image.addData(shareUrl(code));
  image.make();
  return page(
    "Ruang",
    p,
    `<article class="center"><h3>Pindai untuk bergabung</h3><div class="qr">${image.createSvgTag({ scalable: true, margin: 12 })}</div>
 <strong class="code">${esc(code)}</strong><p id="expires"></p>
 ${btn("share", "Bagikan undangan", "green", "share-2")}${btn("copy", "Salin tautan", "", "copy")}</article>
 <h2>Menunggu teman…</h2>${btn("cancel", "Tutup ruang", "plain")}`,
    "cancel",
  );
}
export function waiting(p, title, detail) {
  return page(
    "Arena",
    p,
    `<div class="center wait"><div class="spot">${thumb(p.kite, p.skin)}</div><h2>${title}</h2><p class="note">${detail}</p>${btn("cancel", "Batal", "plain")}</div>`,
    "cancel",
  );
}
export function ranking(p, players) {
  return page(
    "Peringkat",
    p,
    `<div class="shophead">${icon("trophy")}<div><h2>Top 100</h2>Rating kamu • ${number(p.rating)}</div></div>
 <article>${players.map((user, i) => `<div class="rank ${user.id === p.id ? "mine" : ""}"><b>${i + 1}</b>${thumb(user.kite, user.skin)}<span>${esc(user.name)}</span><b>${number(user.rating)}</b></div>`).join("") || "<p>Belum ada hasil. Selesaikan satu duel lewat Cari Lawan untuk masuk peringkat.</p>"}</article>${future("Liga musiman")}`,
  );
}
export function result(p, outcome) {
  const { win, mode, reward, reason, winner } = outcome;
  const label = winner == null ? "Dibatalkan" : win ? "Menang!" : "Kalah";
  return page(
    "Hasil",
    p,
    `<div class="spot podium">${win ? icon("trophy") : ""}${thumb(p.kite, p.skin)}<h2>${label}</h2></div>
 <article class="center"><h3>${reason === "surrender" ? (win ? "Lawan menyerah" : "Kamu menyerah") : reason === "disconnect" ? "Koneksi terputus" : winner == null ? "Pertandingan dibatalkan" : win ? "Benang lawan putus!" : "Benangmu putus"}</h3>
 <p>${mode === "friend" ? "Duel teman tidak memengaruhi progres." : `+${reward.kp} KP　+${reward.xp} XP ${reward.rating ? `　${reward.rating > 0 ? "+" : ""}${reward.rating} rating` : ""}`}</p>${level(p)}</article>
 ${winner != null ? btn(mode === "bot" ? "bot" : "rematch", "Tanding ulang", "green", "repeat-2") : ""}
 ${btn("modes", "Pilih battle", "", "swords")}${btn("home", "Beranda", "plain", "house")}`,
  );
}
