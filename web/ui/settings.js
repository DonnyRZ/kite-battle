import { account } from "../account.js";
import {
  botReward,
  botRemaining,
  matchReward,
  catalog,
  upgradeCost,
  maxUpgrade,
} from "../shared/progression.js";
import { sound } from "./audio.js";
import { number, btn, modal, esc, dialog, toast, kites, $ } from "./kit.js";

export function menu() {
  modal(
    "Menu",
    [
      btn("help", "Cara bermain", "", "circle-help"),
      btn("ranking", "Peringkat", "gold", "trophy"),
      sound.controls(),
      btn("soon", "Misi harian • Coming Soon", "plain", "calendar-days"),
      btn("soon", "Arena baru • Coming Soon", "plain", "lock"),
      btn("privacy", "Privasi & data", "ice", "shield-check"),
      btn("logout", "Keluar akun", "red", "log-out"),
    ].join(""),
  );
}
export function sync() {
  const p = account.profile,
    c = account.cloud;
  if (account.conflicts && c) {
    modal(
      "Tinjau progres",
      `<p>Ada ${account.conflicts} aksi yang tidak dapat digabung.</p>
 <p>Perangkat • Lv. ${p.level} • ${p.kp} KP</p><p>Server • Lv. ${c.level} • ${c.kp} KP</p>
 <p>Jika memilih server, salinan perangkat dicadangkan di sini.</p>${btn("cloud", "Pakai versi server", "gold", "cloud-check")}${btn("close", "Kembali")}`,
    );
  } else
    modal(
      "Progres",
      `<p>${account.pending ? account.pending + " perubahan menunggu sinkronisasi." : "Semua perubahan sudah tersimpan."}</p>
 <p>Gunakan akun Google yang sama di web dan Android.</p>${btn("flush", "Sinkronkan sekarang", "green", "refresh-cw")}`,
    );
}
export function tutorial(start = false) {
  modal(
    "Cara bermain",
    `<p><b>1. Tap Attack</b> berulang untuk menarik benang. Penuhi bar biru sampai benang lawan putus.</p>
 <p><b>2. Pilih momen.</b> Setiap tap mengisi energi. Skill 1 butuh 12, Skill 2 butuh 24, Ultimate butuh 36. Satu skill menghabiskan semua energi.</p>
 <p><b>3. ${kites[account.profile.kite].perk}.</b> ${kites[account.profile.kite].hint}</p>
 ${btn(start ? "bot" : "close", start ? "Lawan bot" : "Mengerti", "green", "check")}`,
  );
}
export async function settings(action, first, second, ctx) {
  const p = account.profile;
  switch (action) {
    case "help":
      return tutorial();
    case "menu":
      return menu();
    case "sync":
      return sync();
    case "cloud":
      await account.useCloud();
      ctx.home();
      return toast("Progres server digunakan.");
    case "flush":
      await account.flush();
      ctx.home();
      return toast("Progres diperbarui.");
    case "privacy":
      return modal(
        "Privasi",
        `<p>Kite Battle memakai ID akun Google untuk menemukan simpananmu di web dan Android. Game tidak membaca Gmail.</p><p>Nama pemain, avatar, level, dan hasil duel online terlihat oleh pemain lain. Gunakan nama samaran. Progres disimpan di server dan perangkat.</p><p>Keluar dari akun untuk mengakhiri sesi di perangkat ini.</p>${btn("close", "Tutup")}`,
      );
    case "logout":
      return modal(
        "Keluar akun?",
        `<p>${account.pending ? "Sinkronkan progres sebelum keluar." : "Masuk kembali dengan Google untuk melanjutkan."}</p>${account.pending || account.conflicts ? btn("sync", "Tinjau progres") : btn("signout", "Keluar", "red", "log-out")}${btn("close", "Batal", "ice")}`,
      );
    case "signout":
      await account.logout().catch(() => {});
      return ctx.login();
    case "edit":
      return modal(
        "Ubah profil",
        `<label>Nama pemain<input autocomplete="off" id="name" maxlength="20" value="${esc(p.name)}"></label><div class="row">${[0, 1].map((i) => `<label class="center"><div class="avatar a${i}"></div><input type="radio" aria-label="Avatar ${i + 1}" name="avatar" value="${i}" ${p.avatar === i ? "checked" : ""}></label>`).join("")}</div>${btn("save", "Simpan", "green", "check")}`,
      );
    case "save":
      return ctx.change({
        type: "equip",
        name: $("#name").value,
        avatar: Number($("[name=avatar]:checked").value),
      });
    case "choose":
      return ctx.show("collection", first);
    case "equip":
      return ctx.change({ type: "equip", [first]: second });
    case "topup":
    case "soon":
      return modal(
        "Coming Soon",
        `<p>${action === "topup" ? "Top up KP" : esc(ctx.label.split("•")[0].trim())} akan hadir di pembaruan berikutnya.</p>${btn("close", "Kembali")}`,
      );
    case "buy": {
      const item = catalog.find((x) => x.id === first);
      if (p.kp < item.price) return insufficient(item.price - p.kp);
      return modal(
        "Beli " + item.name + "?",
        `<p>${number(item.price)} KP untuk semua layangan. Sisa saldo ${number(p.kp - item.price)} KP.</p>${btn("confirmBuy:" + first, "Beli", "gold", "shopping-bag")}${btn("close", "Batal", "ice")}`,
      );
    }
    case "confirmBuy":
      return ctx.change(
        { type: "buy", item: first },
        "Berhasil dibeli. Ketuk Pakai untuk memasang.",
      );
    case "upgrade": {
      const cost = upgradeCost(p, first);
      if (!cost || p.upgrades[first] >= maxUpgrade(p.level))
        return toast("Batas upgrade untuk level ini tercapai.");
      if (p.kp < cost) return insufficient(cost - p.kp);
      const name = {
        attack: "Serangan",
        defense: "Pertahanan",
        charge: "Energi",
      }[first];
      return modal(
        "Upgrade?",
        `<p>Naikkan ${name} ke tingkat ${p.upgrades[first] + 1} dengan ${cost} KP?</p>${btn("confirmUpgrade:" + first, "Upgrade", "gold", "arrow-up")}${btn("close", "Batal", "ice")}`,
      );
    }
    case "confirmUpgrade":
      return ctx.change(
        { type: "upgrade", stat: first },
        "Atribut berhasil ditingkatkan.",
      );
    default:
      dialog.close();
  }
}
function insufficient(n) {
  const normal = botReward("normal", true).kp;
  const hint =
    botRemaining(account.profile) >= n
      ? `Butuh ${Math.ceil(n / normal)} kemenangan melawan bot Normal.`
      : `Menangkan duel Cari Lawan untuk mendapat ${matchReward(true).kp} KP per kemenangan.`;
  modal(
    "KP belum cukup",
    `<p>Kurang ${number(n)} KP. ${hint}</p>${btn("modes", "Pilih battle", "green", "swords")}${btn("close", "Kembali", "ice")}`,
  );
}
