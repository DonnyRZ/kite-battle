import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createService } from "./index.js";

test("Account queue survives offline reload, isolation, stale purchase, lost reply and expired session", async (t) => {
  const app = createService({ directory: ":memory:", clientId: "" });
  app.server.listen(0, "127.0.0.1");
  await once(app.server, "listening");
  const origin = "http://127.0.0.1:" + app.server.address().port;
  const user = app.store.signIn("one"),
    other = app.store.signIn("two");
  const values = new Map([["kite.session.v1", user.token]]);
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (k, v) => values.set(k, v),
    removeItem: (k) => values.delete(k),
  };
  const original = globalThis.fetch;
  let online = true,
    dropReply = false;
  const globals = ["location", "localStorage", "navigator", "fetch"];
  const previous = globals.map((k) =>
    Object.getOwnPropertyDescriptor(globalThis, k),
  );
  const inject = (k, value) =>
    Object.defineProperty(globalThis, k, { value, configurable: true });
  inject("location", { origin });
  inject("localStorage", storage);
  inject("navigator", {
    get onLine() {
      return online;
    },
  });
  inject("fetch", async (...args) => {
    if (!online) throw new TypeError("offline");
    const response = await original(...args);
    if (dropReply && args[0].endsWith("/sync")) {
      dropReply = false;
      await response.text();
      throw new TypeError("lost reply");
    }
    return response;
  });
  t.after(async () => {
    await app.close();
    globals.forEach((k, i) => {
      if (previous[i]) Object.defineProperty(globalThis, k, previous[i]);
      else delete globalThis[k];
    });
  });
  const { net } = await import("../web/network.js");
  const { account } = await import("../web/account.js");
  const updates = [];
  account.onChange((m) => updates.push(m));
  assert.equal((await account.restore()).kp, 500);
  online = false;
  const ev = {
    id: "persist-1",
    type: "bot",
    difficulty: "expert",
    won: true,
    durationMs: 6000,
  };
  assert.equal(account.act(ev).kp, 580);
  assert.equal(account.act(ev).kp, 580);
  assert.equal(account.pending, 1);
  assert.equal((await account.restore()).kp, 580);
  assert.equal(account.pending, 1);
  online = true;
  dropReply = true;
  await assert.rejects(account.flush(), /lost reply/);
  assert.equal(app.store.profile(user.profile.id).kp, 580);
  assert.equal(account.pending, 1);
  assert.equal((await account.flush()).kp, 580);
  assert.equal(account.pending, 0);
  assert.throws(() => account.accept(other.profile), /akun lain/);
  assert.equal(account.profile.id, user.profile.id);
  online = false;
  account.act({ type: "upgrade", stat: "attack" });
  assert.equal(account.profile.kp, 280);
  app.store.sync(user.profile.id, [
    ...Array.from({ length: 4 }, (_, i) => ({
      ...ev,
      id: "elsewhere-" + i,
      economy: 2,
    })),
    { id: "elsewhere", type: "buy", item: "es", economy: 2 },
  ]);
  online = true;
  await assert.rejects(account.flush(), /Tinjau/);
  assert.equal(account.conflicts, 1);
  assert.equal(account.cloud.kp, 100);
  assert.equal(account.profile.kp, 280);
  assert.throws(() => account.act(ev), /Tinjau/);
  assert.equal((await account.useCloud()).kp, 100);
  assert.ok(storage.getItem("kite.backup.v1." + user.profile.id));
  assert.equal(account.conflicts, 0);
  online = false;
  account.act({
    type: "bot",
    difficulty: "normal",
    won: false,
    durationMs: 7000,
  });
  assert.equal(account.pending, 1);
  for (let i = 0; i < 9; i++) account.act({ ...ev, id: "offline-" + i });
  assert.equal(account.act({ type: "buy", item: "kunang" }).kp, 20);
  const queued = JSON.parse(
    storage.getItem("kite.account.v1." + user.profile.id),
  ).queue;
  assert.equal(queued.length, 11);
  assert.ok(queued.every((event) => event.economy === 2));
  app.store.logout(user.token);
  online = true;
  await assert.rejects(account.flush(), (e) => e.status === 401);
  assert.equal(account.profile, null);
  assert.equal(net.token, "");
  assert.ok(updates.some((m) => m.expired));
  assert.ok(
    JSON.parse(storage.getItem("kite.account.v1." + user.profile.id)).queue
      .length,
  );
  assert.equal(await account.restore(), null);
});
