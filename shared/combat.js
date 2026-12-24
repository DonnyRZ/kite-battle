// Shared fixed-step duel simulation. All clocks are in integer ticks of active play.
// State stays JSON-serializable, including pending waves and both independent RNGs.
export const TICK_MS = 50;
export const ACTIONS = Object.freeze(["tap", "skill1", "skill2", "ulti"]);
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const level = (n) => clamp(Math.trunc(Number(n) || 0), 0, 10);
const stages = { garuda: [3, 6, 11], petir: [4, 7, 11], pari: [2, 3, 4] };
export function normalizePlayer(p = {}) {
  const u = p.upgrades || {};
  return {
    ...p,
    kite: Object.hasOwn(stages, p.kite) ? p.kite : "garuda",
    level: clamp(Math.trunc(Number(p.level) || 1), 1, 30),
    upgrades: {
      attack: level(u.attack),
      defense: level(u.defense),
      charge: level(u.charge),
    },
  };
}
function hash(seed) {
  let x = 2166136261;
  for (const ch of String(seed)) x = Math.imul(x ^ ch.charCodeAt(0), 16777619);
  return x >>> 0 || 1;
}
function random(s, side) {
  let x = s.rng[side];
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  s.rng[side] = x >>> 0;
  return s.rng[side] / 4294967296;
}
export function createCombat(players, seed = 1) {
  if (!Array.isArray(players) || players.length !== 2)
    throw Error("Two players required");
  return {
    tick: 0,
    players: players.map(normalizePlayer),
    meter: 300,
    energy: [0, 0],
    winner: null,
    events: [],
    pending: [],
    taps: [[], []],
    seq: [-1, -1],
    rng: players.map((p, i) => hash(String(seed) + "/" + String(p.id ?? i))),
    marks: [null, null],
    until: [0, 0],
    previous: [0, 0],
    sparks: [0, 0],
  };
}
export function snapshotCombat(s) {
  return {
    tick: s.tick,
    meter: s.meter,
    energy: [...s.energy],
    winner: s.winner,
    events: s.events.map((ev) => ({ ...ev })),
    marks: [...s.marks],
    until: [...s.until],
    sparks: [...s.sparks],
    previous: [...s.previous],
    seq: [...s.seq],
    waves: s.pending
      .filter((e) => e.wave)
      .map(({ side, tick, wave, fast }) => ({ side, tick, wave, fast })),
  };
}
const localMeter = (s, i) => (i === 0 ? s.meter : 600 - s.meter);
function tap(s, i) {
  const times = s.taps[i];
  while (times.length && s.tick - times[0] >= 1000 / TICK_MS) times.shift();
  if (times.length >= 8) return false;
  times.push(s.tick);
  const p = s.players[i];
  const crit = random(s, i) < 0.05;
  const base =
    (8 + Math.floor(5 * random(s, i))) *
    (crit ? 1.5 : 1) *
    (1 + 0.02 * p.upgrades.attack);
  const bonus = s.sparks[i] ? 2 : 0;
  if (bonus) s.sparks[i]--;
  s.energy[i] = Math.min(
    36,
    Math.round(100 * (s.energy[i] + 1 + 0.02 * p.upgrades.charge)) / 100,
  );
  s.pending.push({
    tick: s.tick,
    side: i,
    action: "tap",
    damage: base + bonus,
    crit,
    bonus,
  });
  s.events.push({ side: i, kind: "tap", bonus });
  return true;
}
function skill(s, i, k, action) {
  if (s.energy[i] < k * 12) return false;
  const kite = s.players[i].kite;
  const bonus = kite === "garuda" && s.tick < s.until[i] ? k * 5 : 0;
  const chain = kite === "petir" && !!s.previous[i] && s.previous[i] !== k;
  if (kite === "petir") {
    s.previous[i] = k;
    s.sparks[i] = chain ? 3 : 0;
  }
  s.energy[i] = 0;
  s.until[i] = 0;
  s.marks[i] = null;
  const fast = kite === "pari" && k > 1 && localMeter(s, i) < 300;
  const damages =
    kite === "pari" && k > 1
      ? k === 2
        ? [75, 40]
        : [45, 55, 80]
      : [[0, 55, 115, 180][k] + bonus];
  const delay = stages[kite][k - 1];
  damages.forEach((damage, j) => {
    s.pending.push({
      side: i,
      tick: s.tick + delay + j * (fast ? 8 : 12),
      action,
      damage,
      bonus,
      crit: false,
      wave: damages.length === 1 ? 0 : j + 1,
      fast,
    });
  });
  s.events.push({ side: i, kind: action, bonus, chain, fast, delay });
  return true;
}
// Inputs are raw gestures, never client-supplied outcomes. Damage is resolved once
// after BOTH sides have accumulated all hits on this step.
export function stepCombat(s, inputs = []) {
  if (s.winner !== null) return snapshotCombat(s);
  s.tick++;
  s.events = [];
  const oldEnergy = [...s.energy],
    before = [s.meter, 600 - s.meter],
    tapped = [false, false];
  for (const input of inputs) {
    const { side: i, action, seq } = input || {};
    if (i !== 0 && i !== 1) continue;
    const k = ACTIONS.indexOf(action);
    if (k < 0) continue;
    if (seq !== undefined) {
      if (!Number.isSafeInteger(seq) || seq <= s.seq[i]) continue;
      s.seq[i] = seq;
    }
    if (k === 0) tapped[i] = tap(s, i) || tapped[i];
    else skill(s, i, k, action);
  }
  const totals = [0, 0],
    future = [];
  for (const h of s.pending) {
    if (h.tick > s.tick) {
      future.push(h);
      continue;
    }
    const amount = Math.round(
      h.damage * (1 - 0.01 * s.players[1 - h.side].upgrades.defense) * 10000,
    );
    totals[h.side] += amount;
    s.events.push({ ...h, kind: "hit", damage: amount / 10000 });
  }
  s.pending = future;
  s.meter = clamp(
    (Math.round(s.meter * 10000) + totals[0] - totals[1]) / 10000,
    0,
    600,
  );
  if (s.meter === 600 || s.meter === 0) {
    s.winner = s.meter === 600 ? 0 : 1;
    s.pending = [];
  } else {
    for (let i = 0; i < 2; i++) {
      if (s.players[i].kite !== "garuda") continue;
      const pos = localMeter(s, i);
      if (oldEnergy[i] < 12 && s.energy[i] >= 12 && pos < 580)
        s.marks[i] = pos + 20;
      else if (
        s.marks[i] != null &&
        tapped[i] &&
        pos > before[i] &&
        pos >= s.marks[i]
      ) {
        s.until[i] = s.tick + 18;
        s.marks[i] = null;
      }
    }
  }
  return snapshotCombat(s);
}
