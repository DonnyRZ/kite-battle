# Kite Battle

Duel layangan untuk web dan [Android](android/README.md). Masuk dengan Google lalu pilih Garuda, Petir, atau Pari Laut. Ketuk Tap Attack untuk mengisi energi. Pakai skill saat mencapai 12, 24 atau 36. Musik menu aktif setelah interaksi pertama. Menu mengatur musik dan efek secara terpisah.

## Pengembangan

Gunakan Node 24, jalankan `npm ci`, `npm test`, `npm run format:check` lalu `npm start`. Web dan API disajikan dari origin yang sama di port 8080. Gunakan origin pengembangan yang diizinkan oleh klien Google terpisah. `GOOGLE_CLIENT_ID` berisi ID publik klien web, tidak perlu rahasia. Atur `DATA_DIR` ke direktori privat persisten. Tanpa konfigurasi, server menyimpan SQLite di direktori sementara dan menolak login tanpa ID. Tes membuat akun terisolasi dalam memori. Tidak ada pintu masuk tamu.

- `web/duel` berisi renderer, simulasi pita dan efek. `web/ui` berisi halaman, dialog dan audio. `web/account.js` menyimpan antrean per akun, dengan ID stabil untuk setiap perubahan.
- `shared` berisi simulasi duel langkah tetap serta aturan progres. `server` memverifikasi token Google, menyimpan sesi dan progres, serta mengelola satu arena WebSocket otoritatif.
- Satu proses produksi memegang antrean dan duel. Hindari rilis saat pertandingan berlangsung. Reconnect berlaku hingga 60 detik pada proses yang sama. Penggantian proses menghentikan duel aktif. Gunakan backup SQLite konsisten, termasuk WAL, sebelum migrasi.
- Profil yang sudah login dapat melawan bot offline setelah aset tersedia. Server membatasi frekuensi dan memeriksa ulang aturan hadiah, tetapi hasil bot masih berasal dari perangkat. Hasil pertandingan berperingkat hanya berasal dari simulasi server.
- Teman bergabung lewat kode, QR atau tautan. Level dan upgrade disetarakan tanpa hadiah. Cari Lawan membatasi selisih hingga tiga level. Top up, misi harian, arena tambahan, liga musiman, dan koleksi baru ditandai Coming Soon.

## Alur rilis

1. Gunakan cabang topik dari repo yang sama dan buka PR ke `main`.
2. Job `branch-policy` memeriksa asal dan nama cabang. Job `checks` menguji skrip, simulasi kegagalan, build Docker dan respons container. PR hanya berjalan di GitHub-hosted runner.
3. Setelah kedua pemeriksaan lulus, gunakan merge commit. Hindari push langsung, squash, rebase dan bypass admin. Publikasi memerlukan PR yang sudah digabung, dua parent serta SHA yang sama dengan HEAD main.
4. Pada push hasil merge, CI membangun satu image untuk commit itu, mengujinya dan menyimpan arsip. Job `package` memeriksa checksum, ID dan revisi lalu memublikasikan image yang sama ke GHCR.
5. Job `deploy` berjalan otomatis setelah `package` di main. Runner khusus `kite-battle-deploy` memakai token sementara GitHub dengan akses baca untuk mengirim arsip asli ke layanan lokal. Deploy berurutan dan tidak membatalkan rilis yang sedang berjalan. Lihat [panduan operasi](docs/deployment.md).

## Operasi

Rute aktif tercatat di baris pertama `gateway/Caddyfile`. Sebelum pergantian, versi baru harus mengembalikan SHA yang sesuai melalui `/healthz` dan HTML Kite Battle di `/`. Jika pemeriksaan gateway atau URL publik gagal, skrip mengembalikan rute sebelumnya. Slot sebelumnya dipertahankan sampai rilis berikutnya. Untuk membatalkan perubahan setelah rilis sukses, buat PR revert melalui alur yang sama.

Jalankan `bash tests/rollout.sh` untuk simulasi lokal dengan Docker dan probe tiruan. Tes ini tidak menghubungi VPS.
