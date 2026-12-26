// Guest saves are separate. An offline cache is bound to a previously verified, unexpired session.
// A cached profile can drive local play, but never authorizes online actions.
import { net } from "./network.js";
import { applyEvent } from "../shared/progression.js";

const binding = "kite.binding.v1";
const profileKey = (id) => "kite.account.v1." + id;
const expiredMessage = "Sesi berakhir. Masuk lagi untuk menyinkronkan progres.";
const conflictMessage =
  "Ada perubahan yang belum dapat digabungkan. Tinjau progres sebelum melanjutkan.";
function read(key) {
  const raw = localStorage.getItem(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    throw Error("Simpanan akun belum bisa dibaca. Coba lagi.");
  }
}
function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    throw Error("Penyimpanan perangkat penuh atau tidak tersedia.");
  }
}
async function fingerprint(token) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(token),
  );
  return Array.from(new Uint8Array(digest), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
}
function verifiedProfile(p) {
  if (
    typeof p?.id !== "string" ||
    !p.id ||
    !Number.isInteger(p.kp) ||
    !Number.isInteger(p.level) ||
    !Array.isArray(p.owned) ||
    !p.upgrades ||
    typeof p.name !== "string"
  )
    throw Error("Profil tidak lengkap.");
  return p;
}
function cached(id) {
  const data = read(profileKey(id));
  if (
    data &&
    (!Array.isArray(data.queue) ||
      !Array.isArray(data.conflicts) ||
      verifiedProfile(data.profile).id !== id)
  ) {
    throw Error("Simpanan akun tidak cocok. Masuk kembali.");
  }
  return data;
}
const listeners = new Set();
let current = null,
  activeToken = "",
  expiresAt = 0,
  expiryTimer,
  generation = 0,
  syncTask = null;
