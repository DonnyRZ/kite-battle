# Ekonomi KP

Pemain baru mendapat **500 KP**. Ketiga layangan gratis. Semua skin seharga 1.200 KP dan jejak seharga 800 KP. Kosmetik bisa dipakai di semua layangan dan tidak mengubah kekuatan. Upgrade pertama tetap 300 KP, jadi pemain bisa langsung meningkatkan atribut atau menabung untuk kosmetik.

## Target pembelian pertama

Jumlah kemenangan di bawah ini mengasumsikan saldo awal belum dibelanjakan. Hadiah untuk kekalahan adalah 0 KP. Duel bot memberi 60 XP saat menang dan 10 XP saat kalah. Cari Lawan memberi 90 dan 15 XP. Latihan, duel teman, dan laga batal tidak memberi hadiah.

| Mode | KP saat menang | Menang untuk jejak | Menang untuk skin |
|---|---:|---:|---:|
| Bot mudah | 20 | 15 | 35 |
| Bot normal | 35 | 9 | 20 |
| Bot sulit | 55 | 6 | 13 |
| Bot ahli | 80 | 4 | 9 |
| Cari Lawan | 100 | 3 | 7 |

## Mengapa harganya berubah

Dulu saldo awal langsung cukup untuk jejak 400 KP. Satu kemenangan bot senilai 200 KP sudah membuka skin 600 KP. Seluruh toko lama hanya perlu delapan kemenangan. Dalam simulasi dari akun baru, empat tap per detik bisa memborong toko dalam sekitar 161 detik dan tujuh tap dalam 90 detik. Pada tiga tap per detik, skin pertama terbeli dalam sekitar 63 detik, tetapi semua simulasi gagal memborong toko dalam 12 duel karena bot makin cepat saat level naik.

Dengan pilihan tingkat baru, pemain yang melakukan tiga tap per detik melawan bot mudah diperkirakan perlu sekitar **6 menit** untuk jejak pertama dan **14 menit** untuk skin pertama. Tujuh tap per detik melawan bot sulit menghasilkan perkiraan **1,6 menit** dan **3,5 menit**. Tingkat ahli memberi lebih banyak KP per kemenangan, tetapi duel yang lebih panjang bisa menghasilkan lebih sedikit KP per menit.

Angka tersebut berasal dari simulasi mesin duel. Setiap skenario memakai 120 percobaan, tanpa upgrade, variasi jarak antartap ±20%, Skill 1 saat tersedia, dan tambahan tujuh detik per putaran untuk hitung mundur, hasil, dan mulai ulang. Estimasi baru memakai rata-rata sekitar 24 detik per kemenangan mudah dan 16 detik per kemenangan sulit pada level 1. Saat uji pemain, ukur waktu pembelian pertama, rasio kemenangan per tingkat, dan porsi KP yang digunakan untuk upgrade.

## Sinkronisasi dan batas hadiah

- Server menghitung hadiah dan harga dari aturan di `shared/progression.js`. Setiap ID aksi dan ID hasil duel hanya berlaku sekali per akun. Hasil Cari Lawan ditentukan server. Pertandingan berulang dengan orang yang sama tetap memberi hadiah.
- Hadiah bot dibatasi **1.200 KP per hari** dan XP untuk **240 duel pertama**. Reset pukul 07.00 WIB. Jika tersisa 15 KP, kemenangan mudah memberi 15 KP. Setelah batas tercapai, hasil tetap tersimpan. Batas bot tidak memengaruhi Cari Lawan.
- Saat offline, perangkat memperkirakan saldo. Server menghitung ulang menurut hari UTC saat sinkronisasi. Beberapa hari permainan yang diunggah sekaligus memakai satu kuota hari penerimaan. Jika saldo server tidak cukup untuk suatu pembelian, pemain bisa meninjau konflik. Waktu lokal, nominal hadiah, dan saldo yang dikirim klien tidak menentukan pembayaran.
- Duel bot baru harus berdurasi 5 detik hingga 24 jam, termasuk hitung mundur. Durasi dan tingkat kesulitan dilaporkan klien. Server dapat membatasi pembayaran dan mendeteksi data tak wajar, tetapi tidak bisa membuktikan seluruh permainan offline.

## Kompatibilitas

Saldo tersimpan dan barang milik pemain tetap berlaku. ID lama `senja`, `embun`, `emas`, dan `es` sekarang menunjuk ke Macan Merapi, Naga Giok, Hujan Meteor, dan Kristal Kutub. Rasi Bintang dan Kunang-kunang menggunakan ID baru `rasi` dan `kunang`.

Profil lama yang belum menyimpan hasil bot atau pembelian versi 2 masih dapat memproses antrean pembelian versi 1 dengan harga lama. Kemenangan tanpa tingkat bot memakai tarif mudah. Selisih terhadap 200 KP lama hanya bisa menutup kekurangan biaya empat kosmetik lama di antrean versi 1. Sisa selisih dihapus setelah aksi bot atau pembelian versi 2 berhasil. Akun baru langsung memakai versi 2.
