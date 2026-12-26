import { mascot } from "./bot-mascot.js";
import { btn, esc, icon, kites, number, page, thumb } from "./kit.js";
import {
  botRemaining,
  botReward,
  BOT_DAILY_KP,
} from "../shared/progression.js";

const tiers = {
  easy: ["Mudah", "Rentetan pendek, banyak jeda."],
  normal: ["Normal", "Ritme berubah, skill mulai bervariasi."],
  hard: ["Sulit", "Tap lebih rapat, jeda lebih singkat."],
  expert: ["Ahli", "Serangan cepat dan respons taktis."],
};
export function initialSetup(player) {
  return {
    training: false,
    difficulty: "normal",
    opponent: player.kite === "garuda" ? "petir" : "garuda",
  };
}
export function botOpponent(p, setup) {
  return {
    ...p,
    id: "bot",
    name: "Bot",
    avatar: 1 - p.avatar,
    kite: setup.opponent,
    skin: "asli",
    trail: "asli",
  };
}
const badge = `<span class="picked">${icon("check")}</span>`;
function tierButton(id, selected) {
  return `<button data-action="tier:${id}" aria-pressed="${selected}" class="btn tier ${id}">${mascot(id)}<span>${tiers[id][0]}</span>${selected ? badge : ""}</button>`;
}
function challenger(id, selected) {
  return `<button class="btn rival" data-action="rival:${id}" aria-pressed="${selected}">${thumb(id)}${kites[id].name}${selected ? badge : ""}</button>`;
}
export function botSetup(p, { training, difficulty, opponent }) {
  const reward = botReward(difficulty, true, p);
  const left = botRemaining(p);
  const payout = [
    reward.kp ? "Menang +" + reward.kp + " KP" : "Kuota KP habis",
    reward.xp ? "+" + reward.xp + " XP" : "Kuota XP habis",
  ].join(" · ");
  return page(
    "Lawan Bot",
    p,
    `<div class="setup">
 <div class="segments">
 ${btn("practice:off", "Duel Bot", training ? "" : "gold")}
 ${btn("practice:on", "Latihan", training ? "gold" : "")}
 </div>
 <section class="showdown">
 <div>${thumb(p.kite, p.skin)}<b>Kamu</b></div>
 <div>${thumb(opponent)}<b>Bot</b></div>
 <strong>VS</strong>${mascot(difficulty, true)}
 </section>
 <article class="board"><h2>Pilih kesulitan</h2><div class="tier-list">
 ${Object.keys(tiers)
   .map((id) => tierButton(id, difficulty === id))
   .join("")}
 </div><p aria-live="polite">${tiers[difficulty][1]}</p></article>
 <article class="board"><h2>Layangan bot</h2><div class="row">${Object.keys(
   kites,
 )
   .map((id) => challenger(id, id === opponent))
   .join("")}</div></article>
 <div class="payout" aria-live="polite">${training ? "Tanpa KP, XP, atau perubahan statistik." : `<b>${payout}</b><span>Sisa KP bot hari ini ${number(left)} / ${number(BOT_DAILY_KP)} · Reset 07.00 WIB</span>`}</div>
 ${btn("startBot", training ? "Mulai latihan" : "Mulai duel", "green launch", "play")}
 </div>`,
    "modes",
  );
}
function tip(stats, win) {
  if (!stats.skills.some(Boolean) && stats.taps >= 12)
    return "Energi sudah cukup. Coba lepas Skill 1 setelah 12 tap.";
  if (stats.taps < stats.opponentTaps)
    return "Coba rentetan tap pendek dan stabil untuk mengejar ritme bot.";
  if (stats.skills[0] > 2 && !stats.skills[1] && !stats.skills[2])
    return "Coba tahan energimu sampai 24 lalu gunakan Skill 2.";
  return win
    ? "Naikkan kesulitan atau ganti lawan untuk menguji strategi lain."
    : "Coba gunakan skill saat bot berhenti sejenak.";
}
export function practiceReport(p, { stats: s, win, difficulty, opponent }) {
  const seconds = s.durationMs / 1000;
  const rate = (n) =>
    (n / seconds).toLocaleString("id-ID", {
      maximumFractionDigits: 1,
      minimumFractionDigits: 1,
    });
  const row = (label, a, b) =>
    `<tr><th>${label}</th><td>${a}</td><td>${b}</td></tr>`;
  return page(
    "Latihan",
    p,
    `<div class="report"><h2>${win ? "Menang!" : "Kalah"}</h2>
 <p class="note">${kites[opponent].name} · ${tiers[difficulty][0]} · ${seconds.toLocaleString("id-ID", { maximumFractionDigits: 1 })} detik</p>
 <article><table><thead><tr><th>Performa</th><th>Kamu</th><th>Bot</th></tr></thead><tbody>
 ${row("Tap diterima", s.taps, s.opponentTaps)}
 ${row("Tap per detik", rate(s.taps), rate(s.opponentTaps))}
 ${s.skills.map((uses, i) => row(["Skill 1", "Skill 2", "Ultimate"][i], uses, s.opponentSkills[i])).join("")}
 ${row("Daya serang", number(s.damage), number(s.opponentDamage))}</tbody></table>
 <div class="coach">${icon("zap")}${esc(tip(s, win))}</div></article>
 <p class="note">Latihan tidak mengubah progres.</p>
 ${btn("startBot", "Latihan lagi", "green", "repeat-2")}
 ${btn("bot", "Atur bot", "", "sliders-horizontal")}
 ${btn("modes", "Pilih battle", "plain", "swords")}</div>`,
    "bot",
  );
}
