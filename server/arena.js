import { randomInt, randomUUID } from "node:crypto";
import { WebSocketServer, WebSocket } from "ws";
import {
  createCombat,
  stepCombat,
  snapshotCombat,
  ACTIONS,
  TICK_MS,
} from "../shared/combat.js";
import { publicPlayer } from "./store.js";

const ttl = 5 * 60_000,
  queueLimit = 30_000,
  prepareLimit = 10_000,
  pauseLimit = 60_000;
const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const invite = () =>
  Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join(
    "",
  );
function write(ws, object) {
  if (ws?.readyState !== WebSocket.OPEN) return;
  if (ws.bufferedAmount > 256 * 1024) {
    ws.terminate();
    return;
  }
  ws.send(JSON.stringify(object));
}
export function attachArena(
  http,
  store,
  allowedOrigin,
  { now = Date.now } = {},
) {
  const wss = new WebSocketServer({
    noServer: true,
    clientTracking: true,
    maxPayload: 2048,
    perMessageDeflate: false,
  });
  const clients = new Map(),
    rooms = new Map(),
    invited = new Map(),
    queue = new Map(),
    active = new Map(),
    duels = new Set(),
    rematches = new Map(),
    guesses = new Map();
  const send = (id, msg) => write(clients.get(id), msg);
  const fail = (id, message) => send(id, { type: "error", message });
  const player = (id) => publicPlayer(store.profile(id));
  const busy = (id) => active.has(id) || invited.has(id) || queue.has(id);
  function releaseRoom(room, reason) {
    rooms.delete(room.code);
    for (const id of [room.host, room.guest])
      if (id) {
        invited.delete(id);
        if (reason) send(id, { type: "cancelled", reason });
      }
  }
  function clearRematch(id, notify = false) {
    const r = rematches.get(id);
    if (!r) return;
    for (const pid of r.ids) {
      rematches.delete(pid);
      if (notify && r.ask)
        send(pid, { type: "cancelled", reason: "Tanding ulang dibatalkan." });
    }
  }
  function cancel(id) {
    if (queue.delete(id)) {
      send(id, { type: "cancelled", reason: "Pencarian dihentikan." });
      return;
    }
    if (invited.has(id)) return releaseRoom(invited.get(id), "Ruang ditutup.");
    if (rematches.has(id)) return clearRematch(id, true);
    const d = active.get(id);
    if (d && !d.started) return finish(d, null, "cancelled");
    if (d) fail(id, "Duel aktif. Pilih Menyerah untuk keluar.");
  }
  const multicast = (d, msg) => d.ids.forEach((id) => send(id, msg));
  function paired(d, side) {
    send(d.ids[side], {
      type: "paired",
      mode: d.mode,
      matchId: d.id,
      side,
      players: d.players,
    });
  }
  function pair(ids, mode) {
    const players = ids.map((id) =>
      mode === "friend"
        ? {
            ...player(id),
            level: 1,
            upgrades: { attack: 0, defense: 0, charge: 0 },
          }
        : player(id),
    );
    const d = {
      id: randomUUID(),
      ids,
      players,
      mode,
      combat: createCombat(players, randomUUID()),
      inputs: [],
      ready: new Set(),
      prepareUntil: now() + prepareLimit,
      phase: "preparing",
      started: false,
      disconnected: [0, 0],
      remaining: [pauseLimit, pauseLimit],
      lastSecond: null,
    };
    duels.add(d);
    ids.forEach((id, side) => {
      queue.delete(id);
      clearRematch(id);
      active.set(id, d);
      paired(d, side);
    });
  }
  function finish(d, winner, reason) {
    if (!duels.has(d)) return;
    const results = store.finish(d.id, d.mode, d.ids, winner, reason);
    duels.delete(d);
    const replay =
      d.mode === "friend" && winner !== null
        ? { ids: d.ids, end: now() + 20000, ask: null }
        : null;
    d.ids.forEach((id, side) => {
      active.delete(id);
      if (replay) rematches.set(id, replay);
      send(id, results[side]);
    });
  }
  function countdown(d) {
    if (d.phase === "countdown" || d.phase === "active" || d.ready.size !== 2)
      return;
    d.phase = "countdown";
    d.start = now() + 3000;
    d.lastSecond = 3;
    multicast(d, { type: "countdown", seconds: 3 });
  }
  function paused(d, t) {
    if (d.phase !== "paused") return;
    const lost = [0, 1].filter((i) => d.disconnected[i]);
    if (!lost.length) return;
    const left = (i) => d.remaining[i] - (t - d.disconnected[i]);
    const side = lost.sort((a, b) => left(a) - left(b))[0];
    if (left(side) <= 0) {
      if (lost.length === 2) finish(d, null, "cancelled");
      else finish(d, 1 - side, "disconnect");
      return;
    }
    const seconds = Math.ceil(left(side) / 1000);
    if (d.lastSecond !== seconds) {
      multicast(d, { type: "paused", side, seconds });
      d.lastSecond = seconds;
    }
  }
  function lostConnection(id) {
    const d = active.get(id);
    if (!d) {
      queue.delete(id);
      if (invited.has(id))
        releaseRoom(invited.get(id), "Koneksi ruang terputus.");
      return;
    }
    if (!d.started) return finish(d, null, "cancelled");
    const i = d.ids.indexOf(id);
    d.inputs = [];
    d.ready.delete(id);
    d.phase = "paused";
    d.lastSecond = null;
    d.disconnected[i] ||= now();
    paused(d, now());
  }
  function ready(id) {
    const d = active.get(id);
    if (!d || d.phase === "active" || d.ready.has(id)) return;
    const side = d.ids.indexOf(id);
    if (d.disconnected[side]) {
      const time = now();
      paused(d, time);
      if (!active.has(id)) return;
      d.remaining[side] -= time - d.disconnected[side];
      d.disconnected[side] = 0;
    }
    d.ready.add(id);
    if (d.phase === "paused" && d.ready.size === 1) {
      d.lastSecond = null;
      paused(d, now());
    }
    countdown(d);
  }
  function queueRange(id, entry, t) {
    const elapsed = t - entry.time;
    const radius = elapsed < 5000 ? 0 : elapsed < 15000 ? 1 : 3;
    if (radius !== entry.radius) {
      entry.radius = radius;
      send(id, {
        type: "queued",
        min: Math.max(1, entry.level - radius),
        max: Math.min(30, entry.level + radius),
      });
    }
  }
  function matchQueue(t) {
    for (const [id, a] of queue) {
      if (t - a.time >= queueLimit) {
        queue.delete(id);
        send(id, { type: "noMatch" });
        continue;
      }
      queueRange(id, a, t);
    }
    for (const [id, a] of queue) {
      let best = null,
        distance = Infinity;
      for (const [other, b] of queue) {
        if (id === other) continue;
        const diff = Math.abs(a.level - b.level);
        if (diff > Math.min(a.radius, b.radius, 3)) continue;
        const score =
          diff * 1e6 +
          100 * Math.abs(a.power - b.power) +
          Math.abs(a.rating - b.rating);
        if (score < distance) {
          distance = score;
          best = other;
        }
      }
      if (best) pair([id, best], "match");
    }
  }
  function openRoom(id) {
    let code;
    do {
      code = invite();
    } while (rooms.has(code));
    const room = { host: id, guest: null, code, expiresAt: now() + ttl };
    rooms.set(code, room);
    invited.set(id, room);
    send(id, { type: "room", code, expiresAt: room.expiresAt });
  }
  function handle(id, m) {
    const d = active.get(id);
    if (m.type === "ack") {
      if (typeof m.matchId === "string") store.ack(id, m.matchId);
      return;
    }
    if (m.type === "cancel") return cancel(id);
    if (d) {
      const side = d.ids.indexOf(id);
      if (m.type === "ready") return ready(id);
      if (m.type === "surrender")
        return d.started
          ? finish(d, 1 - side, "surrender")
          : finish(d, null, "cancelled");
      if (
        m.type === "input" &&
        d.phase === "active" &&
        ACTIONS.includes(m.action) &&
        d.inputs.length < 24
      ) {
        if (m.matchId && m.matchId !== d.id) return;
        const seq = m.seq;
        if (
          seq !== undefined &&
          (!Number.isSafeInteger(seq) || seq < 0 || seq > 2147483647)
        )
          return;
        d.inputs.push({ side, action: m.action, seq });
      }
      return;
    }
    const room = invited.get(id);
    if (
      room &&
      room.host === id &&
      room.guest &&
      (m.type === "accept" || m.type === "reject")
    ) {
      if (now() >= room.expiresAt)
        return releaseRoom(room, "Kode kedaluwarsa.");
      if (m.type === "reject") {
        send(room.guest, { type: "cancelled", reason: "Undangan ditolak." });
        releaseRoom(room);
        return openRoom(id);
      }
      releaseRoom(room);
      return pair([id, room.guest], "friend");
    }
    if (m.type === "input" || m.type === "ready") return;
    if (busy(id))
      return fail(id, "Selesaikan atau batalkan pencarian sebelumnya.");
    if (m.type === "rematch") {
      const replay = rematches.get(id);
      if (
        !replay ||
        now() >= replay.end ||
        !replay.ids.every((pid) => clients.has(pid) && !busy(pid))
      )
        return fail(id, "Tanding ulang tidak tersedia. Buat ruang baru.");
      if (replay.ask && replay.ask !== id) return pair(replay.ids, "friend");
      replay.ask = id;
      for (const pid of replay.ids)
        send(pid, {
          type: "rematch",
          status: pid === id ? "waiting" : "requested",
        });
      return;
    }
    clearRematch(id, true);
    if (m.type === "create") return openRoom(id);
    if (m.type === "join") {
      const count = guesses.get(id) || { n: 0, until: now() + 60000 };
      guesses.set(id, count);
      if (++count.n > 12)
        return fail(id, "Terlalu banyak percobaan. Tunggu sebentar.");
      const code =
        typeof m.code === "string" ? m.code.trim().toUpperCase() : "";
      const target = rooms.get(code);
      if (
        !target ||
        target.guest ||
        target.host === id ||
        now() >= target.expiresAt
      )
        return fail(id, "Ruang penuh atau kode tidak berlaku.");
      target.guest = id;
      invited.set(id, target);
      send(id, { type: "waiting", player: player(target.host) });
      return send(target.host, { type: "request", player: player(id) });
    }
    if (m.type === "queue") {
      const p = player(id),
        entry = {
          time: now(),
          level: p.level,
          rating: p.rating,
          power: Object.values(p.upgrades).reduce((a, b) => a + b, 0),
        };
      queue.set(id, entry);
      queueRange(id, entry, now());
      return;
    }
    fail(id, "Perintah tidak dikenali.");
  }
  function tick() {
    const t = now();
    for (const d of duels) {
      if (d.phase === "preparing") {
        if (t >= d.prepareUntil) finish(d, null, "cancelled");
      } else if (d.phase === "paused") paused(d, t);
      else if (d.phase === "countdown") {
        const seconds = Math.ceil((d.start - t) / 1000);
        if (seconds <= 0) {
          d.phase = "active";
          d.started = true;
          multicast(d, {
            type: "state",
            matchId: d.id,
            ...snapshotCombat(d.combat),
            events: [],
          });
        } else if (seconds !== d.lastSecond) {
          d.lastSecond = seconds;
          multicast(d, { type: "countdown", seconds });
        }
      } else {
        const snap = stepCombat(d.combat, d.inputs);
        d.inputs = [];
        if (snap.events.length || snap.tick % 4 === 0 || snap.winner !== null)
          multicast(d, { type: "state", matchId: d.id, ...snap });
        if (snap.winner !== null) finish(d, snap.winner, "normal");
      }
    }
  }
  function maintenance() {
    const t = now();
    if (queue.size) matchQueue(t);
    for (const room of rooms.values())
      if (t >= room.expiresAt) releaseRoom(room, "Kode kedaluwarsa.");
    for (const [id, g] of guesses) if (t >= g.until) guesses.delete(id);
    for (const [id, r] of rematches) if (t >= r.end) clearRematch(id, true);
  }
  http.on("upgrade", (req, socket, head) => {
    if (req.url !== "/ws" || !allowedOrigin(req) || wss.clients.size >= 1000)
      return socket.destroy();
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws));
  });
  wss.on("connection", (ws) => {
    ws.alive = true;
    ws.on("pong", () => {
      ws.alive = true;
    });
    ws.on("error", () => ws.terminate());
    const deadline = setTimeout(() => {
      if (!ws.player) ws.terminate();
    }, 8000);
    let rate = 0,
      epoch = now();
    ws.on("close", () => {
      clearTimeout(deadline);
      if (ws.player && clients.get(ws.player) === ws) {
        clients.delete(ws.player);
        if (!closing) lostConnection(ws.player);
      }
    });
    ws.on("message", (raw, binary) => {
      if (closing || ws.readyState !== WebSocket.OPEN) return;
      if (now() - epoch >= 1000) {
        epoch = now();
        rate = 0;
      }
      if (binary || ++rate > 90) return ws.close(1008);
      let m;
      try {
        m = JSON.parse(raw.toString());
      } catch {
        return ws.close(1008);
      }
      if (!m || typeof m.type !== "string") return ws.close(1008);
      if (ws.player) {
        if (clients.get(ws.player) !== ws) return;
        if (ws.expires <= now()) return ws.close(4401);
        return handle(ws.player, m);
      }
      const session = m.type === "auth" && store.session(m.token);
      if (!session) return ws.close(4401);
      clearTimeout(deadline);
      const id = session.player;
      if (clients.has(id)) {
        write(ws, {
          type: "error",
          message: "Akun masih terhubung di perangkat lain.",
        });
        return ws.close(4409);
      }
      ws.player = id;
      ws.expires = session.expires;
      clients.set(id, ws);
      send(id, { type: "online" });
      const d = active.get(id);
      if (d) paired(d, d.ids.indexOf(id));
      else {
        const result = store.pending(id);
        if (result) send(id, result);
      }
    });
  });
  let closing = false;
  const timers = [
    setInterval(tick, TICK_MS),
    setInterval(maintenance, 250),
    setInterval(() => {
      for (const ws of wss.clients) {
        if (!ws.alive || ws.expires <= now()) ws.terminate();
        else {
          ws.alive = false;
          ws.ping();
        }
      }
    }, 5000),
  ];
  return {
    busy,
    disconnect(id) {
      clients.get(id)?.close(4401);
    },
    close() {
      closing = true;
      timers.forEach(clearInterval);
      for (const ws of wss.clients) ws.terminate();
      wss.close();
    },
  };
}
