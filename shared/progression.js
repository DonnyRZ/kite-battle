// Shared rules only. The server validates event IDs and applies the same operations transactionally.
export const catalog = Object.freeze(
  [
    { id: "senja", slot: "skin", name: "Senja", price: 600 },
    { id: "embun", slot: "skin", name: "Embun", price: 600 },
    { id: "emas", slot: "trail", name: "Emas", price: 400 },
    { id: "es", slot: "trail", name: "Es", price: 400 },
  ].map(Object.freeze),
);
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
export function applyEvent(profile, event) {
  const p = { ...profile };
  switch (event.type) {
    case "bot":
      check(typeof event.won === "boolean", "Hasil bot tidak valid.");
      p[event.won ? "botWins" : "botLosses"]++;
      return event.won ? grant(p, 200, 60) : grant(p, 0, 10);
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
      check(p.kp >= item.price, "KP belum cukup.");
      p.kp -= item.price;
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
