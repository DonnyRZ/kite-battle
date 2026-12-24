# Kite Battle

Android dan web adalah platform awal. Rilis ini menyiapkan jalur CI/CD web dengan halaman sementara dan endpoint pemeriksaan versi. Kode permainan dan build Android belum disertakan.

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
- Tidak ada kredensial VPS, kunci API, atau token statis dalam repo. Akses Actions memakai token sementara. Rilis ini tidak membuat database dan tidak mengubah layanan lain.

## Operasi

Rute aktif tercatat di baris pertama `gateway/Caddyfile`. Sebelum pergantian, versi baru harus mengembalikan SHA yang sesuai melalui `/healthz` dan HTML Kite Battle di `/`. Jika pemeriksaan gateway atau URL publik gagal, skrip mengembalikan rute sebelumnya. Slot sebelumnya dipertahankan sampai rilis berikutnya. Untuk membatalkan perubahan setelah rilis sukses, buat PR revert melalui alur yang sama.

Jalankan `bash tests/rollout.sh` untuk simulasi lokal dengan Docker dan probe tiruan. Tes ini tidak menghubungi VPS. Setelah kode game masuk, tambahkan tes aplikasi dan sesuaikan isi image serta pemeriksaan HTML.
