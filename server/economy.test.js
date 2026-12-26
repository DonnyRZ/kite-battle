import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { openStore } from "./store.js";
import {
  applyEvent,
  BOT_DAILY_KP,
  botRemaining,
  botReward,
  catalog,
  defaultProfile,
  matchReward,
} from "../shared/progression.js";

const bot = (difficulty, won = true) => ({
  type: "bot",
  economy: 2,
  difficulty,
  won,
  durationMs: 9600,
});
const buy = (item) => ({ type: "buy", item, economy: 2 });
const legacyWin = { type: "bot", won: true, durationMs: 4600 };

test("New cosmetics retain legacy slots and use equal prices without stat benefits", () => {
  const p = defaultProfile("new");
  assert.equal(p.kp, 500);
  assert.equal(catalog.length, 6);
  for (const [index, item] of catalog.entries()) {
    assert.equal(
      item.id,
      ["senja", "embun", "rasi", "emas", "es", "kunang"][index],
    );
    assert.equal(item.slot, index < 3 ? "skin" : "trail");
    assert.equal(item.price, index < 3 ? 1200 : 800);
    assert.throws(() => applyEvent(p, buy(item.id)), /belum cukup/);
    const bought = applyEvent({ ...p, kp: item.price }, buy(item.id));
    assert.equal(bought.kp, 0);
    assert.deepEqual(bought.owned, [item.id]);
    const equipped = applyEvent(bought, {
      type: "equip",
      [item.slot]: item.id,
    });
    assert.equal(equipped[item.slot], item.id);
    assert.deepEqual(equipped.upgrades, p.upgrades);
    assert.throws(() => applyEvent(equipped, buy(item.id)), /sudah dimiliki/);
  }
});

test("Bot preview equals applied reward; losses, training and invalid payloads cannot mint KP", () => {
  const p = defaultProfile("new");
  for (const [difficulty, kp] of Object.entries({
    easy: 20,
    normal: 35,
    hard: 55,
    expert: 80,
  })) {
    assert.deepEqual(botReward(difficulty, true, p), { kp, xp: 60 });
    assert.deepEqual(botReward(difficulty, false, p), { kp: 0, xp: 10 });
    const next = applyEvent(p, {
      ...bot(difficulty),
      kp: 50000,
      xp: 8000,
      botDaily: { kp: 0 },
    });
    assert.equal(next.kp, p.kp + kp);
    assert.equal(next.xp, 60);
    assert.equal(applyEvent(p, bot(difficulty, false)).kp, p.kp);
  }
  assert.deepEqual(botReward("training", true, p), { kp: 0, xp: 0 });
  assert.deepEqual(applyEvent(p, bot("training")), p);
  assert.deepEqual(matchReward(true), { kp: 100, xp: 90 });
  assert.deepEqual(matchReward(false), { kp: 0, xp: 15 });
  assert.throws(
    () => applyEvent(p, { ...bot("expert"), mode: "friend" }),
    /Mode/,
  );
  for (const difficulty of [
    "fake",
    "constructor",
    null,
    undefined,
    ["expert"],
  ]) {
    assert.throws(() => applyEvent(p, bot(difficulty)), /Tingkat/);
  }
  assert.throws(
    () => applyEvent(p, { ...bot("easy"), durationMs: 1 }),
    /Durasi/,
  );
  assert.throws(() => applyEvent(p, { ...buy("senja"), economy: 1 }), /Versi/);
  assert.equal(applyEvent(p, legacyWin).kp, 520);
  assert.throws(
    () => applyEvent(p, { type: "buy", item: "emas" }),
    /belum cukup/,
  );
});

