import test from "node:test";
import assert from "node:assert/strict";
import { botDifficulty, createBot, createDuelStats } from "../shared/bot.js";
import {
  ACTIONS,
  TICK_MS,
  createCombat,
  snapshotCombat,
  stepCombat,
} from "../shared/combat.js";

const kites = ["garuda", "petir", "pari"];
const tiers = ["easy", "normal", "hard", "expert"];
function random(seed) {
  return () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}

test("unknown difficulty falls back to normal", () => {
  for (const value of [undefined, "toString", "constructor", "AUTO", null])
    assert.equal(botDifficulty(value), "normal");
  for (const value of tiers) assert.equal(botDifficulty(value), value);
});

test("all tiers use legal gestures, bursts, pauses, and varied skills at distinct rates", () => {
  const rates = [];
  for (const difficulty of tiers) {
    let taps = 0;
    const skills = [0, 0, 0],
      intervals = new Set();
    const rounds = 36,
      seconds = 24;
    for (let i = 0; i < rounds; ++i) {
      const kite = kites[i % 3];
      // Mirror each gesture and combat RNG so neither side wins early.
      const sim = createCombat(
        [
          { id: "mirror", kite },
          { id: "mirror", kite },
        ],
        i,
      );
      let snap = snapshotCombat(sim),
        lastTap = 0;
      const bot = createBot({ kite, difficulty, random: random(i * 373 + 19) });
      for (let tick = 0; tick < (seconds * 1000) / TICK_MS; ++tick) {
        const move = bot(snap);
        if (!move) {
          snap = stepCombat(sim);
          continue;
        }
        assert.deepEqual(Object.keys(move).sort(), ["action", "side"]);
        assert.equal(move.side, 1);
        const stage = ACTIONS.indexOf(move.action);
        assert.ok(stage >= 0 && snap.energy[1] >= 12 * stage);
        snap = stepCombat(sim, [move, { ...move, side: 0 }]);
        assert.ok(
          snap.events.some((e) => e.side === 1 && e.kind === move.action),
          "No action should be rejected by combat rules",
        );
        if (stage) skills[stage - 1]++;
        else {
          taps++;
          if (lastTap) intervals.add(snap.tick - lastTap);
          lastTap = snap.tick;
        }
      }
      assert.equal(snap.winner, null);
    }
    rates.push(taps / (rounds * seconds));
    assert.ok(skills.every((count) => count > 0));
    assert.ok(intervals.size >= 4);
    assert.ok(Math.max(...intervals) >= 2 * Math.min(...intervals));
  }
  for (const [i, target] of [2.1, 3.6, 5.1, 6.5].entries())
    assert.ok(
      Math.abs(rates[i] - target) < 0.4,
      tiers[i] + " measured " + rates[i],
    );
});

test("bot reacts to visible windups, ignores hidden energy and respects a finished match", () => {
  const a = createBot({
    kite: "pari",
    difficulty: "expert",
    random: () => 0.8,
  });
  const b = createBot({
    kite: "pari",
    difficulty: "expert",
    random: () => 0.8,
  });
  const snap = snapshotCombat(createCombat([{}, { kite: "pari" }]));
  snap.meter = 470;
  snap.energy[1] = 12;
  for (let t = 0; t < 10; ++t) {
    snap.tick = t;
    const move = a(snap);
    assert.deepEqual(move, b({ ...snap, energy: [36, 12] }));
    assert.notEqual(move?.action, "skill1");
  }
  snap.events = [{ side: 0, kind: "ulti" }];
  let skillAt;
  for (let t = 10; t < 30; ++t) {
    snap.tick = t;
    if (a(snap)?.action === "skill1") {
      skillAt = t;
      break;
    }
    snap.events = [];
  }
  assert.ok(skillAt >= 13 && skillAt < 30);
  for (let t = 30; t < 90; ++t)
    assert.equal(a({ ...snap, tick: t, winner: 0 }), null);
});

test("stronger bots consistently win across all kite matchups at equal attributes", () => {
  for (let tier = 1; tier < tiers.length; tier++) {
    let wins = 0;
    const rounds = 45;
    for (let i = 0; i < rounds; i++) {
      const a = kites[i % 3],
        b = kites[Math.floor(i / 3) % 3];
      const sim = createCombat([{ kite: a }, { kite: b }], i + 458);
      const left = createBot({
        side: 0,
        kite: a,
        difficulty: tiers[tier - 1],
        random: random(17 * i + 19),
      });
      const right = createBot({
        side: 1,
        kite: b,
        difficulty: tiers[tier],
        random: random(i * 31 + 23),
      });
      let snap = snapshotCombat(sim);
      while (snap.winner === null && snap.tick < (60 * 1000) / TICK_MS)
        snap = stepCombat(sim, [left(snap), right(snap)]);
      if (snap.winner === 1) wins++;
    }
    assert.ok(wins >= rounds * 0.9);
  }
});

test("practice measures only accepted taps and actual damage, ignoring repeated frames", () => {
  const sim = createCombat([{ kite: "garuda" }, { kite: "pari" }]);
  const stats = createDuelStats();
  assert.equal(stats.summary().tapsPerSecond, 0);
  let damage = 0,
    crit = 0;
  const taps = Array.from({ length: 12 }, () => ({ side: 0, action: "tap" }));
  for (let i = 0; i < 40; i++) {
    const snap = stepCombat(sim, i === 0 ? taps : i === 20 ? [taps[0]] : []);
    stats.record(snap);
    stats.record(snap);
    for (const e of snap.events)
      if (e.kind === "hit") {
        damage += e.damage;
        crit += e.crit;
      }
  }
  assert.deepEqual(stats.summary(), {
    durationMs: 2000,
    taps: 9,
    tapsPerSecond: 4.5,
    peakTapsPerSecond: 8,
    skills: [0, 0, 0],
    damage: Math.round(damage),
    criticalHits: crit,
    opponentTaps: 0,
    opponentSkills: [0, 0, 0],
    opponentDamage: 0,
  });
});

test("one Pari ultimate counts once, and waves cancelled at the finish add no damage", () => {
  for (const [meter, expected] of [
    [300, 180],
    [40, 45],
  ]) {
    const sim = createCombat([{ kite: "garuda" }, { kite: "pari" }]);
    const stats = createDuelStats();
    sim.meter = meter;
    sim.energy[1] = 36;
    stats.record(stepCombat(sim, [{ side: 1, action: "ulti" }]));
    for (let i = 0; i < 40; i++) stats.record(stepCombat(sim));
    assert.deepEqual(stats.summary().opponentSkills, [0, 0, 1]);
    assert.equal(stats.summary().opponentDamage, expected);
  }
});
