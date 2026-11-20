# Tahap 5 (bagian 1): Ruang level, visual Modul 1 Pemula dan Modul 2 Pemula, laporan

Status: **bagian 1 selesai**. Bagian berikutnya: visual level lain sesuai urutan spesifikasi (lihat akhir dokumen).
Tanggal: 21 Nov 2026.

## Ruang level: Materi · Visual · Data
- Level yang sudah punya visual memakai tata letak tiga zona:
  - **Materi** (kiri, bisa dilipat): teks pelajaran, widget, latihan, checklist, kuis, sumber.
  - **Visual 3D** (tengah, transparan): canvas bersama stage. Gambar dipusatkan ke kolom ini lewat `camera.setViewOffset`, jadi canvas tidak perlu diperkecil.
  - **Data** "Lihat di balik layar" (kanan): nilai mentah yang sedang divisualkan.
- Di layar < 900 px ketiganya menjadi **tab Materi / Visual / Data** (pola ARIA tabs, panah/Home/End). Tab Visual terpilih awal; tab lain meredupkan scene.
- Kamera **terbang** dari ruang modul ke ruang level dan antar-level, sama seperti antar-ruang di tahap 4.
- Label 3D adalah DOM, dibatasi di dalam kolom Visual. Setiap visual punya deskripsi teks untuk pembaca layar, dan seluruh nilainya juga ada di zona Data.
- Mencentang latihan/checklist menggambar ulang halaman, tetapi **visual tetap hidup**: rantai yang sedang diubah dan dompet yang sudah dibuat tidak hilang, begitu juga tab dan status lipat.

## Modul 1 Pemula: rantai blok (`rooms/chainRoom.ts`, `modules/level/m1Visual.ts`)
- Empat blok **benar-benar ditambang** memakai header 80 byte dengan target 12 bit nol (`core/chain.ts`).
- Pilih blok (tombol, klik kubus di canvas, atau Tab) → **exploded view**: enam lapisan melayang terpisah (indeks, waktu, data, hash sebelumnya, nonce, hash blok) dengan label nilai sebenarnya.
- Ubah data → blok itu **rusak (PoW)**, blok berikutnya **putus sambungan** (garis digambar retak), dan blok sesudahnya **tidak sah karena leluhur rusak**. Semuanya merah, dengan ikon + teks (bukan hanya warna).
- "Tambang ulang sampai akhir" memulihkan rantai dan menyebut jumlah percobaan hash yang benar-benar dilakukan (terukur ±12.400). "Kembalikan rantai asli" mengembalikan keadaan awal.
- Zona Data: tabel status semua blok + seluruh field blok terpilih + penjelasan sebab rusak.
- Mode 2D: ilustrasi SVG rantai yang ikut retak; seluruh fungsi tetap berjalan.

## Modul 2 Pemula: pipa entropi → alamat (`rooms/pipeRoom.ts`, `ui/walletWidgets.ts`)
- Sembilan ruang kaca: entropi, checksum, mnemonic, seed, kunci master + chain code, kunci privat anak, kunci publik, hash160, alamat. Jumlah sel = jumlah bit/kata/byte tahap itu (128 bit → checksum 4 bit → 12 kata, sesuai BIP39).
- **Aturan keamanan visual:**
  - Canvas hanya menerima **struktur** (jumlah sel) dan **SHA-256 kunci publik** (untuk glif). Sel tidak menyandikan nilai apa pun.
  - `assertPublicView` menolak data yang memuat mnemonic, entropi, seed, kunci master, kunci privat, atau WIF sebelum dikirim ke canvas. Tes unit memastikannya.
  - Ruang rahasia berbingkai kuning + cincin gembok; label "RAHASIA".
- Satu **sesi dompet** dipakai bersama oleh tombol di zona Visual, widget di Materi, dan zona Data.
- **Kolom rahasia** kini dipakai di widget dompet:
  - Seed phrase dan kunci privat (hex dan WIF) tidak ada di halaman sampai "Tampilkan" ditekan.
  - Panel "Lihat di balik layar" yang berisi entropi, checksum, seed, dan kunci master baru dibuat saat dibuka dan dihapus saat ditutup.
  - Peringatan "HANYA UNTUK TESTNET" selalu terlihat.

