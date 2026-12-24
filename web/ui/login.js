import { net } from "../network.js";
import { account } from "../account.js";
import { sound } from "./audio.js";
import { mountHome } from "../duel/home.js";
import { btn, logo, screen, toast } from "./kit.js";
const googleMark = `<svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65Z"/><path fill="#FBBC05" d="M10.53 28.59a14.4 14.4 0 0 1 0-9.18l-7.98-6.19A23.77 23.77 0 0 0 0 24c0 3.88.93 7.54 2.56 10.78l7.97-6.19Z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.31-8.16 2.31-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z"/></svg>`;
function sdk() {
  if (window.google?.accounts?.id) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    const timer = setTimeout(reject, 12000);
    script.src = "https://accounts.google.com/gsi/client?hl=id";
    script.onload = () => {
      clearTimeout(timer);
      resolve();
    };
    script.onerror = reject;
    document.head.append(script);
  });
}
export function mountLogin(enter) {
  screen.className = "login";
  screen.innerHTML = `<canvas id="sky"></canvas>${logo()}<div class="signin"><p class="note">Masuk untuk menyimpan progresmu</p><div id="google"></div><button class="legal" data-action="privacy">Privasi &amp; data akun</button></div>`;
  const stop = mountHome(screen.querySelector("canvas"));
  screen
    .querySelector(".signin")
    .insertAdjacentHTML("beforebegin", sound.loginButton());
  const host = screen.querySelector("#google");
  let busy = false;
  const native = typeof window.KiteAndroid?.signIn === "function";
  async function submit(token) {
    if (!token || busy || !host.isConnected) return;
    busy = true;
    host.innerHTML = '<span class="note">Memulihkan profil…</span>';
    try {
      const { fresh } = await account.login(token);
      enter(fresh);
    } catch (e) {
      busy = false;
      toast(
        e.status ? e.message : "Gagal masuk. Periksa koneksi lalu coba lagi.",
      );
      render();
    }
  }
  const handle = ({ detail }) =>
    detail.idToken
      ? submit(detail.idToken)
      : toast("Login belum selesai. Silakan coba lagi.");
  async function render() {
    host.innerHTML = `<button class="native" disabled>${googleMark} Masuk dengan Google</button>`;
    if (native) {
      const button = host.firstElementChild;
      button.disabled = false;
      button.onclick = () => window.KiteAndroid.signIn();
      return;
    }
    try {
      const [{ clientId }] = await Promise.all([net.config(), sdk()]);
      if (!clientId) throw Error();
      if (!host.isConnected) return;
      const gis = window.google.accounts.id;
      gis.initialize({
        client_id: clientId,
        callback: (result) => submit(result.credential),
        auto_select: false,
      });
      host.replaceChildren();
      gis.renderButton(host, {
        theme: "outline",
        shape: "pill",
        size: "large",
        text: "signin_with",
        locale: "id",
        width: Math.min(385, Math.floor(host.clientWidth * 0.9)),
      });
    } catch {
      host.innerHTML = `<button class="native">${googleMark} Muat ulang login Google</button>`;
      host.firstElementChild.onclick = render;
      toast("Login Google belum tersedia. Periksa koneksi.");
    }
  }
  window.addEventListener("kite:google", handle);
  render();
  return () => {
    stop();
    window.removeEventListener("kite:google", handle);
    screen.className = "";
  };
}