function publish(extra = {}) {
  const message = {
    profile: current?.profile ?? null,
    pending: current?.queue.length ?? 0,
    conflicts: current?.conflicts.length ?? 0,
    ...extra,
  };
  for (const fn of listeners)
    try {
      fn(message);
    } catch {
      console.error("Pembaruan profil gagal ditampilkan.");
    }
}
function clear() {
  current = null;
  activeToken = "";
  expiresAt = 0;
  generation++;
  syncTask = null;
  clearTimeout(expiryTimer);
}
function expired() {
  clear();
  net.forget();
  try {
    localStorage.removeItem(binding);
  } catch {}
  publish({ expired: true, error: expiredMessage });
}
function timer() {
  clearTimeout(expiryTimer);
  if (Date.now() >= expiresAt) return expired();
  expiryTimer = setTimeout(timer, Math.min(expiresAt - Date.now(), 86400000));
  expiryTimer.unref?.();
}
function valid() {
  if (!current) return false;
  if (!activeToken || activeToken !== net.token || Date.now() >= expiresAt) {
    expired();
    return false;
  }
  return true;
}
function requireCurrent() {
  if (!valid()) throw Error(expiredMessage);
}
function store(next) {
  const key = profileKey(next.profile.id);
  // A tab must not silently overwrite a newer queue from a different tab.
  const latest = cached(next.profile.id);
  if (current && latest && current.version !== latest.version) {
    current = latest;
    throw Error("Progres berubah di tab lain. Coba lagi.");
  }
  const value = { ...next, version: crypto.randomUUID() };
  write(key, value);
  current = value;
}
async function activate(profile, until, epoch) {
  verifiedProfile(profile);
  const token = net.token;
  if (!token || !Number.isFinite(until) || Date.now() >= until)
    throw Error(expiredMessage);
  const hash = await fingerprint(token);
  if (epoch !== generation || net.token !== token)
    throw Error("Sesi berubah. Coba lagi.");
  const local = cached(profile.id);
  // Never apply a speculative local balance on top of a server snapshot.
  // Re-submit original event IDs instead; the server may have committed before a connection loss.
  const useLocal = local && (local.queue.length || local.conflicts.length);
  store(useLocal ? local : { profile, queue: [], conflicts: [] });
  write(binding, { id: profile.id, hash, expiresAt: until });
  activeToken = token;
  expiresAt = until;
  timer();
  publish();
  if (current?.queue.length) background();
  if (current?.conflicts.length) publish({ error: conflictMessage });
  return current?.profile ?? null;
}
async function restore() {
  clear();
  const epoch = generation,
    token = net.token;
  if (!token) return null;
  let online;
  try {
    online = await net.me();
  } catch (e) {
    if (e.status === 401 || e.status === 403) {
      if (epoch === generation) expired();
      return null;
    }
    if (epoch !== generation || token !== net.token) return null;
    // Only fall back on transport failures. Explicit server errors never authenticate a user.
    if (
      !(
        e instanceof TypeError ||
        e.name === "TimeoutError" ||
        e.name === "AbortError"
      )
    )
      throw e;
    const b = read(binding);
    if (
      !b ||
      !b.id ||
      !Number.isFinite(b.expiresAt) ||
      Date.now() >= b.expiresAt ||
      b.hash !== (await fingerprint(token))
    ) {
      if (epoch === generation) expired();
      return null;
    }
    if (epoch !== generation || token !== net.token) return null;
    const local = cached(b.id);
    if (!local) return null;
    current = local;
    activeToken = token;
    expiresAt = b.expiresAt;
    timer();
    publish({ offline: true });
    return current?.profile ?? null;
  }
  return activate(online.profile, online.expiresAt, epoch);
}
async function login(idToken) {
  const result = await net.login(idToken);
  clear();
  return {
    profile: await activate(result.profile, result.expiresAt, generation),
    fresh: result.fresh,
  };
}
async function logout() {
  clear();
  try {
    localStorage.removeItem(binding);
  } catch {}
  publish();
  await net.logout();
}
function act(change) {
  requireCurrent();
  if (current.conflicts.length) throw Error(conflictMessage);
  const event = { ...change, id: change.id ?? crypto.randomUUID() };
  if (current.queue.some((e) => e.id === event.id)) return current.profile;
  // Never rewrite pending purchases that were recorded by an older app.
  if (event.type === "buy" || event.type === "bot") event.economy = 2;
  if (event.type === "upgrade")
    event.from = current.profile.upgrades[event.stat];
  const profile = applyEvent(current.profile, event);
  store({ ...current, profile, queue: [...current.queue, event] });
  publish();
  background();
  return profile;
}
function background() {
  if (globalThis.navigator?.onLine === false) return;
  queueMicrotask(() => {
    if (current && !syncTask) flush().catch(() => {});
  });
}
async function drain(epoch) {
  requireCurrent();
  const id = current.profile.id;
  while (true) {
    if (current.conflicts.length) throw Error(conflictMessage);
    const batch = current.queue.slice(0, 100);
    const response = batch.length ? await net.sync(batch, id) : await net.me();
    if (
      generation !== epoch ||
      !valid() ||
      verifiedProfile(response.profile).id !== id
    )
      throw Error(expiredMessage);
    const done = new Set(response.accepted || []);
    const rejected = new Map(
      (response.rejected || []).map((v) => [v.id, v.reason]),
    );
    if (batch.some((e) => !done.has(e.id) && !rejected.has(e.id)))
      throw Error("Konfirmasi simpan belum lengkap.");
    const conflicts = batch
      .filter((e) => rejected.has(e.id))
      .map((event) => ({ event, reason: rejected.get(event.id) }));
    const queue = current.queue.filter(
      (e) => !done.has(e.id) && !rejected.has(e.id),
    );
    if (conflicts.length) {
      store({ ...current, queue, conflicts, cloud: response.profile });
      throw Error(conflictMessage + " " + conflicts[0].reason);
    }
    if (queue.length) {
      // Include actions made while the previous request was being acknowledged.
      store({ ...current, queue });
      publish();
      continue;
    }
    const profile =
      (current.profile.revision ?? 0) > (response.profile.revision ?? 0)
        ? current.profile
        : response.profile;
    store({ profile, queue: [], conflicts: [] });
    publish();
    return profile;
  }
}
function flush() {
  if (syncTask) return syncTask;
  const epoch = generation;
  syncTask = drain(epoch)
    .catch((e) => {
      if (epoch === generation) {
        if (e.status === 401 || e.status === 403) expired();
        else
          publish({
            error:
              e.status || current?.conflicts.length
                ? e.message
                : "Sinkronisasi tertunda. Coba lagi saat terhubung.",
          });
      }
      throw e;
    })
    .finally(() => {
      if (epoch === generation) syncTask = null;
    });
  return syncTask;
}
function accept(profile) {
  requireCurrent();
  if (verifiedProfile(profile).id !== current.profile.id)
    throw Error("Profil berasal dari akun lain.");
  if (current.queue.length || current.conflicts.length) {
    background();
    return current.profile;
  }
  if ((profile.revision ?? 0) < (current.profile.revision ?? 0))
    return current.profile;
  store({ profile, queue: [], conflicts: [] });
  publish();
  return profile;
}
async function useCloud() {
  requireCurrent();
  const id = current.profile.id,
    epoch = generation;
  const { profile } = await net.me();
  if (epoch !== generation || !valid() || verifiedProfile(profile).id !== id)
    throw Error(expiredMessage);
  if (!current.conflicts.length)
    throw Error("Tidak ada konflik untuk diselesaikan.");
  write("kite.backup.v1." + id, current);
  store({ profile, queue: [], conflicts: [] });
  publish();
  return profile;
}
globalThis.addEventListener?.("online", background);
globalThis.addEventListener?.("storage", (e) => {
  if (current && e.key === "kite.session.v1" && e.newValue !== activeToken) {
    clear();
    net.close();
    publish({
      expired: true,
      error: "Sesi berubah di tab lain. Buka ulang game.",
    });
  }
});
net.on((m) => {
  if (m.type === "sessionExpired" || (m.type === "offline" && m.code === 4401))
    expired();
});
export const account = {
  get profile() {
    return valid() ? current.profile : null;
  },
  get pending() {
    return current?.queue.length ?? 0;
  },
  get conflicts() {
    return current?.conflicts.length ?? 0;
  },
  get cloud() {
    return current?.cloud ?? null;
  },
  onChange(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  login,
  logout,
  restore,
  act,
  flush,
  accept,
  useCloud,
};
