// Integration tests use the store directly to seed accounts. No substitute auth endpoint is shipped.
import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import { WebSocket } from "ws";
import { OAuth2Client } from "google-auth-library";
import { openStore } from "./store.js";
import { createService } from "./index.js";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

async function setup(t) {
  let time = Date.now();
  const app = createService({
    directory: ":memory:",
    clientId: "",
    revision: "probe-revision",
    now: () => time,
  });
  t.after(() => app.close());
  app.server.listen(0, "127.0.0.1");
  await once(app.server, "listening");
  const origin = "http://127.0.0.1:" + app.server.address().port;
  const advance = (ms) => {
    time += ms;
  };
  const alice = app.store.signIn("alice");
  const bob = app.store.signIn("bob");
  async function connect(identity) {
    const socket = new WebSocket(origin.replace("http", "ws") + "/ws", {
      origin: "https://localhost",
    });
    const inbox = [];
    socket.on("message", (data) => inbox.push(JSON.parse(data)));
    const send = (type, data = {}) =>
      socket.send(JSON.stringify({ ...data, type }));
    async function get(type, filter = () => true) {
      const end = Date.now() + 4000;
      while (Date.now() < end) {
        const index = inbox.findIndex((m) => m.type === type && filter(m));
        if (index !== -1) return inbox.splice(index, 1)[0];
        if (inbox.some((m) => m.type === "error"))
          throw Error(inbox.find((m) => m.type === "error").message);
        await delay(10);
      }
      throw Error(
        "Expected " +
          type +
          " but received " +
          inbox.map((m) => m.type).join(","),
      );
    }
    await once(socket, "open");
    send("auth", { token: identity.token });
    await get("online");
    return { socket, send, get };
  }
  return { origin, advance, alice, bob, connect, store: app.store };
}
async function start(a, b, advance) {
  a.send("ready");
  b.send("ready");
  await a.get("countdown", (m) => m.seconds === 3);
  await b.get("countdown", (m) => m.seconds === 3);
  advance(3001);
  return Promise.all([a.get("state"), b.get("state")]);
}
test("Verified Google subject links web and Android while invalid claims fail closed", async (t) => {
  const clientId = "local-test.apps.googleusercontent.com";
  const app = createService({ directory: ":memory:", clientId });
  t.after(() => app.close());
  app.server.listen(0, "127.0.0.1");
  await once(app.server, "listening");
  const base = "http://127.0.0.1:" + app.server.address().port + "/api/";
  // Stub only the external SDK verifier; the service gets no test-specific auth paths.
  const verifier = t.mock.method(
    OAuth2Client.prototype,
    "verifyIdToken",
    async ({ idToken, audience }) => {
      assert.equal(audience, clientId);
      if (idToken === "invalid") throw Error("Rejected token");
      return {
        getPayload: () => ({
          sub: idToken === "missing" ? undefined : "verified-user",
          aud: idToken === "wrong" ? "another-client" : audience,
          email: idToken + "@example.com",
        }),
      };
    },
  );
  const login = (idToken, origin = "https://kite-battle.my.id") =>
    fetch(base + "login", {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json" },
      body: JSON.stringify({ idToken }),
    });
  for (const token of ["invalid", "missing", "wrong"]) {
    assert.equal((await login(token)).status, 401);
  }
  const web = await (await login("web")).json();
  assert.equal(web.fresh, true);
  assert.equal("email" in web.profile, false);
  const sync = await fetch(base + "sync", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + web.token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      events: [{ id: "web-1", type: "bot", won: true, durationMs: 5000 }],
    }),
  });
  assert.equal(sync.status, 200);
  const native = await (await login("android", "https://localhost")).json();
  assert.equal(native.fresh, false);
  assert.equal(native.profile.id, web.profile.id);
  assert.notEqual(native.token, web.token);
  assert.equal(native.profile.kp, 520);
  assert.equal(verifier.mock.callCount(), 5);
});
test("Static files, protected API, native origin, profile validation, idempotent sync and logout", async (t) => {
  const { origin, alice } = await setup(t);
  const auth = {
    Authorization: "Bearer " + alice.token,
    "Content-Type": "application/json",
  };
  assert.equal((await fetch(origin + "/")).status, 200);
  assert.equal((await fetch(origin + "/shared/progression.js")).status, 200);
  assert.equal((await fetch(origin + "/server/index.js")).status, 404);
  assert.equal((await fetch(origin + "/package.json")).status, 404);
  assert.equal(
    (await (await fetch(origin + "/healthz")).text()).trim(),
    "probe-revision",
  );
  assert.equal((await fetch(origin + "/api/me")).status, 401);
  const opts = await fetch(origin + "/api/sync", {
    method: "OPTIONS",
    headers: { Origin: "https://localhost" },
  });
  assert.equal(
    opts.headers.get("Access-Control-Allow-Origin"),
    "https://localhost",
  );
  assert.equal(
    (
      await fetch(origin + "/api/me", {
        headers: { ...auth, Origin: "https://invalid.example" },
      })
    ).status,
    403,
  );
  const post = (url, data) =>
    fetch(origin + "/api/" + url, {
      method: "POST",
      headers: auth,
      body: JSON.stringify(data),
    });
  assert.equal((await post("login", { idToken: "unverified" })).status, 503);
  const events = [
    ...Array.from({ length: 9 }, (_, i) => ({
      id: "win-" + i,
      type: "bot",
      difficulty: "expert",
      economy: 2,
      durationMs: 8400,
      won: true,
      kp: 1e7,
    })),
    { id: "2", type: "buy", item: "senja", economy: 2 },
    {
      id: "3",
      type: "equip",
      name: "Awan",
      skin: "senja",
      kite: "petir",
      rating: 5000,
    },
    { id: "4", type: "bot", durationMs: 11, won: true },
    { id: "5", type: "equip", trail: "emas" },
    { id: "6", type: "equip", name: "<bad>" },
    { id: "7", type: "upgrade", stat: "attack" },
  ];
  for (let i = 0; i < 2; i++) {
    const result = await (await post("sync", { events })).json();
    assert.deepEqual(
      result.accepted,
      events.slice(0, 11).map((e) => e.id),
    );
    assert.deepEqual(
      result.rejected.map((r) => r.id),
      ["4", "5", "6", "7"],
    );
    assert.equal(result.profile.kp, 20);
    assert.equal(result.profile.rating, 1000);
    assert.equal(result.profile.name, "Awan");
    assert.equal(result.profile.skin, "senja");
    assert.equal(result.profile.botWins, 9);
  }
  assert.equal((await post("logout", {})).status, 200);
  assert.equal(
    (await fetch(origin + "/api/me", { headers: auth })).status,
    401,
  );
});
test("SQLite persists verified subject, session digest and one-time settlement across opens", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "kite-test-"));
  let store;
  t.after(() => {
    store?.close();
    rmSync(dir, { recursive: true, force: true });
  });
  store = openStore(dir);
  const a = store.signIn("sameSubject"),
    b = store.signIn("opponent");
  assert.equal(a.fresh, true);
  const ids = [a.profile.id, b.profile.id];
  store.sync(ids[0], [{ id: "upgrade", type: "upgrade", stat: "charge" }]);
  store.finish("match-a", "match", ids, 0, "normal");
  store.close();
  store = openStore(dir);
  const again = store.signIn("sameSubject");
  assert.equal(again.fresh, false);
  assert.equal(again.profile.id, a.profile.id);
  assert.equal(store.session(a.token).player, ids[0]);
  store.finish("match-a", "match", ids, 1, "normal");
  assert.equal(store.profile(ids[0]).kp, 300);
  assert.equal(store.profile(ids[0]).wins, 1);
  assert.equal(store.profile(ids[1]).losses, 1);
  assert.equal(store.profile(ids[0]).upgrades.charge, 1);
  assert.equal(store.pending(ids[1]).winner, 0);
  store.ack(ids[1], "match-a");
  assert.equal(store.pending(ids[1]), undefined);
});
test("Invite approval, equalized friend duel, reconnect, rematch and no competitive rewards", async (t) => {
  const { advance, alice, bob, connect, store } = await setup(t);
  store.sync(alice.profile.id, [
    { type: "upgrade", stat: "attack", id: "upgrade" },
  ]);
  const a = await connect(alice);
  let b = await connect(bob);
  a.send("create");
  const room = await a.get("room");
  assert.match(room.code, /^[A-Z2-9]{6}$/);
  b.send("join", { code: room.code });
  await b.get("waiting");
  await a.get("request");
  a.send("accept");
  const first = await a.get("paired");
  await b.get("paired");
  assert.equal(first.players[0].upgrades.attack, 0);
  assert.equal(first.mode, "friend");
  const [initial, other] = await start(a, b, advance);
  assert.deepEqual(initial, other);
  a.send("input", { action: "tap", seq: 1, side: 1, damage: 1000 });
  const hit = (m) => m.events.some((ev) => ev.kind === "hit");
  const snap = await a.get("state", hit);
  assert.deepEqual(snap, await b.get("state", hit));
  assert.ok(snap.meter > 300 && snap.meter < 320);
  b.socket.terminate();
  assert.equal((await a.get("paused")).seconds, 60);
  advance(18000);
  await a.get("paused", (m) => m.seconds === 42);
  b = await connect(bob);
  assert.equal((await b.get("paired")).matchId, first.matchId);
  const [, resumed] = await start(a, b, advance);
  assert.equal(resumed.meter, snap.meter);
  assert.deepEqual(resumed.events, []);
  b.socket.terminate();
  assert.equal((await a.get("paused", (m) => m.seconds <= 42)).seconds, 42);
  advance(42001);
  const result = await a.get("result");
  assert.equal(result.winner, 0);
  assert.equal(result.reason, "disconnect");
  assert.equal(result.profile.kp, 200);
  assert.equal(result.profile.rating, 1000);
  assert.deepEqual(store.ranking(), []);
  b = await connect(bob);
  assert.equal((await b.get("result")).matchId, result.matchId);
  a.send("rematch");
  await b.get("rematch", (m) => m.status === "requested");
  b.send("rematch");
  assert.notEqual((await a.get("paired")).matchId, first.matchId);
});
test("Queue rejects level differences over three, times out, then allows matched play and surrender", async (t) => {
  const { advance, alice, bob, connect, store } = await setup(t);
  const wins = Array.from({ length: 10 }, (_, i) => ({
    id: "b" + i,
    type: "bot",
    won: true,
    durationMs: 7400,
  }));
  assert.equal(store.sync(alice.profile.id, wins).profile.level, 5);
  const a = await connect(alice),
    b = await connect(bob);
  a.send("queue");
  b.send("queue");
  await a.get("queued");
  await b.get("queued");
  advance(15500);
  assert.equal((await a.get("queued", (m) => m.min === 2)).max, 8);
  advance(15000);
  await a.get("noMatch");
  await b.get("noMatch");
  store.sync(bob.profile.id, wins.slice(0, 2));
  a.send("queue");
  b.send("queue");
  await a.get("queued");
  await b.get("queued");
  advance(15001);
  const first = await a.get("paired");
  await b.get("paired");
  assert.equal(first.mode, "match");
  await start(a, b, advance);
  b.send("surrender");
  const result = await a.get("result");
  assert.equal(result.winner, first.side);
  assert.equal(result.reward.kp, 100);
  assert.equal(result.profile.rating, 1016);
  assert.equal((await b.get("result")).profile.rating, 984);
  assert.equal(store.ranking().length, 2);
});

