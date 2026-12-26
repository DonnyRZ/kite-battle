import { net } from "./network.js";
import { account } from "./account.js";
import { mountHome } from "./duel/home.js";
import { mountDuel, preloadDuel } from "./duel/index.js";
import { mountLogin } from "./ui/login.js";
import { sfx, sound } from "./ui/audio.js";
import {
  screen,
  dialog,
  home,
  modes,
  toast,
  modal,
  esc,
  btn,
  $,
  icon,
  kites,
  number,
} from "./ui/kit.js";
import { settings, sync, tutorial } from "./ui/settings.js";
import * as pages from "./ui/pages.js";
import { botReward } from "../shared/progression.js";
import {
  botSetup,
  practiceReport,
  botOpponent,
  initialSetup,
} from "./ui/training.js";
import { mountPreviews, shop } from "./ui/showcase.js";
import { bindBack } from "./ui/back.js";

let route = "",
  dispose,
  match,
  duel,
  invitation,
  clock,
  started,
  screenVersion = 0;
let incoming = new URLSearchParams(location.search).get("join");
const views = { home, modes, shop, botSetup, practiceReport, ...pages };
let setup, selectedItem;
const parents = new Map();
function navigate(name, arg) {
  if (name === "ranking" || name === "collection" || name === "shop") {
    if (route !== name && parents.get(route) !== name)
      parents.set(
        name,
        route === "profile" ||
          route === "online" ||
          route === "collection" ||
          route === "modes"
          ? route
          : "home",
      );
  }
  if (name === "shop") selectedItem = arg;
  show(name, arg);
}
const lobby = ["room", "waiting"];
const direct = ["modes", "home", "shop", "profile", "collection", "online"];
function reset(next) {
  sound.scene(next);
  dialog.close();
  dispose?.();
  dispose = null;
  clearInterval(clock);
  screen.replaceChildren();
  route = next;
  screenVersion++;
}
function show(name, ...args) {
  const p = account.profile;
  if (!p) return login();
  if (route === "result" && name !== "duel") net.cancel();
  const refreshing = route === name;
  reset(name);
  screen.innerHTML = views[name](p, ...args);
  if (refreshing)
    screen
      .querySelector(".page")
      ?.getAnimations()
      .forEach((animation) => animation.finish());
  const arrow = screen.querySelector('header [aria-label="Kembali"]');
  if (arrow && parents.has(name)) arrow.dataset.action = parents.get(name);
  dispose = mountPreviews(screen);
  if (name === "home") {
    dispose = mountHome($("#sky"), p);
    screen.insertAdjacentHTML("beforeend", sound.loginButton());
    sound.scene("home");
    update();
  }
}
function login() {
  net.close();
  reset("login");
  parents.clear();
  setup = selectedItem = null;
  dispose = mountLogin(enter);
}
function enter(fresh = false) {
  setup = initialSetup(account.profile);
  show("home");
  if (navigator.onLine) net.connect().catch(() => {});
  if (account.conflicts) return sync();
  if (incoming) {
    const code = incoming;
    incoming = null;
    history.replaceState(history.state, "", location.pathname);
    joinPrompt(code);
  } else if (fresh) tutorial(true);
}
function update() {
  const status = $(".status");
  if (!status || !account.profile) return;
  const ok = navigator.onLine && !account.pending && !account.conflicts;
  status.classList.toggle("off", !ok);
  status.innerHTML =
    icon(ok ? "wifi" : "cloud") +
    (ok
      ? "Online"
      : account.conflicts
        ? "Tinjau"
        : navigator.onLine
          ? "Simpan"
          : "Offline");
  $("#balance").textContent = number(account.profile.kp) + " KP";
}
account.onChange(({ expired, error, conflicts }) => {
  if (expired) login();
  if (error) toast(error);
  update();
  if (conflicts && route !== "duel" && route !== "login" && !dialog.open)
    sync();
});
window.addEventListener("offline", update);
window.addEventListener("online", () => {
  update();
  if (account.profile && !net.connected) net.connect().catch(() => {});
});
function change(event, message = "Tersimpan") {
  account.act(event);
  const y = $(".scroll")?.scrollTop;
  show(route, route === "shop" ? selectedItem : undefined);
  if (y) $(".scroll").scrollTop = y;
  toast(message);
}
function joinPrompt(code = "") {
  modal(
    "Gabung ruang",
    `<label>Kode teman<input id="code" autocomplete="off" autocapitalize="characters" maxlength="6" placeholder="6 karakter" value="${esc(code.slice(0, 6))}"></label>${btn("submitCode", "Gabung", "green", "users")}`,
  );
}
window.addEventListener("kite:join", (e) => {
  if (!e.detail?.code) return;
  if (!account.profile) incoming = e.detail.code;
  else if (!lobby.includes(route) && route !== "duel")
    joinPrompt(e.detail.code);
  else toast("Selesaikan duel atau tutup ruang dulu.");
});
async function onlineAction(action, code) {
  if (!navigator.onLine) return toast("Perlu internet untuk duel online.");
  const epoch = screenVersion;
  await Promise.all([account.flush(), preloadDuel()]);
  if (epoch !== screenVersion) return;
  await net.connect();
  if (epoch !== screenVersion) return;
  if (!net[action](code)) throw Error("Koneksi terputus.");
  dialog.close();
}
function startGame(pair) {
  const p = account.profile;
  const bot = !pair;
  if (!p) return;
  reset("duel");
  const opponent = bot ? botOpponent(p, setup) : pair.players[1 - pair.side];
  const me = bot ? p : pair.players[pair.side];
  match = pair;
  started = performance.now();
  duel = mountDuel(screen, {
    me,
    opponent,
    mode: pair?.mode || "bot",
    training: bot && setup.training,
    difficulty: bot ? setup.difficulty : undefined,
    match: pair,
    send: net.send,
    onExit: exitDuel,
    onFinish: finish,
    onSfx: sfx,
  });
  dispose = () => {
    duel?.destroy();
    duel = null;
    match = null;
  };
}
function exitDuel() {
  if (!match) duel.pause(true);
  modal(
    match ? "Menyerah?" : "Jeda",
    `<p>${match ? "Duel online tetap berjalan. Menyerah dihitung kalah." : "Lanjutkan duel atau kembali tanpa hadiah."}</p>${btn("resume", "Lanjutkan", "green", "play")}${btn("surrender", match ? "Menyerah" : "Keluar duel", "red", "log-out")}`,
    "resume",
  );
}
function finish(data) {
  if (!account.profile) return;
  try {
    if (data.mode === "bot") {
      if (data.training) {
        show("practiceReport", { ...data, opponent: setup.opponent });
        sfx(data.win ? "go" : "skill1");
        return;
      }
      const before = account.profile;
      const after = account.act({
        type: "bot",
        difficulty: data.difficulty,
        won: data.win,
        durationMs: Math.floor(performance.now() - started),
      });
      data.reward = {
        ...botReward(data.difficulty, data.win, before),
        kp: after.kp - before.kp,
      };
    } else {
      account.accept(data.profile);
      data = { ...data, win: data.winner === data.side };
    }
  } catch (error) {
    show("home");
    toast(error.message);
    return;
  }
  show("result", data);
  sfx(data.win ? "go" : "skill1");
}
net.on((m) => {
  if (!account.profile) return;
  if (m.type === "paired") {
    if (duel && m.matchId === match?.matchId) duel.receive(m);
    else startGame(m);
    return;
  }
  if (m.type === "offline" && !m.retry && match) {
    show("home");
    toast("Sesi arena berakhir. Masuk kembali ke arena.");
    return;
  }
  if (duel && match) {
    duel.receive(m);
    return;
  }
  switch (m.type) {
    case "room": {
      invitation = m.code;
      show("room", m.code);
      const tick = () => {
        const s = Math.max(0, Math.ceil((m.expiresAt - Date.now()) / 1000));
        $("#expires").textContent =
          `Berlaku ${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
      };
      tick();
      clock = setInterval(tick, 1000);
      break;
    }
    case "request":
      modal(
        "Tantangan",
        `<p>${esc(m.player.name)} ingin bertanding dengan ${kites[m.player.kite].name}.</p>${btn("accept", "Terima", "green", "check")}${btn("reject", "Tolak", "red", "x")}`,
        "reject",
      );
      break;
    case "waiting":
      show(
        "waiting",
        "Menunggu teman",
        `Menunggu persetujuan ${esc(m.player.name)}`,
      );
      break;
    case "queued":
      show("waiting", "Mencari lawan…", `Pemain level ${m.min} – ${m.max}`);
      break;
    case "noMatch":
      show("online");
      modal(
        "Belum ada lawan",
        btn("queue", "Cari lagi", "green", "refresh-cw") +
          btn("bot", "Lawan bot", "", "bot"),
      );
      break;
    case "cancelled":
      if (lobby.includes(route)) show("online");
      else if (route === "result") dialog.close();
      toast(m.reason);
      break;
    case "result":
      finish(m);
      break;
    case "rematch":
      modal(
        "Tanding ulang",
        m.status === "waiting"
          ? "<p>Menunggu persetujuan lawan…</p>" + btn("cancelReplay", "Batal")
          : `<p>Lawan mengajak duel privat lagi.</p>${btn("rematch", "Terima", "green")}${btn("cancelReplay", "Tolak", "red")}`,
        "cancelReplay",
      );
      break;
    case "offline":
      if (lobby.includes(route)) {
        show("online");
        toast("Koneksi ruang terputus. Silakan coba lagi.");
      }
      break;
    case "error":
      toast(m.message);
      break;
  }
});
async function handle(action, label = "") {
  const [id, a, b] = action.split(":");
  if (id === "close") return dialog.close();
  if (id === "leave") {
    dialog.close();
    leave();
    return;
  }
  if (id === "privacy") return settings(id);
  if (!account.profile) return;
  if (direct.includes(id) || action === "upgrade") return navigate(id);
  switch (id) {
    case "bot":
      return show("botSetup", setup);
    case "tier":
    case "practice":
    case "rival": {
      const field = {
        tier: "difficulty",
        practice: "training",
        rival: "opponent",
      }[id];
      setup = { ...setup, [field]: id === "practice" ? a === "on" : a };
      const y = $(".scroll").scrollTop;
      show("botSetup", setup);
      $(".scroll").scrollTop = y;
      return;
    }
    case "startBot":
      return startGame(null);
    case "preview":
    case "viewItem":
      return navigate("shop", a);
    case "resume":
      dialog.close();
      if (!match) duel?.pause(false);
      return;
    case "surrender":
      if (!match) return show("botSetup", setup);
      if (net.surrender()) dialog.close();
      else toast("Tunggu koneksi pulih.");
      return;
    case "join":
      return joinPrompt();
    case "submitCode": {
      const code = $("#code").value.toUpperCase().trim();
      if (!/^[A-Z0-9]{6}$/.test(code))
        throw Error("Masukkan 6 karakter kode ruang.");
      return onlineAction("join", code);
    }
    case "create":
    case "queue":
      return onlineAction(id);
    case "accept":
    case "reject":
    case "rematch":
      if (!net[id]()) throw Error("Koneksi terputus.");
      dialog.close();
      return;
    case "cancelReplay":
      net.cancel();
      dialog.close();
      return;
    case "cancel":
      net.cancel();
      return show("online");
    case "share":
    case "copy": {
      const url = pages.shareUrl(invitation);
      if (id === "share" && navigator.share)
        return navigator.share({
          title: "Kite Battle",
          text: "Duel denganku! Kode " + invitation,
          url,
        });
      try {
        await navigator.clipboard.writeText(url);
        toast("Tautan disalin.");
      } catch {
        modal(
          "Undangan",
          `<input readonly value="${esc(url)}">${btn("close", "Tutup")}`,
        );
      }
      return;
    }
    case "ranking": {
      const epoch = screenVersion;
      const { players } = await net.ranking();
      if (epoch === screenVersion) navigate("ranking", players);
      return;
    }
    default:
      return settings(id, a, b, {
        show,
        change,
        login,
        home: () => show("home"),
        label,
      });
  }
}
function run(action, label) {
  handle(action, label).catch((e) => {
    if (e.name === "AbortError") return;
    const message =
      e instanceof TypeError
        ? "Periksa koneksi internet dan coba lagi."
        : e.message;
    if (dialog.open) {
      dialog.querySelector(".error")?.remove();
      const note = document.createElement("p");
      note.className = "error";
      note.textContent = message;
      dialog.querySelector(".content").prepend(note);
    } else toast(message);
  });
}
document.addEventListener("click", (e) => {
  const button = e.target.closest("button[data-action]");
  if (!button || button.disabled) return;
  sfx("click");
  run(button.dataset.action, button.textContent);
});
dialog.addEventListener("cancel", (e) => {
  e.preventDefault();
  run(dialog.dataset.close);
});
function back() {
  if (dialog.open) run(dialog.dataset.close);
  else if (route === "duel") exitDuel();
  else {
    const backButton = screen.querySelector('header [aria-label="Kembali"]');
    if (!backButton) return false;
    run(backButton.dataset.action);
  }
  return true;
}
const leave = bindBack({
  back,
  onRelease: () => toast("Tekan Kembali lagi untuk keluar dari tab."),
  confirmExit: () =>
    modal(
      "Keluar game?",
      `<p>Kembali ke layar sebelumnya atau tetap di Kite Battle?</p>${btn("close", "Tetap di game", "green", "play")}${btn("leave", "Keluar game", "red", "log-out")}`,
    ),
});

if (
  "serviceWorker" in navigator &&
  location.origin === "https://kite-battle.my.id"
)
  navigator.serviceWorker
    .register("/sw.js")
    .catch(() => toast("Mode offline belum siap."));
try {
  if (await account.restore()) enter();
  else login();
} catch (e) {
  login();
  toast(e.message);
}
