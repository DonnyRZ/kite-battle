// Shared rules only. The server validates event IDs and applies the same operations transactionally.
export const catalog = Object.freeze(
  [
    { id: "senja", slot: "skin", name: "Macan Merapi", price: 1200 },
    { id: "embun", slot: "skin", name: "Naga Giok", price: 1200 },
    { id: "rasi", slot: "skin", name: "Rasi Bintang", price: 1200 },
    { id: "emas", slot: "trail", name: "Hujan Meteor", price: 800 },
    { id: "es", slot: "trail", name: "Kristal Kutub", price: 800 },
    { id: "kunang", slot: "trail", name: "Kunang-kunang", price: 800 },
  ].map(Object.freeze),
);
const oldPrices = { senja: 600, embun: 600, emas: 400, es: 400 };
const wins = { easy: 20, normal: 35, hard: 55, expert: 80 };
export const BOT_DAILY_KP = 1200;
export const BOT_DAILY_XP_MATCHES = 240;
const dayMs = 86_400_000;
function daily(profile, now) {
  const day = Math.floor(now / dayMs);
  return profile?.botDaily?.day >= day
    ? profile.botDaily
    : { day, kp: 0, count: 0 };
}
export function botRemaining(profile, now = Date.now()) {
  return Math.max(0, BOT_DAILY_KP - daily(profile, now).kp);
}
export function botReward(difficulty, won, profile, now = Date.now()) {
  if (difficulty === "training") return { kp: 0, xp: 0 };
  check(
    typeof difficulty === "string" && Object.hasOwn(wins, difficulty),
    "Tingkat bot tidak valid.",
  );
  check(typeof won === "boolean", "Hasil bot tidak valid.");
  const xp =
    daily(profile, now).count >= BOT_DAILY_XP_MATCHES ? 0 : won ? 60 : 10;
  return {
    kp: won ? Math.min(wins[difficulty], botRemaining(profile, now)) : 0,
    xp,
  };
}
export function matchReward(won) {
  return { kp: won ? 100 : 0, xp: won ? 90 : 15 };
}
const stats = ["attack", "defense", "charge"];
const prices = [300, 450, 650, 900, 1250, 1700, 2300, 3100, 4200, 5600];
export const nextXp = (level) => 100 + 20 * level;
export const maxUpgrade = (level) => Math.min(10, Math.ceil(level / 3));
export const upgradeCost = (p, stat) =>
  stats.includes(stat) ? (prices[p.upgrades[stat]] ?? null) : null;
export function defaultProfile(id, name = "Pemain") {
  return {
    id,
    name,
    revision: 0,
    economyVersion: 2,
    kite: "garuda",
    avatar: 0,
    skin: "asli",
    trail: "asli",
    owned: [],
    kp: 500,
    level: 1,
    xp: 0,
    upgrades: { attack: 0, defense: 0, charge: 0 },
    rating: 1000,
    wins: 0,
    losses: 0,
    botWins: 0,
    botLosses: 0,
  };
}
export function grant(p, kp, xp) {
  const out = { ...p, kp: p.kp + kp, xp: p.xp + xp };
  while (out.level < 30 && out.xp >= nextXp(out.level)) {
    out.xp -= nextXp(out.level++);
  }
  if (out.level === 30) out.xp = 0;
  return out;
}
function check(ok, message) {
  if (!ok) throw Error(message);
}
export function applyEvent(profile, event, now = Date.now()) {
  const p = { ...profile };
  check(
    event.economy === undefined || event.economy === 2,
    "Versi harga tidak valid.",
  );
  if (event.economy === 2) {
    p.economyVersion = 2;
    delete p.legacyCredit;
  }
  switch (event.type) {
    case "bot": {
      if (
        event.training === true ||
        event.difficulty === "training" ||
        event.mode === "training"
      )
        return p;
      check(!event.mode || event.mode === "bot", "Mode bot tidak valid.");
      const oldResult =
        event.economy === undefined && event.difficulty === undefined;
      check(
        Number.isFinite(event.durationMs) &&
          event.durationMs >= (oldResult ? 2000 : 5000) &&
          event.durationMs <= dayMs,
        "Durasi pertandingan tidak valid.",
      );
      const reward = botReward(
        oldResult ? "easy" : event.difficulty,
        event.won,
        p,
        now,
      );
      const stats = daily(p, now);
      p.botDaily = {
        day: stats.day,
        kp: stats.kp + reward.kp,
        count: stats.count + 1,
      };
      p[event.won ? "botWins" : "botLosses"]++;
      // A cached v1 purchase might depend on the former 200 KP win. Protect
      // just its shortfall, never grant extra spendable KP or upgrade credit.
      if (oldResult && !p.economyVersion && event.won)
        p.legacyCredit = Math.min(
          2000,
          (p.legacyCredit || 0) + 200 - reward.kp,
        );
      return grant(p, reward.kp, reward.xp);
    }
    case "equip": {
      if ("name" in event) {
        check(typeof event.name === "string", "Nama tidak valid.");
        const name = event.name.trim().normalize("NFC");
        check(
          /^[\p{L}\p{N} ._\-]{1,20}$/u.test(name) && /[\p{L}\p{N}]/u.test(name),
          "Pakai 1–20 huruf atau angka untuk nama.",
        );
        p.name = name;
      }
      if ("kite" in event) {
        check(
          ["garuda", "petir", "pari"].includes(event.kite),
          "Layangan belum tersedia.",
        );
        p.kite = event.kite;
      }
      if ("avatar" in event) {
        check([0, 1].includes(event.avatar), "Avatar tidak valid.");
        p.avatar = event.avatar;
      }
      for (const slot of ["skin", "trail"])
        if (slot in event) {
          const value = event[slot];
          check(
            value === "asli" ||
              (p.owned.includes(value) &&
                catalog.some((c) => c.slot === slot && c.id === value)),
            "Item belum dimiliki atau salah slot.",
          );
          p[slot] = value;
        }
      return p;
    }
    case "buy": {
      const item = catalog.find((c) => c.id === event.item);
      check(item, "Item belum tersedia.");
      check(!p.owned.includes(item.id), "Item sudah dimiliki.");
      const legacy = !p.economyVersion && oldPrices[item.id] !== undefined;
      const price = legacy ? oldPrices[item.id] : item.price;
      const credit = legacy ? Math.max(0, price - p.kp) : 0;
      check(
        p.kp + (legacy ? p.legacyCredit || 0 : 0) >= price,
        "KP belum cukup.",
      );
      if (credit) p.legacyCredit -= credit;
      p.kp -= price - credit;
      p.owned = [...p.owned, item.id];
      return p;
    }
    case "upgrade": {
      const cost = upgradeCost(p, event.stat);
      check(cost !== null, "Atribut tidak valid atau sudah maksimum.");
      const current = p.upgrades[event.stat];
      check(
        event.from === undefined || event.from === current,
        "Upgrade sudah berubah di perangkat lain.",
      );
      check(current < maxUpgrade(p.level), "Naikkan level layangan dulu.");
      check(p.kp >= cost, "KP belum cukup.");
      p.kp -= cost;
      p.upgrades = { ...p.upgrades, [event.stat]: current + 1 };
      return p;
    }
    default:
      throw Error("Aksi tidak dikenali.");
  }
}
