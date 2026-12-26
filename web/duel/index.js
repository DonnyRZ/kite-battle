import {
  ACTIONS,
  TICK_MS,
  createCombat,
  stepCombat,
  snapshotCombat,
  normalizePlayer,
} from "../../shared/combat.js";
import { botDifficulty, createBot, createDuelStats } from "../../shared/bot.js";
import { createArena, preloadDuel } from "./arena.js";
export { preloadDuel };
const noop = () => {};
const tickDuration = TICK_MS / 1000;
const introDuration = 1.6;

function buildFrame(root, fire, exit) {
  const wrap = document.createElement("div"),
    frame = document.createElement("div");
  wrap.style.cssText =
    "width:100%;height:100%;display:grid;place-items:center;container-type:size;overflow:hidden;touch-action:none;background:#072552";
  frame.style.cssText =
    "position:relative;aspect-ratio:941/1672;width:min(100cqw,56.28cqh);max-width:100%;max-height:100%;isolation:isolate;user-select:none;-webkit-user-select:none";
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-label", "Arena Kampung");
  canvas.width = 941;
  canvas.height = 1672;
  canvas.style.cssText = "display:block;width:100%;height:100%";
  frame.append(canvas);
  const area = (label, x, y, w, h, k) => {
    const b = document.createElement("button");
    b.type = "button";
    b.setAttribute("aria-label", label);
    b.style.cssText =
      "all:unset;display:block;position:absolute;touch-action:none;cursor:pointer;box-sizing:border-box;border-radius:28%;-webkit-tap-highlight-color:transparent;left:" +
      x / 9.41 +
      "%;top:" +
      y / 16.72 +
      "%;width:" +
      w / 9.41 +
      "%;height:" +
      h / 16.72 +
      "%";
    b.onfocus = () => {
      if (b.matches(":focus-visible")) b.style.outline = "3px solid #ffde05";
    };
    b.onblur = () => (b.style.outline = "");
    if (k < 0) b.onclick = exit;
    else {
      b.onpointerdown = (e) => {
        if (e.button === 0) fire(k);
      };
      b.onclick = (e) => {
        if (e.detail === 0) fire(k);
      };
    }
    frame.append(b);
    return b;
  };
  area("Menu duel", 804, 0, 137, 140, -1);
  const buttons = [
    area("Tap Attack", 111, 1400, 681, 266, 0),
    area("Skill 1", 206, 1200, 181, 192, 1),
    area("Skill 2", 387, 1200, 183, 192, 2),
    area("Ulti", 571, 1200, 182, 192, 3),
  ];
  const message = document.createElement("div");
  message.style.cssText =
    "position:absolute;inset:0;display:grid;place-content:center;text-align:center;gap:1em;color:#fff;font:700 18px system-ui;background:#0e4698";
  message.setAttribute("role", "status");
  message.textContent = "Memuat arena Kampung…";
  frame.append(message);
  wrap.append(frame);
  root.replaceChildren(wrap);
  return { canvas, buttons, message, wrap };
}