## Temuan dan koreksi
1. **Bug loop render ganda (dari tahap 4):** bila sebuah ruang memanggil `invalidate()` di tengah frame, director menjadwalkan frame tambahan sehingga loop render berlipat. Terukur 288 callback per 2 detik dan FPS turun ke 4–8 setelah blok dibuka. Diperbaiki dengan memeriksa jadwal sebelum menjadwalkan frame berikutnya, plus uji regresi (≤ 75 callback/detik di landing, peta, dan level).
   - **Angka FPS tahap 2 dan 4 ikut terpengaruh.** Setelah perbaikan: landing 58–60 FPS di semua kualitas (sebelumnya 37–60), peta 59 (sebelumnya ±50).
2. **Urutan heading:** 12 berkas widget memakai `h4` langsung di bawah `h2` (judul bagian). Kini `h3`/`h4` berurutan. Audit axe di **semua 10 level** yang sudah ada kontennya: 10/10 lulus (sebelumnya juga ada 1 header tabel kosong di Modul 3 Pemula dan 2 di widget transaksi, sudah diisi).
3. Status rantai: blok di belakang blok rusak sebelumnya tetap tampil "valid"; kini "tidak sah: leluhur rusak", sesuai cara node menolak seluruh cabang.
4. Label 3D: posisi zona dan lebar label dibaca sekali per pembaruan (urutan baca-lalu-tulis).
5. Kamera ruang level disetel untuk kolom Visual yang sempit (keempat blok terlihat, blok terbuka tidak terpotong); label status blok dipendekkan dan bertingkat; header dibuat lebih pekat agar teks yang tergulir tidak tembus.

## Hasil uji (build produksi, CSP aktif)
- **Unit:** 475 tes frontend lulus (baru: status rantai termasuk "leluhur rusak", struktur pipa BIP39, penjaga tampilan publik, tampilan 3D dompet tanpa rahasia).
- **Ruang level** (`tools/check-levels.mjs`): **23/23**:
  - tiga zona; blok dibuka dengan 6 label; ubah data → 3 blok tidak sah; tambang ulang memulihkan;
  - centang latihan tidak me-reset rantai/dompet;
  - satu dompet untuk tiga zona; mnemonic tertutup secara bawaan dan hilang dari DOM setelah ditutup; rahasia tidak di judul/URL; kunci publik tampil terbuka;
  - tab ponsel + keyboard; tanpa luapan di 375 px; axe 0 pelanggaran (desktop dan ponsel); mode 2D; tanpa galat konsol/CSP;
  - satu loop render (59–61 callback/detik) di landing, peta, dan level.
- **Audit semua level** (`tools/check-all-levels.mjs`): 10/10 tanpa pelanggaran axe dan tanpa luapan.
- **Regresi:** ruang/transisi 18/18, UI 21/21.
- **FPS** (Intel UHD, 1440×900, setelah blok dibuka / dompet dibuat): Tinggi 60/60, Sedang 59/59, Rendah 60/60 (M1/M2); draw call 12–32.
- **Lighthouse** (aksesibilitas dan best practices 100):

| Halaman | Performa | LCP | CLS | TBT |
|---|---|---|---|---|
| M1 Pemula, desktop | 79 | 0,64 s | 0,051 | 449 ms |
| M1 Pemula, mobile | 71 | 1,86 s | 0 | 1,77 s |
| M2 Pemula, desktop | 77 | 0,54 s | 0,035 | 540 ms |
| M2 Pemula, mobile | 72 | 0,76 s | 0,004 | 1,83 s |
| Landing, desktop | 77 | 0,55 s | 0,002 | 514 ms |
| Landing, mobile | 70 | 0,76 s | 0,001 | 3,0 s |

Screenshot: `docs/screenshots/tahap5/`.

## Belum diverifikasi / keterbatasan
- **TBT mobile** tetap tinggi (1,8–3,0 s) karena inisialisasi WebGL dan parsing JS di CPU yang diperlambat 4×. Ini tidak berubah oleh perbaikan loop, karena biayanya ada di awal pemuatan, bukan per frame.
- Level selain M1 Pemula dan M2 Pemula masih memakai tata letak teks biasa (belum punya visual 3D).
- Modal konfirmasi siaran dua langkah (tahap 3) belum dipasang ke widget transaksi Modul 3; itu bagian dari visual Modul 3.
- Hanya Chromium dan mesin ini.

## Urutan berikutnya (sesuai spesifikasi)
Modul 1 Menengah (mining + Merkle 3D) → Modul 2 Menengah (pohon BIP32) → Modul 3 Pemula (koin UTXO 3D) → Modul 3 Menengah (mesin transaksi + modal siaran) → Modul 2 Mahir/Expert → Modul 3 Mahir/Expert. Modul 1 Mahir/Expert dan seluruh Modul 4 menunggu kontennya dibuat.
