import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { randomBytes, randomUUID, createHash } from "node:crypto";
import { defaultProfile, applyEvent, grant } from "../shared/progression.js";

const sha = (s) => createHash("sha256").update(s).digest("hex");
const DAY = 86400000;
export function publicPlayer({
  id,
  name,
  avatar,
  kite,
  level,
  upgrades,
  skin,
  trail,
  rating,
  wins,
  losses,
}) {
  return {
    id,
    name,
    avatar,
    kite,
    level,
    upgrades,
    skin,
    trail,
    rating,
    wins,
    losses,
  };
}
export function openStore(directory) {
  if (directory !== ":memory:")
    mkdirSync(directory, { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(
    directory === ":memory:" ? directory : join(directory, "kite.sqlite"),
  );
  db.exec(`
    PRAGMA busy_timeout=5000;
    PRAGMA journal_mode=WAL;
    PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS accounts(id TEXT PRIMARY KEY, subject TEXT NOT NULL UNIQUE, profile TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions(digest TEXT PRIMARY KEY, player TEXT NOT NULL REFERENCES accounts(id), expires INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS session_expiry ON sessions(expires);
    CREATE TABLE IF NOT EXISTS events(
      player TEXT NOT NULL REFERENCES accounts(id), id TEXT NOT NULL, kind TEXT NOT NULL,
      timestamp INTEGER NOT NULL, PRIMARY KEY(player,id)
    );
    CREATE INDEX IF NOT EXISTS event_window ON events(player,kind,timestamp);
    CREATE TABLE IF NOT EXISTS results(id TEXT PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS unread(player TEXT PRIMARY KEY, match_id TEXT, side INTEGER);
  `);
  const stmt = (sql) => db.prepare(sql);
  const read = stmt("SELECT profile FROM accounts WHERE id=?"),
    write = stmt("UPDATE accounts SET profile=? WHERE id=?");
  const profile = (id) => JSON.parse(read.get(id).profile);
  function save(p) {
    p.revision = (p.revision || 0) + 1;
    write.run(JSON.stringify(p), p.id);
  }
  function transaction(fn) {
    db.exec("BEGIN IMMEDIATE");
    try {
      const out = fn();
      db.exec("COMMIT");
      return out;
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
  function signIn(subject) {
    if (typeof subject !== "string" || !subject.length)
      throw Error("Invalid subject");
    return transaction(() => {
      const row = stmt("SELECT id FROM accounts WHERE subject=?").get(subject);
      const p = row ? profile(row.id) : defaultProfile(randomUUID());
      if (!row)
        stmt("INSERT INTO accounts VALUES(?,?,?)").run(
          p.id,
          subject,
          JSON.stringify(p),
        );
      const token = randomBytes(32).toString("base64url");
      stmt("DELETE FROM sessions WHERE expires<=?").run(Date.now());
      const expiresAt = Date.now() + 30 * DAY;
      stmt("INSERT INTO sessions VALUES(?,?,?)").run(
        sha(token),
        p.id,
        expiresAt,
      );
      return { token, profile: p, fresh: !row, expiresAt };
    });
  }
  const auth = stmt(
    "SELECT player,expires FROM sessions WHERE digest=? AND expires>?",
  );
  function session(token) {
    if (typeof token !== "string" || token.length !== 43) return null;
    return auth.get(sha(token), Date.now()) ?? null;
  }
  const logout = (token) =>
    stmt("DELETE FROM sessions WHERE digest=?").run(sha(token));
  const already = stmt("SELECT id FROM events WHERE player=? AND id=?");
  const add = stmt("INSERT INTO events VALUES(?,?,?,?)");
  const recent = stmt(
    "SELECT COUNT(*) AS n FROM events WHERE player=? AND kind='bot' AND timestamp>?",
  );
  function sync(id, events) {
    return transaction(() => {
      let p = profile(id);
      const accepted = [],
        rejected = [],
        now = Date.now();
      let n = recent.get(id, now - DAY).n,
        dirty = false;
      for (const event of events) {
        const key = event?.id;
        if (typeof key !== "string" || !/^[a-zA-Z0-9.:_-]{1,128}$/.test(key)) {
          rejected.push({ id: null, reason: "ID aksi tidak valid." });
          continue;
        }
        if (already.get(id, key)) {
          accepted.push(key);
          continue;
        }
        if (event.type === "bot") {
          if (
            !Number.isFinite(event.durationMs) ||
            event.durationMs < 2000 ||
            event.durationMs > DAY
          ) {
            rejected.push({
              id: key,
              reason: "Durasi pertandingan tidak valid.",
            });
            continue;
          }
          if (n >= 240) {
            rejected.push({
              id: key,
              reason: "Batas hasil bot harian tercapai.",
            });
            continue;
          }
        }
        try {
          p = applyEvent(p, event);
        } catch (e) {
          rejected.push({ id: key, reason: e.message });
          continue;
        }
        if (event.type === "bot") n++;
        add.run(id, key, event.type, now);
        dirty = true;
        accepted.push(key);
      }
      if (dirty) save(p);
      return { profile: p, accepted, rejected };
    });
  }
  const ranking = () =>
    stmt(`SELECT profile FROM accounts
    WHERE json_extract(profile,'$.wins')+json_extract(profile,'$.losses')>0
    ORDER BY json_extract(profile,'$.rating') DESC,json_extract(profile,'$.wins') DESC,id ASC LIMIT 100`)
      .all()
      .map((row) => publicPlayer(JSON.parse(row.profile)));
  const findResult = stmt("SELECT data FROM results WHERE id=?");
  const ack = (id, matchId) =>
    stmt("DELETE FROM unread WHERE player=? AND match_id=?").run(id, matchId);
  function pending(id) {
    const row = stmt("SELECT match_id,side FROM unread WHERE player=?").get(id);
    if (!row) return;
    return {
      ...JSON.parse(findResult.get(row.match_id).data)[row.side],
      profile: profile(id),
    };
  }
  // Commit both accounts and the immutable result together, even when a socket disappears.
  function finish(matchId, mode, ids, winner, reason) {
    return transaction(() => {
      const previous = findResult.get(matchId);
      if (previous) return JSON.parse(previous.data);
      const both = ids.map(profile);
      const delta =
        winner === null
          ? 0
          : Math.round(
              32 /
                (1 +
                  10 **
                    ((both[winner].rating - both[1 - winner].rating) / 400)),
            );
      const results = both.map((p, side) => {
        const won = winner === side,
          reward = { kp: 0, xp: 0, rating: 0 };
        if (mode === "match" && winner !== null) {
          reward.kp = won ? 300 : 0;
          reward.xp = won ? 90 : 15;
          reward.rating = won ? delta : -delta;
          p = grant(p, reward.kp, reward.xp);
          p.rating += reward.rating;
          p[won ? "wins" : "losses"]++;
          save(p);
        }
        stmt("INSERT OR REPLACE INTO unread VALUES(?,?,?)").run(
          p.id,
          matchId,
          side,
        );
        return {
          type: "result",
          matchId,
          mode,
          side,
          winner,
          reason,
          profile: p,
          reward,
        };
      });
      stmt("INSERT INTO results VALUES(?,?)").run(
        matchId,
        JSON.stringify(results),
      );
      return results;
    });
  }
  return {
    signIn,
    session,
    logout,
    profile,
    sync,
    ranking,
    finish,
    ack,
    pending,
    close: () => db.close(),
  };
}
