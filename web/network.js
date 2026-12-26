// One authenticated channel for the current account. Tokens never go in URLs.
const native =
  globalThis.Capacitor?.isNativePlatform?.() ||
  location.origin === "https://localhost";
const api = native ? "https://kite-battle.my.id" : location.origin;
const key = "kite.session.v1";
let token = "";
try {
  token = localStorage.getItem(key) || "";
} catch {
  /* memory only */
}
function remember(value) {
  token = value;
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch {
    /* memory only */
  }
}
async function request(path, data, auth = true) {
  const headers = {};
  if (auth && token) headers.Authorization = "Bearer " + token;
  if (data) headers["Content-Type"] = "application/json";
  const req = await fetch(api + "/api/" + path, {
    method: data ? "POST" : "GET",
    headers,
    body: data ? JSON.stringify(data) : undefined,
    cache: "no-store",
    redirect: "error",
    credentials: "omit",
    signal: AbortSignal.timeout(18000),
  });
  let json;
  try {
    json = await req.json();
  } catch {
    throw Error("Server game belum siap.");
  }
  if (!req.ok) {
    if (
      [401, 403].includes(req.status) &&
      auth &&
      headers.Authorization === "Bearer " + token
    ) {
      disconnect();
      remember("");
      emit({ type: "sessionExpired" });
    }
    throw Object.assign(Error(json.message || "Permintaan gagal."), {
      status: req.status,
    });
  }
  return json;
}
const listeners = new Set();
const emit = (msg) => {
  for (const listener of [...listeners])
    try {
      listener(msg);
    } catch (e) {
      console.error("Penerima pesan game gagal", e);
    }
};
let socket,
  pending,
  reconnect,
  tries = 0,
  live = false,
  intent = false,
  seq = 0;
function disconnect() {
  intent = false;
  clearTimeout(reconnect);
  live = false;
  tries = 0;
  const prev = socket;
  socket = null;
  pending = null;
  prev?.close();
}
function connect() {
  if (live) return Promise.resolve();
  if (pending) return pending;
  if (!token) return Promise.reject(Error("Hubungkan akun terlebih dahulu."));
  clearTimeout(reconnect);
  intent = true;
  pending = new Promise((resolve, reject) => {
    const ws = (socket = new WebSocket(api.replace(/^http/, "ws") + "/ws"));
    const timeout = setTimeout(() => ws.close(), 12000);
    let authenticated = false,
      side;
    ws.onopen = () => {
      if (socket === ws) ws.send(JSON.stringify({ type: "auth", token }));
    };
    ws.onmessage = (e) => {
      if (socket !== ws) return;
      let msg;
      try {
        msg = JSON.parse(e.data);
      } catch {
        return;
      }
      if (msg.type === "online") {
        clearTimeout(timeout);
        authenticated = live = true;
        tries = 0;
        pending = null;
        resolve();
      }
      if (msg.type === "paired") {
        side = msg.side;
        seq = 0;
      }
      // The opposite player's input sequence is not related to this device.
      if (msg.type === "state" && Number.isSafeInteger(msg.seq?.[side]))
        seq = Math.max(seq, msg.seq[side]);
      if (msg.type === "error" && !authenticated) reject(Error(msg.message));
      emit(msg);
      if (msg.type === "result") send("ack", { matchId: msg.matchId });
    };
    ws.onclose = (e) => {
      clearTimeout(timeout);
      if (!authenticated) reject(Error("Tidak bisa terhubung ke arena."));
      if (socket !== ws) return;
      pending = null;
      live = false;
      socket = null;
      if (e.code === 4401) remember("");
      if ([4401, 4409, 1008].includes(e.code)) intent = false;
      if (intent)
        reconnect = setTimeout(
          () => connect().catch(() => {}),
          Math.min(4000, 500 * 2 ** tries++),
        );
      emit({ type: "offline", code: e.code, retry: intent });
    };
  });
  return pending;
}
function send(type, data = {}) {
  if (!live || socket?.readyState !== WebSocket.OPEN) return false;
  socket.send(
    JSON.stringify(typeof type === "object" ? type : { ...data, type }),
  );
  return true;
}
async function sync(events, playerId) {
  const accepted = [],
    rejected = [],
    initial = token;
  let profile;
  if (!events.length) return { ...(await request("me")), accepted, rejected };
  for (let offset = 0; offset < events.length; offset += 100) {
    if (!initial || initial !== token)
      throw Error("Sesi berubah saat menyimpan.");
    const item = await request("sync", {
      playerId,
      events: events.slice(offset, offset + 100),
    });
    profile = item.profile;
    accepted.push(...item.accepted);
    rejected.push(...item.rejected);
  }
  return { profile, accepted, rejected };
}
async function single(data, id = crypto.randomUUID()) {
  const res = await sync([{ ...data, id }]);
  if (res.rejected.length) throw Error(res.rejected[0].reason);
  return { profile: res.profile };
}
export const net = {
  get token() {
    return token;
  },
  get connected() {
    return live;
  },
  config: () => request("config", null, false),
  async login(idToken) {
    const res = await request("login", { idToken }, false);
    disconnect();
    remember(res.token);
    return { profile: res.profile, fresh: res.fresh, expiresAt: res.expiresAt };
  },
  async logout() {
    disconnect();
    try {
      if (token) await request("logout", {});
    } finally {
      remember("");
    }
  },
  forget() {
    disconnect();
    remember("");
  },
  me: () => request("me"),
  sync,
  save: (patch, id) => single({ ...patch, type: "equip" }, id),
  buy: (item, id) => single({ type: "buy", item, economy: 2 }, id),
  upgrade: (stat, id) => single({ type: "upgrade", stat }, id),
  ranking: () => request("ranking", null, false),
  on(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  connect,
  close: disconnect,
  send,
  create: () => send("create"),
  join: (code) => send("join", { code }),
  accept: () => send("accept"),
  reject: () => send("reject"),
  queue: () => send("queue"),
  cancel: () => send("cancel"),
  ready: () => send("ready"),
  input: (action) => send("input", { action, seq: ++seq }),
  surrender: () => send("surrender"),
  rematch: () => send("rematch"),
};
