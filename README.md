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
5. Job `deploy` dinonaktifkan sampai variabel repo `KITE_DEPLOY_ENABLED` bernilai `true`. Setelah diaktifkan, job memakai artifact dari run yang sama tanpa membangun ulang. Rilis dibatasi satu per satu.

## Sebelum mengaktifkan produksi

- Wajibkan `checks` dan `branch-policy` untuk PR ke main. Lindungi main dari push langsung, force push, penghapusan dan bypass. Batasi environment `prod` ke branch main. Auto-merge dapat diaktifkan per PR setelah proteksi siap.
- Repo publik memerlukan isolasi eksekusi. Jangan pasang runner berakses Docker host yang bisa ditargetkan workflow PR. Label runner saja tidak membatasi akses. Gunakan runner terisolasi yang hanya menerima job deploy dari workflow tepercaya di main melalui kebijakan eksternal. Jika pembatasan itu belum tersedia, biarkan deploy nonaktif.
- Siapkan runner Linux x64 khusus dengan label `kite-battle-deploy`, akun `kite-deploy`, Docker terisolasi, Bash, gh, jq, curl, flock dan sha256sum. Buat direktori privat `/var/www/kite-battle/prod` milik akun itu. Jangan berbagi runner, kredensial atau direktori dengan aplikasi lain.
- Periksa ketersediaan port loopback sebelum penggunaan. Gateway memakai 18431, slot biru dan hijau 18432 dan 18433, admin Caddy 18439. Saat domain siap, arahkan reverse proxy HTTPS yang sudah ada ke gateway tanpa merebut port 80/443. Atur variabel environment `APP_URL` ke origin HTTPS tanpa garis miring akhir setelah DNS dan TLS valid.
- Tidak ada kredensial VPS, kunci API, atau token statis dalam repo. Akses Actions memakai token sementara. Siapkan subdirektori data dengan UID/GID 10101 dan izin 0700. Atur variabel GOOGLE_WEB_CLIENT_ID di GitHub.

## Operasi

Rute aktif tercatat di baris pertama `gateway/Caddyfile`. Sebelum pergantian, versi baru harus mengembalikan SHA yang sesuai melalui `/healthz` dan HTML Kite Battle di `/`. Jika pemeriksaan gateway atau URL publik gagal, skrip mengembalikan rute sebelumnya. Slot sebelumnya dipertahankan sampai rilis berikutnya. Untuk membatalkan perubahan setelah rilis sukses, buat PR revert melalui alur yang sama.

Jalankan `bash tests/rollout.sh` untuk simulasi lokal dengan Docker dan probe tiruan. Tes ini tidak menghubungi VPS.