test("Daily KP grants clip exactly, reset in UTC, and keep XP processing independent", () => {
  const before = Date.UTC(2026, 0, 1, 23, 59, 59);
  let p = defaultProfile("new");
  for (let i = 0; i < 14; i++) p = applyEvent(p, bot("expert"), before);
  p = applyEvent(p, bot("hard"), before);
  assert.equal(botRemaining(p, before), 25);
  assert.deepEqual(botReward("normal", true, p, before), { kp: 25, xp: 60 });
  p = applyEvent(p, bot("normal"), before);
  assert.equal(p.kp, 500 + BOT_DAILY_KP);
  assert.equal(botRemaining(p, before), 0);
  assert.deepEqual(botReward("expert", true, p, before), { kp: 0, xp: 60 });
  for (let i = 16; i < 240; i++)
    p = applyEvent(p, bot("normal", false), before);
  assert.deepEqual(botReward("expert", true, p, before), { kp: 0, xp: 0 });
  assert.equal(botRemaining(p, before + 1000), BOT_DAILY_KP);
  assert.deepEqual(botReward("expert", true, p, before + 1000), {
    kp: 80,
    xp: 60,
  });
  p = applyEvent(p, bot("expert"), before + 1000);
  assert.equal(p.kp, 500 + BOT_DAILY_KP + 80);
  assert.equal(p.botDaily.count, 1);
});

test("Offline sync ignores client timestamps and accepts capped results exactly once", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.UTC(2026, 3, 1, 12) });
  const store = openStore(":memory:");
  t.after(() => store.close());
  const id = store.signIn("a").profile.id;
  const batch = Array.from({ length: 85 }, (_, i) => ({
    id: "round-" + i,
    ...bot("expert"),
    timestamp: i * 86400000,
  }));
  for (const offset of [0, 85, 170]) {
    const events = batch.map((event, i) => ({
      ...event,
      id: "round-" + (i + offset),
    }));
    const result = store.sync(id, events);
    assert.deepEqual(result.rejected, []);
    assert.deepEqual(store.sync(id, events).profile, result.profile);
  }
  assert.equal(store.profile(id).botWins, 255);
  assert.equal(store.profile(id).kp, 500 + BOT_DAILY_KP);
});

test("SQLite users retain owned cosmetics and queued v1 purchases without v2 discounts", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "kite-economy-"));
  let store = openStore(dir);
  t.after(() => {
    store.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const old = store.signIn("existing").profile;
  delete old.economyVersion;
  old.owned = ["embun", "es"];
  old.skin = "embun";
  old.trail = "es";
  store.close();
  const db = new DatabaseSync(join(dir, "kite.sqlite"));
  db.prepare("UPDATE accounts SET profile=? WHERE id=?").run(
    JSON.stringify(old),
    old.id,
  );
  db.close();
  store = openStore(dir);
  assert.deepEqual(store.signIn("existing").profile, old);
  const pending = [
    { ...legacyWin, id: "old-win" },
    { type: "buy", id: "old-buy", item: "senja" },
  ];
  const result = store.sync(old.id, pending);
  assert.deepEqual(result.rejected, []);
  assert.equal(result.profile.kp, 0);
  assert.deepEqual(result.profile.owned, ["embun", "es", "senja"]);
  assert.equal(result.profile.skin, "embun");
  assert.equal(result.profile.trail, "es");
  assert.deepEqual(store.sync(old.id, pending).profile, result.profile);
  const modern = store.sync(old.id, [
    { ...bot("normal"), id: "modern" },
  ]).profile;
  assert.equal(modern.kp, 35);
  assert.equal(modern.economyVersion, 2);
  assert.equal(modern.legacyCredit, undefined);
  assert.throws(
    () => applyEvent({ ...modern, kp: 500 }, { type: "buy", item: "emas" }),
    /belum cukup/,
  );
  assert.throws(() => applyEvent(old, buy("emas")), /belum cukup/);
  assert.equal(applyEvent(old, { type: "buy", item: "emas" }).kp, 100);
  assert.throws(
    () => applyEvent(old, { type: "buy", item: "rasi" }),
    /belum cukup/,
  );
});
