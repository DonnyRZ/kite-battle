# Kite Battle di Android

Aplikasi Android memuat game yang sama dengan web. Gradle menyalin isi `web/` ke akar aset APK dan `shared/` ke subfolder `shared/`. Game dapat membuka layar dan aset lokal tanpa koneksi. Login pertama, pemulihan akun dan pertandingan daring memerlukan internet. Akses offline sesudah login mengikuti masa berlaku sesi di `web/account.js`. Aplikasi tidak menambahkan akun tamu.

## Build lokal

Gunakan JDK 17 atau 21, SDK Platform 36, Build Tools 36.0.0 dan Android System WebView mutakhir. Arahkan `ANDROID_HOME` ke SDK. Di Windows gunakan `.\gradlew.bat` dari direktori ini. Di Linux atau macOS gunakan `sh ./gradlew`.

Atur ID klien OAuth **aplikasi web** melalui variabel lingkungan `GOOGLE_WEB_CLIENT_ID` atau properti Gradle dengan nama yang sama. Nilai ini harus sama dengan audience token yang diterima server. Jangan masukkan client secret, token pengguna atau kunci penandatanganan ke dalam kode. Jika ID kosong, aplikasi dapat dibangun tetapi login akan mengembalikan kesalahan konfigurasi.

~~~sh
sh ./gradlew :app:testDebugUnitTest :app:lintDebug :app:assembleDebug
sh ./gradlew :app:assembleRelease :app:bundleRelease
~~~

| Artefak dari Gradle | Kegunaan |
|---|---|
| `app/build/outputs/apk/debug/app-debug.apk` | Pengujian langsung dengan sertifikat debug komputer pembuat |
| `app/build/outputs/apk/release/app-release-unsigned.apk` | Ditandatangani terpisah oleh pemilik sebelum instalasi lokal |
| `app/build/outputs/bundle/release/app-release.aab` | Ditandatangani terpisah dengan kunci unggah sebelum diunggah ke Play |

Gunakan tanda tangan yang sama untuk memperbarui aplikasi yang sudah terpasang. APK debug dan rilis memakai ID paket yang sama dengan sertifikat berbeda. Gunakan emulator terpisah jika data lokal perlu dipertahankan.

## Login dan navigasi

- Buat klien OAuth Android untuk paket `id.my.kitebattle.game` dengan SHA-1 sertifikat yang benar di proyek Google yang sama dengan klien web. Daftarkan sertifikat debug untuk pengujian, sertifikat lokal untuk APK rilis yang dipasang langsung, dan sertifikat **App signing key** dari Play Console untuk aplikasi yang didistribusikan Google Play. SHA-1 kunci unggah belum tentu sama dengan sertifikat distribusi.
- `window.KiteAndroid.signIn()` memanggil Credential Manager Android. Hasil dikirim ke `kite:google` sebagai `detail.idToken` atau `detail.error`. Game meneruskan token ke backend untuk verifikasi. Kode autentikasi Google web tidak dijalankan di WebView Android yang mendukung jembatan native.
- Tombol kembali mengirim `kite:back`. Game memanggil `preventDefault()` untuk menangani dialog, navigasi dan konfirmasi duel sendiri. Jika tidak ditangani, aplikasi kembali dalam riwayat atau menutup aktivitas.
- WebView hanya membuka dokumen utama lokal `https://localhost/index.html`. Halaman lokal berbicara dengan `https://kite-battle.my.id/api/` dan `wss://kite-battle.my.id/ws`. Backend perlu menerima origin `https://localhost`. Akses berkas, skema konten, iframe, HTTP terang dan navigasi ke situs lain dibatasi.

## Undangan teman

Undangan mengikuti bentuk `https://kite-battle.my.id/?join=AB23YZ`. Hanya enam karakter dari alfabet server yang diterima. Saat mulai pertama kali, kode masuk melalui `location.search`. Jika game sedang aktif, aplikasi mengirim `kite:join` dengan `detail.code`.

Untuk membuka tautan langsung dari browser, terbitkan `https://kite-battle.my.id/.well-known/assetlinks.json` melalui HTTPS tanpa redirect, bertipe JSON. Gunakan sidik jari SHA-256 sertifikat penandatanganan distribusi dari Play Console. Jangan daftarkan sertifikat debug pada domain produksi.

~~~json
[{
  "relation": ["delegate_permission/common.handle_all_urls"],
  "target": {
    "namespace": "android_app",
    "package_name": "id.my.kitebattle.game",
    "sha256_cert_fingerprints": ["GANTI_DENGAN_SHA256_APP_SIGNING_DARI_PLAY"]
  }
}]
~~~

Tanpa asosiasi domain, tautan masih dapat dibuka lewat browser. Perintah pertama di bawah menguji intent langsung pada aktivitas aplikasi. Perintah kedua memeriksa status verifikasi domain secara terpisah.

~~~sh
adb shell am start -W -a android.intent.action.VIEW -d 'https://kite-battle.my.id/?join=AB23YZ' -n id.my.kitebattle.game/.MainActivity
adb shell pm get-app-links id.my.kitebattle.game
~~~

## Sebelum publikasi

1. Naikkan `versionCode` untuk setiap unggahan Play berikutnya. Atur nama versi di `app/build.gradle`.
2. Bangun paket ulang setelah sumber game lengkap. Uji di perangkat Android nyata, termasuk akun Google, pemulihan progres dari web, tombol Kembali, duel offline, penggantian jaringan dan undangan.
3. Tanda tangani AAB dengan kunci unggah pemilik melalui Android Studio atau JDK `jarsigner`. Untuk APK gunakan Android Build Tools `apksigner`. Simpan kunci dan cadangan terenkripsi di luar Git. Jangan simpan sandi penandatanganan dalam Gradle.
4. Verifikasi paket, lalu gunakan jalur pengujian internal Play setelah pemilik menyetujui unggahan. Lengkapi deklarasi target usia, keamanan data, informasi privasi dan penghapusan akun sesuai produk. Pastikan sertifikat Play sudah terhubung ke login dan App Links sebelum pengujian distribusi.

Panduan resmi untuk [Credential Manager](https://developer.android.com/identity/sign-in/credential-manager-siwg-implementation), [pemuatan aset lokal](https://developer.android.com/develop/ui/views/layout/webapps/load-local-content), [jembatan ke API native](https://developer.android.com/develop/ui/views/layout/webapps/native-api-access-jsbridge), [penandatanganan Android](https://developer.android.com/studio/publish/app-signing) dan [asosiasi domain](https://developer.android.com/training/app-links/configure-assetlinks).