test("Browser bridge plays a real scored match, receives state, syncs and restores a stored session", async (t) => {
  const { origin, advance, alice, bob, connect, store } = await setup(t);
  const globals = ["location", "localStorage"];
  const old = globals.map((k) =>
    Object.getOwnPropertyDescriptor(globalThis, k),
  );
  t.after(() =>
    globals.forEach((k, i) => {
      if (old[i]) Object.defineProperty(globalThis, k, old[i]);
      else delete globalThis[k];
    }),
  );
  let stored = alice.token;
  Object.defineProperty(globalThis, "location", {
    value: { origin },
    configurable: true,
  });
  Object.defineProperty(globalThis, "localStorage", {
    value: {
      getItem: () => stored,
      setItem: (k, v) => {
        stored = v;
      },
      removeItem: () => {
        stored = "";
      },
    },
    configurable: true,
  });
  const { net } = await import("../web/network.js?integration");
  t.after(() => net.close());
  assert.equal((await net.me()).profile.id, alice.profile.id);
  await net.sync(
    Array.from({ length: 5 }, (_, i) => ({
      type: "bot",
      id: "setup-" + i,
      economy: 2,
      difficulty: "expert",
      won: true,
      durationMs: 14000,
    })),
  );
  const bought = await net.buy("es", "buy-1");
  assert.equal(bought.profile.kp, 100);
  assert.equal(
    (await net.save({ trail: "es", avatar: 1, kite: "pari" })).profile.trail,
    "es",
  );
  const events = [];
  net.on((m) => events.push(m));
  const waitFor = async (type) => {
    const end = Date.now() + 6000;
    while (Date.now() < end) {
      const i = events.findIndex((m) => m.type === type);
      if (i !== -1) return events.splice(i, 1)[0];
      await delay(10);
    }
    throw Error("No " + type);
  };
  const b = await connect(bob);
  await net.connect();
  assert.ok(net.connected);
  net.queue();
  b.send("queue");
  await waitFor("queued");
  await b.get("queued");
  // The five wins needed for a trail also moved this player above level 1.
  advance(15001);
  const paired = await waitFor("paired");
  await b.get("paired");
  net.send({ type: "ready" });
  b.send("ready");
  await waitFor("countdown");
  advance(3000);
  await waitFor("state");
  // Even a very high sequence from the other player must not block local inputs.
  b.send("input", { action: "tap", seq: 2147483647 });
  await waitFor("state");
  for (let i = 0; i < 7 && !events.some((m) => m.type === "result"); i++) {
    for (let j = 0; j < 8; j++) net.input("tap");
    net.input("skill1");
    for (let j = 0; j < 12 && !events.some((m) => m.type === "result"); j++)
      await delay(100);
  }
  const result = await waitFor("result"),
    other = await b.get("result");
  assert.equal(result.winner, paired.side);
  assert.equal(result.matchId, other.matchId);
  assert.equal(result.reason, "normal");
  assert.equal(result.profile.kp, 200);
  assert.equal((await net.ranking()).players[0].id, alice.profile.id);
  assert.equal((await net.me()).profile.wins, 1);
  assert.equal(store.pending(alice.profile.id), undefined);
  await net.logout();
  assert.equal(stored, "");
});
