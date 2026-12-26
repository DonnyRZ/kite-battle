import { ACTIONS, TICK_MS } from "./combat.js";

// All times are active combat ticks. Pace describes taps inside a burst.
// Rest and skill presses cost time on top of that pace.
const profiles = {
  easy: {
    pace: 7.35,
    burst: [3, 5],
    rest: [5, 11],
    reaction: [8, 16],
    tactics: 0.18,
    jitter: 0.31,
  },
  normal: {
    pace: 4.5,
    burst: [5, 8],
    rest: [4, 8],
    reaction: [5, 10],
    tactics: 0.55,
    jitter: 0.24,
  },
  hard: {
    pace: 3.2,
    burst: [6, 11],
    rest: [3, 6],
    reaction: [3, 7],
    tactics: 0.8,
    jitter: 0.18,
  },
  expert: {
    pace: 2.55,
    burst: [9, 14],
    rest: [2, 5],
    reaction: [3, 5],
    tactics: 0.96,
    jitter: 0.14,
  },
};
const second = 1000 / TICK_MS;

export function botDifficulty(value) {
  return Object.hasOwn(profiles, value) ? value : "normal";
}

// The caller supplies only a public snapshot, never pending damage, the
// combat random generator, or the other player's current input queue.
export function createBot({
  kite,
  difficulty,
  side = 1,
  random = Math.random,
}) {
  const profile = profiles[botDifficulty(difficulty)];
  const sample = ([low, high]) => low + Math.floor(random() * (high - low + 1));
  const recent = [];
  let next = sample(profile.reaction);
  let remaining = 0,
    pace = 0,
    intent = null;
  // One opponent may be slightly faster this round. Once selected, speed
  // does not track the player's score or inputs.
  const tempo = 0.93 + random() * 0.14;
  const stamina = sample([24, 36]);
  let rhythm = 1,
    changeAt = 0;

  function plan(previous) {
    const tactical = random() < profile.tactics;
    const roll = random();
    let skill = roll < 0.34 ? 1 : roll < 0.67 ? 2 : 3;
    if (tactical) {
      // Petir gains sparks by alternating. Pari prefers multi-hit attacks.
      if (kite === "petir" && previous === skill) skill = skill === 1 ? 2 : 1;
      if (kite === "pari" && skill === 1) skill = 2;
      if (kite === "garuda" && skill === 1 && roll > 0.14) skill = 3;
    }
    return { tactical, skill };
  }
  let goal = plan(0);

  function choose(snap) {
    const energy = snap.energy[side];
    const available = Math.floor(energy / 12);
    if (!available) return 0;
    const position = side === 0 ? snap.meter : 600 - snap.meter;
    if (goal.tactical) {
      // Close to a boundary, surviving or finishing takes priority over charging.
      if (position >= 555) return 1;
      const incoming = snap.events.some(
        (e) => e.side !== side && (e.kind === "skill2" || e.kind === "ulti"),
      );
      if (position <= 90 || (position < 165 && incoming)) return available;
      if (available >= 2 && position >= 500) return 2;
      if (
        kite === "garuda" &&
        snap.until[side] > snap.tick + profile.reaction[0]
      )
        return available;
      if (kite === "pari" && position < 250 && available === 2) return 2;
    }
    return available >= goal.skill ? goal.skill : 0;
  }

  return (snap) => {
    const now = snap.tick;
    if (snap.winner !== null) return null;
    if (!intent) {
      const skill = choose(snap);
      if (skill) intent = { skill, at: now + sample(profile.reaction) };
    }
    if (now < next) return null;
    if (intent && now >= intent.at) {
      const skill = intent.skill;
      intent = null;
      goal = plan(skill);
      next = now + Math.max(2, Math.round(profile.pace * 0.8));
      return { side, action: ACTIONS[skill] };
    }
    while (recent.length && now - recent[0] >= second) recent.shift();
    if (recent.length >= 8) return null;
    if (!remaining) {
      if (now >= changeAt) {
        rhythm = 0.75 + 0.5 * random();
        changeAt = now + sample([3 * second, 7 * second]);
      }
      // Prolonged tapping becomes tiring. Take longer breaks after 24–36 s
      // without imposing a time limit or changing damage and energy.
      const fatigue = Math.min(1, Math.max(0, (now / second - stamina) / 35));
      remaining = sample(profile.burst);
      pace =
        profile.pace *
        tempo *
        rhythm *
        (1 + fatigue * (0.5 - profile.tactics * 0.27));
      if (fatigue)
        remaining = Math.max(2, Math.round(remaining * (1 - 0.45 * fatigue)));
    }
    recent.push(now);
    next =
      now +
      Math.max(2, Math.round(pace * (1 + profile.jitter * (random() * 2 - 1))));
    if (--remaining === 0) next += sample(profile.rest);
    return { side, action: "tap" };
  };
}

// Count accepted gestures and resolved hits only. Delayed waves never count
// as extra casts, and a cancelled wave adds no damage to the report.
export function createDuelStats() {
  const players = [0, 1].map(() => ({ taps: 0, skills: [0, 0, 0], damage: 0 }));
  const recent = [];
  let peak = 0,
    criticalHits = 0,
    tick = 0;
  return {
    record(snap) {
      if (snap.tick <= tick) return;
      tick = snap.tick;
      for (const event of snap.events) {
        const player = players[event.side];
        if (event.kind === "hit") {
          player.damage += event.damage;
          if (event.side === 0 && event.crit) criticalHits++;
        } else if (event.kind === "tap") {
          player.taps++;
          if (event.side !== 0) continue;
          while (recent.length && tick - recent[0] >= second) recent.shift();
          recent.push(tick);
          peak = Math.max(peak, recent.length);
        } else {
          const skill = ACTIONS.indexOf(event.kind);
          if (skill > 0) player.skills[skill - 1]++;
        }
      }
    },
    summary() {
      const [me, rival] = players;
      return {
        durationMs: tick * TICK_MS,
        taps: me.taps,
        tapsPerSecond: tick
          ? Number(((me.taps * second) / tick).toFixed(1))
          : 0,
        peakTapsPerSecond: peak,
        skills: [...me.skills],
        damage: Math.round(me.damage),
        criticalHits,
        opponentTaps: rival.taps,
        opponentSkills: [...rival.skills],
        opponentDamage: Math.round(rival.damage),
      };
    },
  };
}