export function mountDuel(
  root,
  {
    me,
    opponent,
    mode = "bot",
    training = false,
    difficulty = "normal",
    match,
    send = noop,
    onFinish = noop,
    onExit = noop,
    onSfx = noop,
  },
) {
  const local = mode === "bot",
    side = local ? 0 : (match?.side ?? 0);
  const players = [normalizePlayer(me), normalizePlayer(opponent)];
  const sim = local
    ? createCombat(players, Math.floor(Math.random() * 4294967296))
    : null;
  const bot = local ? createBot({ kite: players[1].kite, difficulty }) : null;
  const stats = local ? createDuelStats() : null;
  const resultDuration = local ? 1.5 : 0.86;
  const view = {
    side,
    snap: local ? snapshotCombat(sim) : null,
    banner: "",
    phase: "load",
    introProgress: local ? 0 : 1,
    endProgress: 0,
    win: null,
    training: local && !!training,
    difficulty: local ? botDifficulty(difficulty) : null,
  };
  const frame = buildFrame(root, fire, () => {
    if (!stopped && !final) onExit();
  });
  const inputs = [],
    touches = [];
  let stopped = false,
    paused = false,
    phase = "load",
    arena,
    raf,
    seq = 0,
    last = 0,
    elapsed = 0,
    countdown = 3;
  let visualStart = 0,
    final = null,
    endTime = 0,
    latest = -1,
    hidden = false;
  const safeSfx = (name, kite) => {
    try {
      onSfx(name, kite);
    } catch {
      /* sound is optional */
    }
  };
  function setPhase(name, banner = "") {
    view.phase = phase = name;
    view.banner = banner;
    if (name !== "play") {
      inputs.length = 0;
      touches.length = 0;
    }
  }
  function begin() {
    setPhase("play");
    visualStart = 0.36;
    safeSfx("go");
  }
  function fire(k) {
    if (
      stopped ||
      paused ||
      hidden ||
      !arena ||
      phase !== "play" ||
      view.snap?.winner !== null
    )
      return;
    arena.press(k);
    if (k > 0 && view.snap.energy[side] < 12 * k) {
      arena.note("Perlu " + 12 * k + " energi");
      return;
    }
    if (!k) {
      const now = performance.now();
      while (touches.length && now - touches[0] >= 1000) touches.shift();
      if (touches.length >= 8) return;
      touches.push(now);
      safeSfx("tap");
    }
    const command = { action: ACTIONS[k], seq: ++seq };
    if (local) inputs.push({ ...command, side });
    else if (send({ type: "input", ...command }) === false)
      setPhase("offline", "Menghubungkan kembali…");
  }
  function accept(snap) {
    const fresh = snap.tick > latest;
    if (snap.tick < latest) return;
    latest = snap.tick;
    view.snap = snap;
    seq = Math.max(seq, snap.seq?.[side] ?? 0);
    for (let k = 1; k <= 3; k++)
      frame.buttons[k].setAttribute(
        "aria-disabled",
        String(snap.energy[side] < 12 * k),
      );
    if (!fresh) return;
    let played = "";
    for (const event of snap.events || []) {
      arena.trigger(event);
      if (event.kind === "hit") {
        if (played !== "crit") played = event.crit ? "crit" : "hit";
      } else if (event.kind !== "tap")
        safeSfx(event.kind, players[event.side === side ? 0 : 1].kite);
    }
    if (played) safeSfx(played);
  }
  function settle(result) {
    if (final || stopped) return;
    final = { ...result, mode, win: result.winner === side };
    if (local) {
      final.training = view.training;
      final.difficulty = view.difficulty;
      final.stats = stats.summary();
    }
    endTime = resultDuration;
    view.win = result.winner == null ? null : final.win;
    view.ended = true;
    if (result.winner != null) arena?.end(final.win ? 1 : 0);
    setPhase(
      "end",
      result.reason === "cancelled"
        ? "Duel dibatalkan"
        : final.win
          ? "MENANG!"
          : "KALAH",
    );
    if (!arena || document.hidden) finish();
  }
  function finish() {
    if (stopped) return;
    const outcome = final;
    destroy();
    onFinish(outcome);
  }
  function receive(event) {
    if (stopped || final || local || !event) return;
    if (match?.matchId && event.matchId && event.matchId !== match.matchId)
      return;
    switch (event.type) {
      case "paired":
        if (arena) {
          setPhase("waiting", "Menunggu lawan…");
          send({ type: "ready" });
        }
        break;
      case "countdown":
        if (phase !== "count" || view.banner !== String(event.seconds))
          safeSfx("count");
        setPhase("count", String(event.seconds));
        break;
      case "offline":
        setPhase("offline", "Menghubungkan kembali…");
        break;
      case "paused":
        setPhase(
          "paused",
          (event.side === side ? "Koneksi terputus" : "Lawan terputus") +
            " • " +
            event.seconds +
            " dtk",
        );
        break;
      case "state":
        if (!arena) return;
        if (event.tick < latest) return;
        if (phase !== "play") begin();
        accept(event);
        if (event.winner != null) setPhase("checking", "Memeriksa hasil…");
        break;
      case "result":
        settle(event);
        break;
    }
  }
  function loop(now) {
    if (stopped) return;
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
    last = now;
    if (!paused && !hidden) {
      if (phase === "intro") {
        view.introProgress = Math.min(
          1,
          view.introProgress + dt / introDuration,
        );
        if (view.introProgress === 1) {
          setPhase("count", "3");
          safeSfx("count");
        }
      } else if (phase === "count" && local) {
        const previous = Math.ceil(countdown);
        countdown -= dt;
        if (countdown <= 0) begin();
        else if (Math.ceil(countdown) !== previous) {
          view.banner = String(Math.ceil(countdown));
          safeSfx("count");
        }
      }
      if (phase === "play") {
        if (visualStart > 0) {
          visualStart -= dt;
          view.banner = visualStart > 0 ? "MULAI!" : "";
        }
        if (local) {
          elapsed += dt;
          while (elapsed + 1e-9 >= tickDuration && sim.winner === null) {
            const move = bot(view.snap);
            if (move) inputs.push(move);
            const snap = stepCombat(sim, inputs);
            stats.record(snap);
            accept(snap);
            inputs.length = 0;
            elapsed -= tickDuration;
            if (sim.winner !== null)
              settle({ reason: "normal", winner: sim.winner });
          }
        }
      }
      if (phase === "end") {
        endTime -= dt;
        view.endProgress = Math.min(1, 1 - endTime / resultDuration);
        if (endTime <= 0) {
          finish();
          return;
        }
      }
      if (["intro", "play", "end", "checking"].includes(phase))
        arena.advance(dt);
      arena.draw();
    }
    raf = requestAnimationFrame(loop);
  }
  function visibility() {
    last = 0;
    hidden = document.hidden;
    if (hidden && final) finish();
  }
  function pause(flag = true) {
    if (!local || stopped || final) return;
    paused = !!flag;
    inputs.length = 0;
    last = 0;
  }
  function destroy() {
    stopped = true;
    cancelAnimationFrame(raf);
    document.removeEventListener("visibilitychange", visibility);
    frame.wrap.remove();
  }
  async function load() {
    let art;
    try {
      art = await preloadDuel();
    } catch {
      if (stopped) return;
      frame.message.textContent = "Aset arena belum tersedia.";
      for (const [name, fn] of [
        [
          "Coba Lagi",
          () => {
            frame.message.textContent = "Memuat arena…";
            load();
          },
        ],
        ["Kembali", onExit],
      ]) {
        const b = document.createElement("button");
        b.textContent = name;
        b.onclick = fn;
        frame.message.append(b);
      }
      return;
    }
    if (stopped) return;
    frame.message.remove();
    arena = createArena(frame.canvas, art, players, mode, view);
    if (local) {
      setPhase("intro");
    } else {
      setPhase("waiting", "Menunggu lawan…");
      send({ type: "ready" });
    }
    raf = requestAnimationFrame(loop);
  }
  document.addEventListener("visibilitychange", visibility);
  load();
  return { destroy, receive, pause };
}
