# Deploy produksi Kite Battle

Rilis berasal dari PR satu repo ke `main` dengan merge commit. GitHub-hosted `checks` menjalankan tes, membangun image satu kali, menjalankan smoke test lalu menyimpan arsip. Job `package` memeriksa HEAD, PR dan checksum sebelum publikasi GHCR. Job `deploy` memakai environment `prod` khusus branch `main`, runner `kite-production` dengan label `kite-battle-deploy` dan token baca otomatis. Rilis rutin tidak membutuhkan SSH, PAT atau build di VPS.

## Isolasi

Repo publik mewajibkan persetujuan workflow semua kontributor luar. Jangan menyetujui job fork yang menargetkan runner ini. Jangan memberi akun runner akses Docker, sudo, direktori aplikasi atau kredensial proyek lain. Pertahankan proteksi push, merge commit, `checks` dan `branch-policy`. Hook awal menolak event selain push, branch selain main dan job selain deploy.

Runner mengunduh ZIP yang sama dalam lima rentang byte paralel dan menyusunnya berurutan. Jika unduhan per rentang tidak tersedia, gunakan satu aliran melalui GitHub CLI. Kedua jalur wajib lolos pemeriksaan digest ZIP oleh layanan VPS.

Runner `kite-runner` hanya mengirim ID run dan ZIP asli melalui `/run/kite-release.sock`. Layanan systemd milik administrator secara independen memeriksa metadata GitHub publik, PR yang sudah digabung, HEAD main, keberhasilan build dan publikasi, serta digest arsip. Layanan hanya menerima satu image dari arsip terverifikasi. Script dan konfigurasi aktif berada di `/usr/local/lib/kite-battle/infra`, terpisah dari checkout runner. Perubahan layanan memerlukan instalasi terpisah oleh operator. Jangan menjalankan skrip checkout dengan hak Docker.

## Operasi

- Unit `kite-runner.service` berjalan dari `/opt/actions-runner/kite-battle`. Layanan `kite-release.socket` mengaktifkan `kite-release@.service` untuk setiap permintaan. Periksa status runner di GitHub Actions dan jurnal unit di VPS jika deploy tertahan.
- Konfigurasi Google memakai ID publik dari aplikasi yang sedang aktif. Cadangan SQLite konsisten masuk ke `/var/lib/kite-release/backups` sebelum menjalankan versi baru. Pantau kapasitas dan retensi cadangan. Jangan mengembalikan data secara otomatis.
- Gateway loopback di port 18431 melayani slot biru 18432 atau hijau 18433. Layanan menunggu koneksi slot lama selesai hingga tiga menit dan memeriksa ulang HEAD sebelum memindahkan trafik. Kegagalan pengecekan gateway atau domain mengembalikan rute lama. HTTPS dan UTAS terpisah dari rollout.
- Jika transfer gagal atau koneksi aktif belum selesai, jalankan ulang job gagal pada HEAD main selagi artefak tersedia (dua hari). Jika sudah ada merge lebih baru, gunakan run terbaru. Saat API GitHub menolak atau membatasi permintaan, pertahankan versi aktif dan tunggu hingga API kembali tersedia.
- Untuk pemulihan setelah rilis selesai, buat PR revert melalui jalur yang sama. Jangan membersihkan volume Docker global atau menghapus data pemain.
- Selesai berarti `https://kite-battle.my.id/healthz` mengembalikan SHA merge, halaman memuat Kite Battle dan manifest `/sw.js` memuat SHA yang sama. Tab lama perlu ditutup agar service worker baru aktif.
