# Tahap 5: Visual per level, laporan (bagian 1–23)

Status: **selesai.** Ke-16 level (4 modul × 4 level) punya ruang visual 3D (bagian 1–13), dan audit lintas level beserta perbaikan kinerjanya sudah dijalankan (bagian 14–14j), lalu muat awal ponsel dipercepat (bagian 15–16) kebocoran saat berinteraksi diuji (bagian 17), tugas scene 3D dipecah (bagian 18), widget kripto diringankan (bagian 19), kriptografi widget dipindah ke Web Worker (bagian 20), render 3D saat mengetik diringankan (bagian 21–21d), dan lencana FPS di halaman level ditambahkan bersama pemeriksaan akhir dan ringkasan serah terima `docs/status-proyek.md` (bagian 22), lalu label 3D yang bertumpuk di ponsel diperbaiki (bagian 23). Usulan berikutnya: lihat akhir dokumen.
Tanggal: 21 Nov 2026 (bagian 1) – 11 Des 2026 (bagian 23).

Catatan membaca: sejak skrip `check-all-levels` dibuat (bagian 1) sampai bagian 14h, hasil "axe N/N level" hanya benar-benar mengaudit halaman level Pemula. Level lain teraudit sebagai halaman "Level terkunci" karena kelemahan skrip itu. Skrip diperbaiki di bagian 14i, dan sejak itu ke-16 level terbuka dan lulus axe.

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

## Bagian 2: Modul 1 Menengah, mining dan pohon Merkle (`rooms/mineRoom.ts`, `modules/level/m1mVisual.ts`)
- **Mining sungguhan per frame:** header 80 byte (versi, hash sebelumnya contoh, **akar Merkle dari transaksi di pohon**, waktu tetap, bits, nonce) di-hash SHA-256 ganda dengan `mineRange`, dipotong ±8 ms per frame agar animasi tetap lancar. Syarat 8/12/16/20 bit nol.
- **Odometer nonce** (DOM, digit bergulir; tanpa animasi saat gerakan dikurangi) menampilkan nonce yang sedang dicoba.
- **Cincin 64 batang** di sekitar kubus header = 64 digit heksadesimal hash percobaan terakhir. Batang terdepan yang wajib nol berwarna hijau (nol) atau merah (bukan nol), sisanya teal. Saat hash memenuhi target, kubus dan cincin menyala **oranye** (momen penting).
- **Pohon Merkle 3D** (bisa diputar dengan seret ±25°): pilih transaksi (tombol, klik daun, atau Tab) → **jalur bukti** dari daun ke akar menyala cyan, **hash saudara** yang menjadi bukti berwarna oranye, dan **node duplikat** di level ganjil digambar transparan bergaris putus (aturan Bitcoin). Transaksi bisa diedit, ditambah, atau dikurangi (1–8).
- **Garis oranye akar → header:** mengubah satu transaksi mengubah akar Merkle, sehingga header berubah dan nonce yang sudah ditemukan **tidak lagi memenuhi target** (ditulis di status dan di zona Data).
- Zona Data: mode mining berisi seluruh field header, hash, jumlah bit nol, serta header 80 byte (hex) dan target; mode Merkle berisi langkah bukti (saudara kiri/kanan), jalur hash, akar, dan daftar txid. Verifikasi bukti dihitung ulang dengan `verifyProof`.
- Logika murni baru (`data/mineMerkle.ts`, 6 tes): digit odometer, nibble hash, syarat nibble untuk n bit, tata letak pohon (induk tepat di tengah anak, duplikat), dan sorotan bukti yang dicocokkan dengan `merkleProof`.

### Hasil uji bagian 2
- `tools/check-m1m.mjs`: **13/13**:
  - mining 8 bit (hash diawali `00`); mining 16 bit selesai (contoh: 47.669 percobaan, 1,3–1,7 dtk);
  - FPS **51 selama menambang** dan odometer bergerak (67 nilai nonce dalam 1,5 dtk);
  - bukti tx3 dari 5 transaksi = 3 hash saudara, cocok dengan akar; 8 transaksi = 3, 1 transaksi = 0;
  - ubah transaksi → nonce lama tidak berlaku; 5 label daun mengikuti pohon;
  - axe 0 pelanggaran di kedua mode dan di ponsel; tanpa luapan di 375 px; tanpa galat konsol/CSP.
- Regresi: ruang level 24/24 (cek satu loop render kini juga mensyaratkan ≥ 30 callback/detik agar tidak lolos palsu saat scene tidak berjalan; sebelumnya halaman yang terkunci lolos dengan 0), ruang/transisi 18/18, UI 21/21, audit axe semua level 10/10, unit 481.
- **FPS** (Intel UHD, 1440×900): Tinggi 51/54, Sedang 52/55, Rendah 60/52 (mining/Merkle); draw call 23–39.
- **Lighthouse tidak diukur untuk level ini:** Lighthouse memakai profil browser kosong, sehingga Modul 1 Menengah terkunci (perlu Pemula selesai) dan yang terukur hanya halaman "level terkunci".

### Koreksi selama bagian 2
- Uji pertama keliru menekan tombol "Mulai menambang" milik widget lama di Materi; selector kini dibatasi ke zona Visual.
- Kamera dibidik ke pusat bounding box pohon. Node duplikat membuat pohon lebih lebar di kanan, sehingga sebelumnya satu daun keluar dari kolom Visual.

## Bagian 3: Modul 2 Menengah, pohon derivasi BIP32 (`rooms/hdRoom.ts`, `ui/hdWidgets.ts`)
- **Pohon yang tumbuh** dari `m` ke alamat:
  - Empat cabang purpose (44', 49', 84', 86'); cabang terpilih tumbuh penuh (coin type 1' → akun → rantai → alamat) dan menyala.
  - Cabang lain tampil sebagai **tunas** redup. Node baru tumbuh dari induknya; saat gerakan dikurangi, node langsung muncul.
  - Pilih lewat tombol, klik node di canvas, atau dari penjelajah di Materi.
- **Hardened vs normal:** segmen hardened (purpose', coin', akun') diberi **cincin kuning dan garis ganda**; change dan index digambar garis tunggal.
- **Batas xpub:** garis hijau putus-putus di bawah tingkat akun menandai bagian yang bisa diturunkan dari xpub, yaitu kunci publik saja (watch-only).
- **Daun = alamat**, masing-masing dengan **glif dari SHA-256 kunci publiknya**.
- **Aturan keamanan visual:**
  - Canvas hanya menerima struktur jalur dan SHA-256 kunci publik tiap daun.
  - `assertPublicView` menolak data yang memuat mnemonic, kunci master, chain code, kunci akun, atau kunci privat daun. Tes unit memastikannya dengan vektor `abandon … about`.
- **Satu sesi** untuk visual, zona Data, dan penjelajah HD di Materi: mengubah skema/akun/rantai di satu tempat ikut mengubah yang lain. Langganan penjelajah lama dilepas sendiri saat halaman digambar ulang.
- **Kolom rahasia:** mnemonic di penjelajah Materi (sebelumnya polos di panel "Lihat di balik layar") dan WIF alamat terpilih di zona Data kini tertutup sampai "Tampilkan".
- Zona Data: tabel segmen jalur (lapisan, hardened ya/tidak dengan badge, arti), alamat dan kunci publik terpilih, xpub akun (tpub/upub/vpub sesuai skema), lalu WIF dan mnemonic dalam kolom rahasia.
- Logika murni baru (`data/hdTree.ts`, 5 tes): jalur terpilih, penanda hardened, tunas, induk tiap node, dan validasi pilihan.

### Hasil uji bagian 3
- `tools/check-m2m.mjs`: **11/11**:
  - pohon tampil sebelum ada seed (4 cabang berlabel); satu seed untuk tiga zona (alamat /0 sama di Data dan Materi);
  - mnemonic dan WIF tidak ada di DOM sebelum Tampilkan;
  - pilih 86' → `m/86'/1'/0'/0/0` dengan alamat `tb1p…`, dan penjelajah Materi ikut;
  - akun 1' + kembalian + /3 → `m/86'/1'/1'/1/3`; ubah skema dari Materi (49) → visual dan Data ikut (alamat `2…`);
  - WIF tampil hanya setelah Tampilkan dan hilang setelah Sembunyikan;
  - axe 0 pelanggaran (desktop dan ponsel); tanpa luapan di 375 px; tanpa galat konsol/CSP.
- Regresi: ruang level 25/25 (termasuk satu loop render 56/detik di halaman ini), M1 Menengah 13/13, ruang/transisi 18/18, UI 21/21, axe semua level 10/10, unit 488.
- **FPS** (Intel UHD, 1440×900, 10 alamat): Tinggi 59, Sedang 55, Rendah 59; draw call 38–54.
- Lighthouse tidak diukur untuk level ini (terkunci di profil kosong Lighthouse; lihat bagian 2).

### Koreksi selama bagian 3
- Dua kegagalan awal di uji berasal dari selector uji (tabel pertama di Materi adalah tabel anatomi jalur, bukan daftar alamat).
- Kamera dijauhkan agar keempat cabang purpose masuk kolom Visual. Label "batas xpub" dipindah ke ujung kiri yang kosong, dan hanya alamat terpilih yang diberi label karena daun berdekatan saling menimpa.

## Bagian 4: Modul 3 Pemula, koin UTXO (`rooms/coinRoom.ts`, `modules/level/m3Visual.ts`)
- **Setiap UTXO = satu koin 3D** dengan nilai (sat) tertulis di muka koin dan glif dari txid-nya. Diameter mengikuti nilai (skala logaritmik), tebal semua koin sama. Koin di mempool (0 konfirmasi) bertepi putus-putus dan tembus pandang.
- **Tiga susunan** (koin berpindah dengan pegas 170/26; langsung jadi saat gerakan dikurangi):
  - *Koin terpisah*: klik koin atau tombolnya untuk mendekatkan; zona Data menampilkan outpoint dan rumus konfirmasinya.
  - *Saldo = tumpukan*: terbesar di dasar. Tinggi tumpukan = jumlah koin, bukan nilai (ditulis di zona Data).
  - *Bayar*: koin terpilih pindah UTUH ke input (oranye), koin baru untuk penerima dan kembalian muncul, fee berupa serpihan (jumlah serpihan ilustrasi). Bila dana kurang, tidak ada koin output yang digambar.
- **Satu sesi** (`ui/utxoSession.ts`) untuk Materi, Visual, dan Data: koin, pilihan, jumlah, dan fee sinkron dua arah tanpa kehilangan fokus keyboard.
- **Data nyata bila ada:** hasil "Cek alamat" di Materi langsung menjadi koin di Visual, berlabel "Data nyata" dan jaringannya; data contoh selalu berlabel SIMULASI. Maksimal 24 koin terbesar digambar; sisanya disebutkan dan tetap dihitung dalam saldo.
- **Keamanan:** hanya data publik; tidak ada kode kunci, tanda tangan, atau penyiaran di level ini (dijaga tes).
- **Ponsel (semua level):** panel kendali dibatasi 46% tinggi layar dan label 3D disembunyikan bila jatuh di atas kendali. Sebelumnya panel menutupi scene.

### Hasil uji bagian 4
- `tools/check-m3p.mjs`: **23/23** (tiga susunan, klik di canvas, sinkron dua arah, dana kurang, kembalian debu, 15/40/0 koin dengan jawaban jaringan TIRUAN, gambar ulang halaman, gerakan dikurangi, mode 2D, ponsel, axe, tanpa permintaan ke luar, tanpa galat konsol/CSP).
- Uji unit baru 9 (`coins.test.ts`, `utxoSession.test.ts`): koin tidak saling menimpa untuk 1–24 koin, input = output + fee, dan lain-lain. Total unit **497**.
- Regresi: ruang level 26/26 (halaman ini ikut uji satu loop render), M1 Menengah 13/13, M2 Menengah 11/11, ruang/transisi 18/18, UI 21/21, axe semua level 10/10.
- Data nyata: alamat contoh publik BIP173 di signet dibaca sekali lewat backend lokal (hanya baca): 2 koin, 2.000 sat, tampil benar di Visual dan Data.
- **FPS** (Intel UHD, 1440×900, satu sesi ukur):

| Kualitas | Pembanding M1 Pemula / M2 Menengah | 3 koin | 24 koin (pisah / tumpuk / bayar) | Draw call 24 koin |
|---|---|---|---|---|
| Tinggi | 49 / 51 | 49 | 44 / 45 / 45 | 89–113 |
| Sedang | 47 / 49 | 50 | 48 / 46 / 42 | 89–113 |
| Rendah | 50 / 50 | 40 | 46 / 54 / 48 | 73–97 |

  Pada sesi ini semua level terukur lebih lambat daripada bagian 3 (59/55/59), jadi yang bermakna adalah perbandingan dalam tabel. Pada Tinggi dengan 24 koin hasilnya di bawah target 50, sehingga gubernur kualitas dapat menurunkan ke Sedang.
- Lighthouse tidak diukur untuk level ini pada bagian ini.

### Koreksi selama bagian 4
- Versi pertama: koin tampak datar, tumpukan gelap dan berongga, label menimpa koin di Bayar. Diperbaiki: kamera agak dari samping-atas, bahan lebih terang tanpa kabut, koin redup di tumpukan tetap padat, output diberi jarak, label fee di bawah serpihan.
- Satu kegagalan uji berasal dari uji sendiri (badge ditampilkan huruf besar). Galat 502 di uji UI/ruang muncul karena preview dijalankan tanpa `ACADEMY_API`; setelah diarahkan ke backend uji, lulus.

## Bagian 5: Modul 3 Menengah, mesin transaksi (`rooms/machineRoom.ts`, `modules/level/m3mVisual.ts`)
- **Mesin transaksi:** koin dompet ada di kiri. Koin yang dipilih sebagai input antre di depan mesin (kotak kaca). Setelah “Susun dan tandatangani”, linimasa 2,6 detik berjalan: input ditarik masuk dan dilebur habis (inti mesin berpendar oranye), lalu koin baru keluar di kanan, yaitu penerima (cyan) dan kembalian (hijau). Fee bukan koin. Ia digambar sebagai serpihan oranye yang terbang ke penambang di atas mesin. Linimasa diputar ulang setiap kali transaksinya berubah (wtxid baru). Saat gerakan dikurangi, keadaan akhir langsung tampil.
- **Keadaan yang terlihat:** kosong, siap (antre), tersusun, ditolak (mesin merah + pesan), tanda tangan tidak valid (output bertepi merah, misalnya setelah eksperimen “rusak 1 byte tanda tangan”), dan tersiar (inti hijau).
- **Raw transaction berwarna dan bisa disorot (zona Data):** hex dipecah per field (versi, marker/flag, jumlah, input, output, witness, locktime) dengan warna yang sama seperti di Materi. Arahkan kursor ke hex, klik tombol “Input i / Output i / Fee”, atau klik koin di canvas, maka bagian hex dan objek 3D yang sama ikut tersorot. Input yang sudah dilebur dipanggil keluar lagi dari mesin selama disorot. Zona Data juga memuat kekekalan nilai `input = output + kembalian + fee ✓`, verifikasi tanda tangan lokal per input, txid/wtxid, dan alamat output.
- **Konfirmasi siaran (modal fokus penuh):** kotak centang dan kata ketik di dalam halaman dihapus dan diganti satu tombol “Tinjau dan siarkan ke <jaringan>…” (di Materi dan di Visual). Tombol itu hanya membuka modal. Scene di belakang modal diredupkan. Modal memuat jaringan, setiap penerima dengan jumlahnya, jumlah, fee (sat dan sat/vB), kembalian, dan total keluar. Tombol “Siarkan sekarang” baru aktif setelah dua langkah: centang “Saya mengerti ini jaringan uji…” lalu ketik kata konfirmasi dari backend. Klik paksa pada tombol nonaktif ditolak oleh pemeriksaan kedua. Setelah modal, gerbang siaran (`broadcastgate.ts`) diperiksa ulang tepat sebelum `ports.broadcast(` dipanggil (dijaga tes: hanya satu pemanggilan, setelah gerbang). Tidak ada siaran otomatis, dan koin SIMULASI tidak bisa disiarkan.
- **Pemisahan kunci:** visual tidak pernah melihat kunci. Pembuat transaksi (di Materi) mengirim snapshot PUBLIK lewat `ui/txSession.ts` (berkas tanpa impor). Snapshot diperiksa terhadap mnemonic dan semua kunci privat sebelum dikirim. Visual hanya mengirim perintah sederhana (pilih koin, otomatis, susun, coba cepat, buka konfirmasi) dan tidak bisa memanggil jaringan (dijaga tes).
- **Coba cepat:** satu tombol membuat dompet uji baru + koin SIMULASI + tujuan ke alamat latihan milik sendiri, lalu menyusun transaksi. Semuanya berlabel SIMULASI.
- **Bertahan saat digambar ulang, dibuang saat pergi:** pembuat transaksi disimpan bersama cache level, jadi mencentang latihan tidak menghapus dompet dan transaksi. Meninggalkan level membuang dompet uji dan memutus jembatan.
- **Bersama:** objek koin dipindah ke `three/objects/coin.ts` dan dipakai oleh Modul 3 Pemula dan Menengah. Label 3D kini ditahan di dalam zona Visual (sebelumnya label fee bisa keluar di atas zona di ponsel). Ilustrasi 2D level disesuaikan dengan lebar zona.

### Hasil uji bagian 5
- `tools/check-m3m.mjs`: **33/33**. Cakupan: coba cepat dan peleburan, kekekalan nilai, sorot hex ↔ 3D (kursor, tombol, klik canvas), eksperimen tanda tangan rusak, koin dari explorer TIRUAN, dan alur siaran. Pada alur siaran tidak ada permintaan sebelum dua langkah. Centang saja dan kata saja tetap nonaktif. Klik paksa tidak mengirim. Langkah lengkap mengirim **tepat satu** permintaan `/api/broadcast`, yang **dicegat `page.route` dan dijawab tiruan**, sehingga tidak ada yang sampai ke jaringan. Badan permintaan hanya `network, hex, txid, confirm`. Juga diuji: gambar ulang halaman, meninggalkan level, axe (halaman, modal, ponsel), gerakan dikurangi, mode 2D, ponsel tanpa luapan, URL/judul tanpa data dompet, dan tanpa galat konsol/CSP. Semua `/api` ditiru.
- Uji unit baru 12 (`txMachine.test.ts`, `txSession.test.ts`, `m3mVisual.test.ts`): tata letak/linimasa mesin, jembatan menolak nilai rahasia, pemetaan segmen hex → objek, keadaan mesin, dan visual tanpa impor kunci/jaringan. Total unit **509**.
- Regresi: M3 Pemula 23/23, ruang level 27/27 (M3 Menengah ditambahkan ke uji satu loop render), M1 Menengah 13/13, M2 Menengah 11/11, ruang/transisi 18/18, UI 21/21 (termasuk modal siaran di katalog), axe semua level 10/10.
- **FPS** (Intel UHD, 1440×900, build produksi):

| Kualitas | M3 Pemula (pembanding) | M3 Menengah tersusun (beberapa pengukuran) | Draw call |
|---|---|---|---|
| Tinggi | 57 | 54–60 | 37 |
| Sedang | 58 | 50–57 | 37 |
| Rendah | 60 | 56–59 | 21 |

  Saat menekan “Susun”, ada satu bingkai panjang ~110–160 ms (tanda tangan ECDSA + shader koin baru). Bingkai lain lancar.
- Siaran sungguhan ke signet **tidak** dilakukan (aturan proyek). Yang diverifikasi hanya alur UI dengan backend tiruan.

### Koreksi selama bagian 5
- Bingkai pertama setelah “Susun” awalnya ~0,8 detik. Penyebabnya: verifikasi tanda tangan dan turunan kunci publik dihitung ulang 4× per aksi, dan batas kamera dihitung tiap frame. Sekarang keduanya di-cache, visual menggambar sekali per aksi, dan klik susun turun ke ~40 ms.
- Kamera sempat berpindah di tengah peleburan karena ruang output baru disediakan saat koin keluar. Sekarang ruang output selalu disediakan.
- Legenda hex tampil bertumpuk satu per baris di zona Data, dan ilustrasi 2D terpotong. Keduanya sudah diperbaiki.

## Bagian 6: Modul 2 Mahir dan Expert

### Modul 2 Mahir: kurva eliptik ILUSTRASI (`rooms/curveRoom.ts`, `modules/level/m2maVisual.ts`, `three/data/curveViz.ts`)
- **Dua bidang, satu kurva y² = x³ + 7.** “Bidang mod 17”: 18 titik + O di kisi 17 × 17, garis “membungkus” (y mod 17) sehingga tampak sebagai beberapa potongan sejajar. “Bilangan real (intuisi)”: kurva mulus dengan 8 titik pilihan (A–H) untuk melihat garis, perpotongan ketiga, dan pantulan.
- **Penjumlahan titik langkah demi langkah:** P dan Q → garis (lewat dua titik, singgung bila P = Q, tegak bila Q = −P) → perpotongan ketiga −R → pantulan menjadi R. Tombol ◀ / ▶ dan “Putar dari awal”. Zona Data menulis λ, x₃, y₃ dengan angka, cek “R ada di kurva ✓”, dan catatan garis terbungkus.
- **k·G double-and-add:** urutan langkah sama persis dengan `core/ec.scalarMul` (tiap bit: gandakan, lalu tambah G bila bit = 1). Akumulator meninggalkan jejak berlabel 1·G, 2·G, 3·G, … Tabel langkah dan daftar kelipatan G ada di zona Data. Orde G pada kurva mainan ini 9, jadi 9·G = O.
- **Label ILUSTRASI selalu tampil:** “kurva mainan, bukan secp256k1 256-bit”, dan zona Data menjelaskan bedanya (p ≈ 2²⁵⁶, kisi tidak mungkin digambar). Matematika visual (`curveViz.ts`) sengaja terpisah dari `core/ec` (lapisan visual tidak boleh mengimpor kode kunci); kesetaraannya dijaga tes untuk SEMUA pasangan titik dan semua k sampai orde.
- Klik titik di canvas memilih P lalu Q bergantian. Tidak ada kunci di level ini.

### Modul 2 Expert: brankas multisig dan penggabungan kunci (`rooms/vaultRoom.ts`, `modules/level/m2xVisual.ts`, `three/data/vault.ts`)
- **Multisig m-dari-3 sebagai brankas:** tiga kunci (Alice, Bob, Carol) di kiri, masing-masing bertanda glif dari SHA-256 kunci PUBLIK-nya, dan satu pintu brankas bundar dengan m lubang kunci. Alur PSBT menggerakkan adegan: Creator/Updater → tiap penanda tangan mendapat token oranye (tanda tangan sebagian di salinannya sendiri) → Combiner memasukkan kunci ke lubang menurut urutan kunci di skrip (BIP67), tanda tangan berlebih menjadi “cadangan” → Finalizer dengan tanda tangan valid memutar kunci, roda pengunci berputar, dan pintu berayun terbuka. Eksperimen “ubah jumlah output setelah ditandatangani” memerahkan lubang dan pintu tetap tertutup. 3-dari-3 dengan dua tanda tangan: dua dari tiga lubang terisi dan Finalizer menolak dengan pesan dari kode PSBT.
- **Zona Data:** kunci + glif + kunci publik + urutan skrip + status, alamat P2WSH, disassembly witnessScript, peran PSBT yang sudah dijalankan, witness akhir (‹kosong› · tanda tangan · witnessScript), txid, dan ukuran dibandingkan dengan transaksi yang sama bila dibelanjakan lewat jalur kunci Taproot (satu tanda tangan 64 byte; dihitung, bukan perkiraan tangan).
- **Schnorr & Taproot sebagai penggabungan kunci:** kunci internal P dan akar Merkle (daun A, daun B) di-hash menjadi tweak t; P + t·G = Q, satu-satunya kunci yang tampak di rantai. “Jalur kunci” menyorot P → Q; “Jalur skrip (daun A)” menyorot daun A → akar → t → Q sementara daun B tetap gelap (rahasia). Mematikan pohon skrip menghapus daun dan t menjadi H(P). Semua nilai (P, akar, t, Q, alamat, control block, hasil verifikasi) berasal dari widget Taproot di Materi.
- **ILUSTRASI MuSig2, dinyatakan jujur:** tiga kunci dihubungkan ke P dengan garis putus-putus berlabel “ILUSTRASI · MuSig2”. Zona Data menjelaskan bahwa di MuSig2 (BIP327) kunci gabungan memakai koefisien dari hash daftar kunci (bukan penjumlahan biasa), dan bahwa P di widget adalah satu kunci acak yang TIDAK dihitung dari kunci Alice, Bob, dan Carol.
- **Pemisahan kunci:** widget multisig dan Taproot (di Materi) mengirim snapshot PUBLIK lewat `ui/vaultSession.ts` (berkas tanpa impor). Snapshot diperiksa terhadap semua kunci privat (termasuk kunci privat Taproot yang sudah di-tweak) sebelum dikirim. Visual hanya mengirim perintah (peran PSBT, ubah m, coba cepat, reset, ubah output, pohon skrip). Ke WebGL hanya masuk hash glif dari kunci publik. Kedua widget disimpan bersama cache level (mencentang latihan tidak mengganti kunci) dan dibuang saat level ditinggalkan.
- **Kinerja widget:** kunci publik kini dihitung sekali per set kunci dan hasil verifikasi ECDSA disimpan. Satu langkah PSBT turun dari 60–460 ms menjadi 1–26 ms (sinkron, diukur di halaman); “Coba cepat” (dua tanda tangan + finalisasi) ~200 ms.

### Hasil uji bagian 6
- `tools/check-m2ma.mjs`: **21/21** (langkah penjumlahan maju/mundur, garis tegak = O, garis singgung, klik titik di canvas, k·G = 6 dan k = orde → O, bilangan real, axe, gerakan dikurangi, ponsel, 2D, tanpa permintaan keluar, tanpa galat konsol).
- `tools/check-m2x.mjs`: **31/31** (alur PSBT lewat tombol visual dan klik kunci di canvas, kunci masuk lubang menurut urutan skrip, pintu terbuka, witness akhir, txid dan alamat sama dengan widget Materi, gambar ulang halaman, eksperimen ubah output, reset dari Materi tersinkron, 3-dari-3 ditolak Finalizer, mode Taproot: Q sama dengan widget, jalur skrip, tanpa pohon skrip tersinkron ke checkbox Materi, axe kedua mode, judul tab dan URL tidak berubah, tanpa permintaan keluar, tanpa galat konsol, meninggalkan level membuang kunci, gerakan dikurangi, ponsel, 2D).
- Uji unit baru 10 (`curveViz.test.ts`, `vault.test.ts`, `vaultSession.test.ts`). Total unit **519**, termasuk penjaga impor lapisan visual.
- Regresi: ruang level 29/29 (Modul 2 Mahir dan Expert ditambahkan ke uji satu loop render), M1 Menengah 13/13, M2 Menengah 11/11, M3 Pemula 23/23, M3 Menengah 33/33, ruang/transisi 18/18, UI 21/21, axe semua level 10/10.
- **FPS** (Intel UHD, 1440×900, build produksi, rata-rata 4 detik):

| Kualitas | M2 Mahir mod 17 | M2 Mahir k·G diputar | M2 Expert brankas terbuka | M2 Expert Taproot |
|---|---|---|---|---|
| Tinggi | 60 | 55–59 | 49–59 | 60 |
| Sedang | 59 | 60 | 52–57 | 58–59 |
| Rendah | 60 | 54–60 | 56–60 | 57–60 |

  Rentang = beberapa pengukuran. Angka terendah di Expert diukur tepat setelah “Coba cepat” (tanda tangan ECDSA berjalan di thread utama). Jumlah draw call untuk bagian ini belum dicatat.

### Belum diverifikasi / keterbatasan bagian 6
- Agregasi MuSig2 tidak dihitung (hanya ilustrasi berlabel), jadi tidak diuji terhadap vektor BIP327.
- Pintu brankas yang terbuka menutupi sebagian kunci di lubang pada sudut kamera tertentu; status di zona Data tetap lengkap.

## Bagian 7: Modul 3 Mahir dan Expert

### Modul 3 Mahir: perjalanan transaksi mempool → blok, SIMULASI (`rooms/mempoolRoom.ts`, `modules/level/m3maVisual.ts`, `three/data/mempoolSim.ts`)
- **Mempool sebagai awan partikel yang diurutkan menurut fee rate:** tinggi partikel = fee rate (skala log 1–200 sat/vB), warnanya = blok proyeksi tempat ia akan masuk (oranye = blok berikutnya). Garis tipis menandai batas fee blok proyeksi +1; batas lainnya ada di tabel Data.
- **Transaksi Anda** (oktahedron oranye besar) disiarkan dengan fee rate pilihan dan opsi sinyal RBF. “Tambang 1 blok” menerbangkan partikel blok berikutnya ke tumpukan rantai di kanan. **Konfirmasi tampil sebagai blok yang menumpuk di atas blok transaksi Anda** (label “n konfirmasi”, rantai di Data menandai blok Anda). Tambang otomatis berhenti sendiri pada 6 konfirmasi.
- **RBF:** memakai aturan nyata `core/rbfcpfp.checkReplacement` (sinyal BIP125 kecuali full-RBF, fee absolut lebih besar, bandwidth/incremental relay). Ditolak: status merah dan daftar aturan ✔/✘ di Data. Diterima: transaksi lama memudar merah di posisinya, pengganti muncul di tarif baru, anak CPFP-nya ikut terusir.
- **CPFP:** anak terhubung garis ke induk; paket naik ke fee rate paket (garis putus-putus dari tarif induk sendiri). Rumus fee anak ditulis dengan angka di Data; induk + anak ditambang di blok yang sama.
- **SIMULASI dinyatakan jujur:** blok 20.000 vB (bukan 1.000.000), lalu lintas sepi/normal/sibuk, mempool dibatasi (transaksi bertarif terendah dibuang, seperti `maxmempool`). Model deterministik per benih dan diuji (`mempoolSim.test.ts`). Tidak ada jaringan dan tidak ada kunci di level ini.

### Modul 3 Expert: PSBT sebagai dokumen yang berpindah antar penanda tangan (`rooms/studioRoom.ts`, `modules/level/m3xVisual.ts`, `three/data/docFlow.ts`)
- **Stasiun:** Creator + Updater di kiri, tiga penanda tangan (“Signer 1–3”, glif = SHA-256 kunci PUBLIK) di tengah, Combiner, Finalizer + Extractor, dan node regtest (heksagon).
- **Dokumen yang berpindah:** dokumen induk (tanpa cap) tersusun di Creator. Memilih penanda tangan membuat **SALINAN** terbang dari induk ke mejanya dan mendapat satu cap oranye bertanda glif kunci publiknya; kunci privat tidak pernah berpindah. Combiner mengumpulkan cap dari semua salinan ke satu dokumen gabungan dengan slot sebanyak m (cap diurutkan menurut urutan kunci di skrip, BIP67; cap ke-(m+1) “cadangan”). Finalizer + Extractor menyegel m cap menjadi transaksi bertepi oranye. Label Combiner menulis “k/m cap” (merah bila kurang atau tidak valid).
- **Dua arah dengan Studio PSBT di Materi:** widget `msstudio` kini menerbitkan snapshot PUBLIK lewat `ui/studioSession.ts` (berkas tanpa impor; diperiksa terhadap semua kunci privat sebelum keluar) dan menerima perintah yang menjalankan fungsi tombol yang sama (kunci, m, susun, tanda tangan, gabung, finalisasi, coba cepat, tinjau). Klik cincin di canvas juga bekerja. Widget disimpan bersama cache level dan dibuang saat level ditinggalkan.
- **Konfirmasi siaran fokus penuh di Studio:** kotak centang dan kata ketik di dalam widget diganti tombol “Tinjau dan siarkan ke node regtest lokal…” yang membuka modal yang sama dengan Modul 3 Menengah (scene diredupkan; jaringan, penerima, jumlah, fee + sat/vB, kembalian, total; centang “Saya mengerti ini jaringan uji…” lalu ketik kata). Gerbang diperiksa ulang tepat sebelum satu-satunya `node.broadcast(` (dijaga tes penjaga). Tombol “Tinjau siaran…” di visual hanya meminta Studio membuka modal itu, dan hanya bila gerbang terbuka. Mode simulasi tidak pernah menyiarkan.
- **Perbaikan aksesibilitas umum:** pembungkus tabel bergulir di konten Materi (`trusted()`) dan tabel lab sighash kini bisa difokus keyboard (axe `scrollable-region-focusable`; muncul karena kolom Materi lebih sempit di ruang level).
- **Kinerja Studio:** kunci publik dihitung sekali per set kunci, verifikasi dokumen gabungan disimpan per dokumen, dan “Coba cepat” menggambar sekali di akhir. Klik “Coba cepat” (diukur Playwright, termasuk overhead klik) turun dari 0,8–0,9 detik menjadi 0,17–0,34 detik.

### Hasil uji bagian 7
- `tools/check-m3ma.mjs`: **19/19** (awan + batas blok proyeksi + label SIMULASI, fee 1 sat/vB tertinggal saat sibuk, RBF ditolak karena sinyal dan karena bandwidth, RBF diterima dengan hantu merah, CPFP dengan rumus fee anak, induk + anak dalam satu blok, 6 konfirmasi menumpuk, tambang otomatis berhenti di 6, axe, tanpa permintaan keluar, tanpa galat konsol, gerakan dikurangi, ponsel, 2D).
- `tools/check-m3x.mjs`: **31/31**. Cakupan: kunci dibuat lewat visual dan ikut di Studio; induk tanpa cap; salinan per penanda tangan dengan satu cap; sinkron dua arah (tombol visual → Studio, Combiner di Studio → visual); cap gabungan menurut urutan skrip; txid visual = Studio; mode simulasi tanpa siaran; 3-dari-3 dengan satu cap ditolak (label 1/3 merah, Finalizer nonaktif di kedua tempat); klik cincin di canvas; URL/judul tanpa data. **Mode node regtest:** koin node TIRUAN, modal fokus penuh dengan scene diredupkan; centang saja, kata saja, dan klik paksa tidak mengirim apa pun; dua langkah lengkap mengirim **tepat satu** `/api/node/broadcast` yang **dicegat `page.route` dan dijawab tiruan** (badan hanya `hex, txid, confirm`); setelah tersiar tidak ada siaran kedua. Juga axe, tanpa permintaan keluar, tanpa galat konsol/CSP, meninggalkan level membuang kunci, gerakan dikurangi, ponsel, dan 2D.
- Uji unit baru 11 (`mempoolSim.test.ts` 7, `docFlow.test.ts` 4). Total unit **530**, termasuk penjaga impor lapisan visual dan penjaga “satu `node.broadcast(` di balik gerbang”.
- Regresi: ruang level 31/31 (M3 Mahir dan Expert ditambahkan ke uji satu loop render), M1 Menengah 13/13, M2 Menengah 11/11, M2 Mahir 21/21, M2 Expert 31/31, M3 Pemula 23/23, M3 Menengah 33/33, ruang/transisi 18/18, UI 21/21, axe semua level 10/10.
- **FPS** (Intel UHD, 1440×900, build produksi, rata-rata 4 detik):

| Kualitas | M3 Mahir diam | M3 Mahir menambang (sibuk + CPFP) | M3 Expert diam | M3 Expert dokumen terbang | M3 Expert final |
|---|---|---|---|---|---|
| Tinggi | 60 | 60 | 60 | 55–57 | 54–57 |
| Sedang | 60 | 60 | 59–60 | 54–55 | 55–56 |
| Rendah | 60 | 60 | 60 | 57–59 | 58–60 |

  Rentang = dua pengukuran (sebelum dan sesudah perbaikan kinerja Studio). Frame terburuk 33–67 ms terjadi tepat setelah “Coba cepat” (tanda tangan ECDSA di thread utama). Jumlah draw call belum dicatat.

### Belum diverifikasi / keterbatasan bagian 7
- Siaran ke node regtest hanya diuji dengan permintaan yang dicegat dan dijawab tiruan; alur dengan Bitcoin Core regtest sungguhan tidak dijalankan di bagian ini.
- Model mempool adalah SIMULASI skala kecil: tidak memodelkan batas paket anak/induk (25/101 kvB), aturan RBF #5 (jumlah transaksi terganti), atau fee rate minimum mempool yang naik saat penuh.

### Perbaikan setelah review bagian 7: scene di layar sempit dan jendela pendek (berlaku untuk SEMUA level)
- **Masalah (ditemukan saat review di panel ±710×716):** di mode tab (< 900 px) kamera membingkai seluruh jendela, sehingga isi scene sebagian tertutup header/bilah tab di atas dan panel kendali di bawah; label stasiun saling tumpang tindih. Di jendela desktop pendek (mis. 1019×477) panel kendali lebih tinggi dari kolom Visual yang sticky, sehingga tombol seperti “Buat 3 kunci uji” **tidak bisa dijangkau sama sekali**.
- **Perbaikan:**
  - `director.setViewRect` menerima persegi dengan `y`/`h`: bingkai rancangan pose ruang (lanskap 16:10, isi ±33% lebar, berpusat 33% dari atas) diskalakan sehingga isinya mengisi ruang yang terlihat. Rumus pose tiap ruang tidak diubah.
  - `levelRoom` mengirim ruang yang terlihat (di bawah bilah tab/header, di atas panel kendali) di mode tab dan di jendela desktop < 700 px, dan ikut bergeser saat halaman digulir. Ukuran desktop biasa tetap memakai pemusatan horizontal yang sudah diuji.
  - `placeLabels`: label yang bertabrakan digeser naik/turun; bila tetap tidak muat, label disembunyikan (isinya ada di zona Data). Label yang anchornya di balik bilah tab disembunyikan.
  - CSS: panel kendali digulir sendiri di jendela desktop pendek (maks. 50% kolom) dan dibatasi 38vh di layar sempit yang pendek.
- **Diverifikasi** di 375×812, 710×716, 768×1024, 1019×477, 1280×640, dan 1440×900 untuk M3 Mahir dan Expert: tidak ada label yang tumpang tindih. Di 1019×477 tiga label Expert disembunyikan karena kolomnya hanya ±280×180 px. `check-m3x.mjs` kini **33/33**: dua uji baru di 710×716 dan 1019×477 (tombol terjangkau, label tanpa tumpang tindih); uji jendela pendek ini gagal sebelum perbaikan karena tombol tidak terjangkau. Regresi penuh setelah perbaikan: unit 530, ruang level 31/31, M1 Menengah 13/13, M2 Menengah 11/11, M2 Mahir 21/21, M2 Expert 31/31, M3 Pemula 23/23, M3 Menengah 33/33, M3 Mahir 19/19, ruang/transisi 18/18, UI 21/21, axe semua level 10/10.

## Bagian 8: Modul 1 Mahir, jaringan, fork, reorg, dan halving (`rooms/networkRoom.ts`, `modules/level/m1maVisual.ts`, `three/data/netSim.ts`, `three/data/netView.ts`)
Spesifikasi: "simulasi jaringan dengan banyak node, mempool sebagai awan partikel, fork yang bercabang, lalu reorganisasi saat rantai yang lebih panjang menang. Visual halving sebagai garis waktu."

- **Mode "Jaringan, fork, dan reorg" (SIMULASI, selalu berlabel):** enam node dalam cincin (Penambang A 55%, Node Anda, Node 1, Penambang B 45%, Node 2, Node 3). A dan B berseberangan (3 lompatan); Node Anda 1 lompatan dari A dan 2 dari B, jadi pada fork ia melihat blok A lebih dulu. Jeda per sambungan bisa dipilih (1, 2, 4, 6 langkah); jeda lebih panjang = lebih banyak fork, seperti di jaringan nyata.
- **Mempool sebagai awan partikel per node:** partikel di sekitar tiap node = transaksi yang ia ketahui tetapi belum ada di rantai aktifnya (coinbase tidak pernah masuk mempool). Transaksi menyebar lewat relay, jadi awan tiap node sesaat berbeda.
- **Propagasi blok:** kubus kecil berjalan di sambungan; node yang ujungnya berbeda dari Node Anda diberi tepi dan label merah ("beda ujung").
- **Pohon blok yang bercabang:** jalur 0 = rantai aktif Node Anda; cabang mendapat jalur ±1, ±2. Status blok: "aktif", "stale" (dikenal Node Anda tetapi tidak di rantai aktifnya), atau "belum sampai" (belum diterima Node Anda; bukan stale). Tombol "Skenario fork: A dan B bersamaan" membuat dua blok setinggi sama di langkah yang sama.
- **Reorganisasi:** aturan yang sama dengan `core/forksim.ts` dan Bitcoin Core: kerja terbanyak menang; bila seri, ujung yang lebih dulu diterima tetap dipakai (first-seen). Saat cabang lain menjadi lebih panjang, Node Anda melepas blok lama dan menyambung blok baru; transaksi dari blok yang dilepas yang tidak ada di rantai baru terbang kembali ke mempool Node Anda (oranye), coinbase blok yang dilepas hilang, dan cincin merah berkedip di Node Anda. Log reorg di Data mencatat blok dilepas/disambung, transaksi kembali, dan coinbase hilang. Blok yatim (induk belum dikenal) ditahan sampai induknya tiba.
- **Mode "Halving" (aturan konsensus nyata, bukan simulasi):** garis waktu 10 era (210.000 blok per era): batang subsidi 50 → 25 → 12,5 → … BTC (`GetBlockSubsidy`: 50 BTC digeser kanan sebanyak jumlah halving), garis pasokan kumulatif menuju batas 20.999.999,9769 BTC, dan penanda tinggi blok yang bisa diisi (0–2.099.999). Data: subsidi pada tinggi itu, pasokan tercetak sampai tinggi itu (batas atas, karena penambang boleh mengklaim kurang), dan tabel era. Tanggal halving 2012/2016/2020/2024 adalah tanggal nyata; tanggal halving berikutnya ditulis "perkiraan saja".
- **SIMULASI dinyatakan jujur:** satu langkah jauh lebih cepat dari 10 menit/blok, hanya enam node, setiap blok bernilai kerja sama (jadi "terberat" = "terpanjang"), tanpa difficulty, tanpa ukuran blok nyata. Deterministik per benih (benih 21) dan diuji. Tidak ada kunci, jaringan, atau siaran di level ini.
- **Aksesibilitas:** semua kendali berupa tombol/pilihan/isian berlabel; zona Data memuat tabel node, tabel pohon blok, ringkasan (blok ditambang, stale, reorg), log reorg, dan tabel era halving yang setara dengan gambar. Gerakan dikurangi: tanpa animasi terbang, keadaan langsung ditampilkan. Mode 2D: ilustrasi SVG berlabel dengan deskripsi.

### Kinerja: jeda saat berpindah tampilan (ditemukan dan diperbaiki)
- **Gejala:** setiap kali berpindah dari Halving ke Jaringan (gerakan normal), satu frame macet ±0,75–0,8 detik; juga ±0,5 detik pada blok pertama.
- **Diagnosis:** profil CPU menunjukkan thread utama menganggur; jejak Chromium menunjukkan satu `CommandBuffer::Flush` WebGL di proses GPU yang berlangsung ±800 ms. Bukan kompilasi shader three.js (jumlah program tetap 16), bukan pergerakan kamera, bukan bloom. Pemicunya: buffer instanced partikel mempool diunggah ulang setiap frame.
- **Perbaikan:** posisi partikel hanya bergantung pada data, jadi buffer kini diunggah hanya saat tampilan berubah, bukan tiap frame; per frame hanya cincin node yang berputar. Setelah perbaikan: frame terburuk saat berpindah tampilan 67 ms, saat memuat dan blok pertama ≤ 167 ms (diukur Playwright, 1440×900).

### Hasil uji bagian 8
- `tools/check-m1max.mjs` (baru): **19/19**. Cakupan: enam node berlabel dan label SIMULASI; tabel node dan pohon blok di Data; skenario fork (B1 "belum sampai" ke Node Anda, bukan stale); jaringan terbelah dengan Node Anda di A1 (first-seen); label merah untuk node beda ujung; reorg tercatat (blok dilepas, disambung, coinbase hilang) dan blok stale terhitung; Jalankan/Hentikan; FPS ≥ 30; halving (batang 50/25/12,5 BTC, blok 840.000 = 3,125 BTC, blok 1.050.000 = 1,5625 BTC, tanggal masa depan "perkiraan saja", pasokan sampai blok 2.099.999 = 20.979.492,1875 BTC, tinggi tidak sah ditolak); axe desktop dan ponsel; tanpa galat konsol dan tanpa permintaan ke luar origin; gerakan dikurangi + mode 2D (SVG berlabel, fungsi tetap berjalan); ponsel 375 px tanpa luapan.
- Uji unit baru 11 (`netSim.test.ts`: topologi, propagasi per jeda, fork → terbelah → reorg dengan transaksi kembali ke mempool dan coinbase hilang, seri tetap first-seen, blok yatim, invarian 1.500 langkah, determinisme, jeda lebih lambat → lebih banyak stale, jalur pohon, era halving, status "belum sampai"). Total unit **674** (49 berkas), `tsc` bersih.
- Regresi (build produksi, preview 4173 dengan backend uji 8010): ruang level 32/32 (M1 Mahir ditambahkan ke uji satu loop render), materi M1 Mahir 19/19 (simulasi propagasi, serangan, retarget, halving; kini membuka tab Materi dulu di ponsel), Capstone 39/39, M1 Menengah 13/13, M1 Expert 19/19, M2 Menengah 11/11, M2 Mahir 21/21, M2 Expert 31/31, M3 Pemula 23/23, M3 Menengah 33/33, M3 Mahir 19/19, M3 Expert 33/33, M4 Pemula 28/28, M4 Menengah 38/38, M4 Mahir 33/33, M4 Expert 38/38, ruang/transisi 18/18, UI 21/21, axe + luapan semua level (dev 5173) 16/16.
- **FPS dan draw call** (Intel UHD, 1440×900, build produksi, rata-rata 4 detik, frame terburuk dalam kurung):

| Kualitas | Diam (jaringan) | Berjalan otomatis setelah fork | Halving |
|---|---|---|---|
| Tinggi | 60 (17 ms) · 38 draw call | 60 (17 ms) · 46 | 60 (17 ms) · 32 |
| Sedang | 60 (17 ms) · 38 | 60 (17 ms) · 46 | 60 (17 ms) · 32 |
| Rendah | 60 (17 ms) · 22 | 60 (17 ms) · 30 | 60 (17 ms) · 16 |

  Sebelum perbaikan unggah buffer, rata-ratanya 53–55 FPS. Semua jauh di bawah anggaran 150 draw call.

### Belum diverifikasi / keterbatasan bagian 8
- FPS hanya diukur di satu mesin (Intel UHD, Chromium Playwright dengan ANGLE D3D11). Ponsel sungguhan, Firefox, dan Safari belum diukur. Penyebab pasti jeda GPU di ANGLE tidak diselidiki lebih jauh setelah pemicunya dihilangkan.
- Model jaringan adalah SIMULASI skala kecil: tanpa difficulty dan penyesuaiannya, tanpa ukuran/berat blok, tanpa compact blocks atau headers-first sungguhan, tanpa serangan (selfish mining dan double spend ada di Modul 1 Expert). Reorg sungguhan di signet (blok 333.498) dibahas di Capstone, bukan di visual ini.

## Bagian 9: Modul 1 Expert, jaringan jujur vs penyerang (`rooms/attackRoom.ts`, `modules/level/m1xVisual.ts`, `three/data/attackSim.ts`, `three/data/attackView.ts`)
Spesifikasi: "skenario serangan (double spend, selfish mining) sebagai simulasi yang bisa dijalankan langkah demi langkah, dengan perbandingan 'jaringan jujur vs penyerang'".

- **Model (SIMULASI, selalu berlabel):** satu langkah = satu blok ditemukan, oleh penyerang dengan peluang q (porsi hashrate-nya) atau oleh jaringan jujur dengan peluang 1 − q. Ini model yang sama dengan whitepaper bagian 11 dan makalah Eyal & Sirer; waktu antarblok tidak dimodelkan. Deterministik per benih, tanpa kunci, jaringan, atau siaran.
- **Tampilan 3D:** kiri atas jaringan jujur (lima node cyan), kiri bawah penyerang (satu node merah yang ukurannya mengikuti hashrate); kelompok yang menemukan blok berkedip dan bloknya terbang ke jalurnya. Tengah: jalur tengah = rantai utama, atas = cabang jujur yang bersaing, bawah = cabang penyerang. **Blok rahasia** hanya bertepi putus-putus merah dengan isi hampir transparan (jaringan belum melihatnya). Saat dirilis atau kalah, blok bergeser antar jalur; blok yatim terdorong ke jalur terluar dan memudar. Kanan: batang perbandingan jujur vs penyerang.
- **Double spend (balapan konfirmasi):** penyerang menyiarkan tx-bayar ke toko (titik oranye di blok jujur pertama) sambil menambang tx-balik secara rahasia (titik merah). Toko (oktahedron) mengirim barang setelah z konfirmasi (0–6, bisa dipilih) dan berubah hijau. Cabang rahasia dirilis hanya bila **sudah lebih panjang** setelah barang dikirim; seri tidak cukup karena node tetap di blok yang lebih dulu diterima. Saat menang: reorg, cabang jujur yatim, tx-bayar batal (toko merah, "barang terkirim, tx-bayar BATAL"). Penyerang menyerah bila tertinggal lebih dari 60 blok. Kendali: Satu blok, Jalankan, Selesaikan balapan, Balapan baru, dan 1.000 balapan cepat (Monte Carlo).
- **Tiga peluang dibandingkan di Data** untuk z = 0..6: rumus whitepaper (pendekatan Poisson, berhasil = menyusul), hitungan pasti model yang sama (binomial negatif + gambler's ruin, seperti Rosenfeld 2012), dan hitungan pasti untuk aturan node sungguhan (harus lebih panjang). Temuan yang ditulis jujur: untuk q kecil rumus whitepaper meremehkan peluangnya, mis. q = 10%, z = 5: 0,091% vs 0,178%. Hasil balapan langkah demi langkah dan Monte Carlo ditampilkan berdampingan dengan hitungan pasti (dan rentang ±2 SE). Mulai q = 50%, penyerang pasti berhasil berapa pun z (pilihan 55% "mayoritas").
- **Selfish mining:** mesin keadaan Algoritma 1 Eyal & Sirer dengan blok eksplisit: pool menyimpan blok (rahasia), merilis satu untuk menyamakan, merilis semua saat unggul 2, dan seri yang diputuskan γ (porsi penambang jujur yang memilih blok pool, 0–100%). Hitungan blok pool, jujur, dan yatim **sama persis** dengan `core/security.simulateSelfish` yang dipakai widget di Materi (dites untuk empat kombinasi α/γ/benih). Data: porsi blok pool vs porsi adil (α) vs rumus tertutup, ambang untung (1−γ)/(3−2γ), dan kesimpulan menurut rumus. Garis hijau di batang = porsi adil.
- **Aksesibilitas:** kendali berlabel; Data memuat tabel peluang, keadaan balapan, ringkasan selfish mining, daftar blok di jendela, dan catatan kejadian. Gerakan dikurangi: blok langsung di tempatnya. Mode 2D: SVG berlabel dengan deskripsi. Di ponsel (< 600 px) label 3D dipersingkat.
- **Perbaikan pengujian lama:** `check-m1x.mjs` kini membuka tab Materi lebih dulu di ponsel (level ini sekarang memakai ruang level tiga zona, yang di layar sempit membuka tab Visual).

### Hasil uji bagian 9
- `tools/check-m1xv.mjs` (baru): **21/21**. Cakupan: label awal (jujur 70% vs penyerang 30%, rantai utama, SIMULASI); tabel peluang z = 0..6 (q = 30%, z = 2: whitepaper 44,6%, pasti lebih panjang 23,3%); q = 10%, z = 5: whitepaper 0,091% vs pasti 0,18%; toko mengirim barang setelah 2 konfirmasi; cabang penyerang rahasia berlabel dengan tx-balik; penyerang menang (rilis, reorg, "tx-bayar BATAL", rantai utama milik penyerang, blok jujur yatim); batang hashrate 45% / peluang 74,0% / teramati; 2.000 balapan cepat dalam rentang wajar dari 74,0% (hasil 74,45%); q = 55% semua 100%; Jalankan/Hentikan; FPS ≥ 30; selfish mining (α 35%, rumus 41,60%, ambang 25%; blok rahasia dan yatim; setelah ±5.000 blok porsi 40,65%, di atas α); γ = 0 → ambang 33,3%; α 25% di bawah ambang; axe desktop dan ponsel; tanpa galat konsol dan tanpa permintaan ke luar origin; mode 2D; ponsel 375 px tanpa luapan.
- Uji unit baru 18 (`attackSim.test.ts`): hitungan pasti (z = 0, mayoritas, versi menyusul = Monte Carlo `simulateAttack`, rumus whitepaper hanya pendekatan dengan nilai tabelnya, aturan lebih panjang < menyusul dan turun dengan z, Monte Carlo `raceMany` = hitungan pasti), langkah demi langkah (menang, tidak rilis sebelum barang dikirim, seri tidak cukup, menyerah, z = 0, determinisme), selfish mining (hitungan sama persis dengan `simulateSelfish`, invarian 3.000 langkah, konvergen ke rumus dalam 1 poin pada 200.000 blok, seri + γ), parameter tidak sah, dan tampilan (jalur, jendela, batang). Total unit **692** (50 berkas), `tsc` bersih.
- Regresi (build produksi, preview 4173 dengan backend uji 8010): ruang level 33/33 (M1 Expert ditambahkan ke uji satu loop render), materi M1 Expert 19/19, M1 Mahir visual 19/19, materi M1 Mahir 19/19, Capstone 39/39, M1 Menengah 13/13, M2 Menengah 11/11, M2 Mahir 21/21, M2 Expert 31/31, M3 Menengah 33/33, M3 Mahir 19/19, M3 Pemula 23/23, M3 Expert 33/33, M4 Menengah 38/38, M4 Mahir 33/33, M4 Pemula 28/28, M4 Expert 38/38, ruang/transisi 18/18, UI 21/21, axe + luapan semua level (dev 5173) 16/16.
- Diperiksa juga di 375×812, 710×716, dan 1019×477: tombol terjangkau, label tidak tumpang tindih (di 1019×477 sebagian label disembunyikan karena kolomnya kecil; isinya ada di Data).
- **FPS dan draw call** (Intel UHD, 1440×900, build produksi, rata-rata 4 detik, frame terburuk dalam kurung), diukur saat mesin tenang, sebelum `ctx.compile()` ditambahkan untuk blok baru (kode lain sama):

| Kualitas | Diam | Balapan berjalan (q = 45%) | Selfish mining berjalan |
|---|---|---|---|
| Tinggi | 60 (17 ms) · 44 draw call | 59 (67 ms) · 61 | 59 (67 ms) · 60 |
| Sedang | 60 (17 ms) · 44 | 56 (50 ms) · 61 | 60 (33 ms) · 60 |
| Rendah | 60 (17 ms) · 28 | 60 (33 ms) · 45 | 60 (33 ms) · 42 |

  Pada run itu ada satu frame 333 ms di kualitas Tinggi (dugaan: kompilasi shader pertama untuk tepi putus-putus blok rahasia). Karena itu ruang ini kini memanggil `ctx.compile()` (kompilasi di latar) saat blok baru dibuat, seperti ruang lain. **Pengukuran ulang setelah perubahan itu tidak sah:** mesin sedang dibebani proses lain (kalibrasi M1 Mahir yang sebelumnya 60 FPS turun menjadi 45; M1 Expert diam 45–51). Di bawah beban yang sama, versi dengan dan tanpa `ctx.compile()` memberi angka setara, jadi perubahan itu tidak memperburuk; apakah frame 333 ms hilang belum terbukti.

### Belum diverifikasi / keterbatasan bagian 9
- Model tidak memodelkan waktu antarblok, jeda propagasi, penyesuaian difficulty, atau serangan Finney/pra-tambang (penyerang mulai tanpa blok rahasia). Pada selfish mining, efek difficulty hanya dijelaskan dengan kata-kata.
- FPS build akhir belum diukur saat mesin tenang (lihat catatan di atas), termasuk apakah frame 333 ms di kualitas Tinggi hilang. FPS hanya diukur di satu mesin (Intel UHD, Chromium Playwright, ANGLE D3D11); ponsel sungguhan, Firefox, dan Safari belum diukur.

## Bagian 10: Modul 4 Pemula, grafik harga 2D + kartu DCA + koin per periode (`modules/level/m4pVisual.ts`, `rooms/dcaRoom.ts`, `three/data/dcaView.ts`)
Spesifikasi: "grafik harga 2D bersih dengan gradasi cyan. Hasil kalkulator DCA ditampilkan sebagai kartu angka, ditambah animasi koin yang dikumpulkan setiap periode", dengan aturan Modul 4: grafik utama tetap 2D yang akurat, 3D hanya lapisan tambahan, sumbu/satuan/sumber/waktu pembaruan selalu tampil, tanpa perspektif 3D yang mendistorsi perbandingan, dan catatan "Simulasi edukatif, bukan saran investasi." di setiap halaman.

- **Tata letak baru di ruang level:** `LevelVisual.head` (opsional) adalah panel di ATAS zona Visual. Untuk level yang memakainya, scene 3D selalu dipaskan ke ruang di antara panel atas dan panel kendali (`fitRect`), label 3D tidak boleh naik ke panel atas, dan `RoomContext.fitAspect()` memberi tahu ruang rasio persegi itu agar jarak kamera pas di desktop lebar maupun ponsel. Di layar < 900 px zona Visual level ini 190 px lebih tinggi dari layar (digulir) supaya grafik, scene, dan kendali sama-sama punya ruang. Level lain tidak berubah.
- **Grafik 2D (utama):** `ui/priceChart.ts` (D3, SVG) mendapat isian area bergradasi cyan (`linearGradient`, warna lewat kelas CSS karena CSP), pilihan jumlah garis sumbu Y, dan penanda pembaca yang digambar ulang sendiri (tidak lagi menggambar ulang seluruh grafik tiap detak pemutaran). Di bawah grafik selalu tertulis: sumber, waktu diambil (UTC), "hanya 365 hari terakhir" bila dipotong, **DATA BASI** bila backend menyajikan cache lama, sumbu X tanggal UTC, sumbu Y USD/BTC (linear atau log), dan lencana SIMULASI atau ILUSTRASI. Titik oranye = tanggal beli (bila ≤ 60 pembelian, mis. bulanan; lebih rapat dari itu titik menutupi garis harga).
- **Kartu angka:** total disetor, BTC terkumpul (+ rata-rata biaya), nilai portofolio (tanggal dan harga penilaian), persentase perubahan. Angka akhir dihitung dengan `core/dca` yang sama dengan kalkulator di Materi, jadi selalu sama. Saat diputar, kartu menunjukkan hasil sementara setelah k pembelian (dinilai pada harga pembelian ke-k, berlabel "sementara").
- **Lapisan 3D (SIMULASI):** satu kolom per rentang kalender (≤ 13 bulan: bulan; ≤ 3¼ tahun: kuartal; ≤ 6½ tahun: semester; selebihnya: tahun). Setiap pembelian = satu koin; tebal koin **linear** terhadap BTC yang didapat, jadi tinggi tumpukan = BTC yang dibeli di kolom itu. Semua kolom berada di satu bidang yang menghadap kamera (kamera hampir tegak lurus), sehingga perspektif tidak mengubah perbandingan tinggi. Sumbu kiri 0 sampai kolom terbesar (label nilai BTC per kolom); garis putus-putus = kolom terbesar. Pesan visualnya: kolom di periode harga rendah lebih tinggi, karena nominal tetap membeli lebih banyak BTC.
- **Pemutaran:** Putar/Jeda/Lanjutkan, Satu kolom, Ke akhir. Koin jatuh ke kolomnya (paling banyak 12 koin terlihat jatuh sekaligus; sisanya langsung mendarat). Matriks semua koin diunggah SEKALI per data; pemutaran hanya mengubah jumlah instance yang digambar (pelajaran bagian 8: unggahan buffer per frame memicu jeda GPU). Pemutaran 3–10 detik berapa pun jumlah pembeliannya (sampai ±6.000 untuk harian sejak 2010).
- **Data:** dimuat dari backend lokal (`/api/price/history?range=max`, sumber publik hanya baca). Bila backend tidak terjangkau: pesan galat, Coba lagi, dan pilihan data ILUSTRASI yang berlabel di grafik, lencana, teks alternatif, dan zona Data. Fungsi data bersama dipindah ke `ui/priceData.ts` (diekspor ulang oleh `priceWidgets.ts`) karena lapisan visual tidak boleh mengimpor berkas `*Widgets` (uji guard).
- **Aksesibilitas:** semua kendali berlabel dan bisa dipakai dengan keyboard; grafik punya teks alternatif ringkas (rentang, awal/akhir, terendah/tertinggi); zona Data memuat tabel hasil DCA, tabel per kolom (beli, USD, BTC, harga terendah–tertinggi) sebagai padanan scene, ringkasan harga sebagai padanan grafik, dan sumber lengkap. Gerakan dikurangi: Putar melompat per kolom tanpa koin jatuh. Mode 2D: SVG batang BTC per kolom + grafik 2D tetap.

### Hasil uji bagian 10
- `tools/check-m4pv.mjs` (baru): **32/32**. Data harga DI-MOCK dengan deret SINTETIS (bukan harga nyata). Cakupan: grafik 2D (garis + area bergradasi cyan, sumbu Y dalam USD); sumber, waktu diambil (UTC), sumbu dan satuan tertulis; catatan "Simulasi edukatif, bukan saran investasi." dan lencana SIMULASI; DCA 3 tahun mingguan 100 USD = 157 pembelian dan BTC sama persis dengan hitungan ulang di skrip uji dan dengan kalkulator Materi; kartu = zona Data; 13 kolom kuartal kalender (K4 2023 … K4 2026) dengan jumlah beli dan BTC = total; label skala 3D = kolom terbesar; tanpa titik tanggal beli bila rapat; Putar (kartu dan status sementara, penanda grafik, label "Beli ke-k"), Jeda/Lanjutkan, Ke akhir, Satu kolom; bulanan 36 pembelian dengan titik; harian 1.096; 1 tahun → kolom bulanan; semua data → kolom semester (sintetis 5 tahun); skala log; nominal 0 ditolak; keyboard; axe desktop dan ponsel; tanpa galat konsol dan tanpa permintaan ke luar origin; backend gagal → pesan + data ILUSTRASI berlabel (grafik, lencana, teks alternatif, Data); data basi ditandai DATA BASI; gerakan dikurangi (lompat per kolom); mode 2D (13 batang + grafik 2D); ponsel 390×844 (tab Visual, celah scene ≥ 180 px, tanpa luapan, label skala dan kolom terlihat).
- Uji unit baru 8 (`dcaView.test.ts`): lebar kolom per rentang, label kolom, bulanan 12 kolom (BTC = USD ÷ harga), kuartal mengikuti kalender dan jumlah per kolom = total, hasil sementara (k = n sama persis dengan `core/dca`, k di tengah dinilai pada harga pembelian ke-k), lompatan "Satu kolom", batas `shown`. Total unit **700** (51 berkas), `tsc` bersih.
- **Perbaikan pengujian lama:** `check-m4p.mjs` membuka tab Materi lebih dulu di ponsel (level ini kini ruang level tiga zona); `check-levels.mjs` menambahkan M4 Pemula ke uji satu loop render (58 callback/detik).
- Regresi (build produksi, preview 4173 dengan backend uji 8010): ruang level 34/34, Capstone 39/39, M1 Menengah 13/13, M1 Mahir 19/19 + visual 19/19, M1 Expert 19/19 + visual 21/21, M2 Menengah 11/11, M2 Mahir 21/21, M2 Expert 31/31, M3 Pemula 23/23, M3 Menengah 33/33, M3 Mahir 19/19, M3 Expert 33/33, M4 Pemula 28/28, M4 Menengah 38/38, M4 Mahir 33/33, M4 Expert 38/38, ruang/transisi 18/18, UI 21/21, axe + luapan semua level (dev 5173) 16/16.
- Diperiksa dengan backend nyata (8010): CoinGecko 365 hari (mempool.space tidak menjawab tepat waktu, jadi sumber cadangan dipakai dan halaman menulis "hanya 365 hari terakhir"); tampilan di 1440×900, 1366×768, dan 390×844.
- **Kinerja: jeda saat pemutaran (ditemukan dan diperbaiki).** Versi pertama memperbarui DOM 20×/detik (kartu, status, penanda grafik yang menggambar ulang seluruh SVG): 32 layout/detik, FPS turun ke 37–43. Perbaikan: detak 10×/detik, teks hanya ditulis bila berubah, penanda pembaca digambar ulang sendiri dan hanya bila indeksnya berubah.
- **FPS** (Intel UHD, 1440×900, build produksi, rata-rata 4 detik, frame terburuk dalam kurung; data sintetis harian sejak Juli 2010):

| Kualitas | Diam | Putar mingguan 3 tahun (157 koin) | Putar harian semua data (5.983 koin) |
|---|---|---|---|
| Tinggi | 60 (17 ms) | 56 (33 ms) | 59 (33 ms) |
| Sedang | 60 (17 ms) | 57 (33 ms) | 59 (33 ms) |
| Rendah | 60 (17 ms) | 57 (67 ms) | 59 (33 ms) |

  Draw call tidak terbaca dari HUD di halaman level pada run ini. Perkiraan dari isi scene (bukan pengukuran): 13–17 alas kolom, 2 garis sumbu, 1 instanced mesh untuk semua koin, paling banyak 12 koin jatuh, ditambah pass efek; jauh di bawah batas 150.

### Belum diverifikasi / keterbatasan bagian 10
- Saat uji ini backend nyata hanya mendapat data CoinGecko 365 hari (mempool.space tidak menjawab tepat waktu), jadi rentang 3 tahun, 5 tahun, dan semua data dengan harga nyata hanya terlihat sebagai satu tahun; jalurnya diuji dengan data sintetis. Halaman memberi tahu hal itu ("hanya 365 hari terakhir").
- Di jendela desktop pendek (1366×768) ruang scene hanya ±140 px; label kolom yang bertabrakan disembunyikan (isinya ada di tabel Data). Di jendela yang lebih pendek lagi scene bisa tidak muat dan hanya grafik 2D + kartu yang terlihat.
- FPS hanya diukur di satu mesin (Intel UHD, Chromium Playwright, ANGLE D3D11); ponsel sungguhan, Firefox, dan Safari belum diukur. Jumlah draw call belum diukur langsung (lihat perkiraan di atas). Pembaca layar belum diuji secara formal.

## Bagian 11: Modul 4 Menengah, DCA vs lump sum sebagai dua jalur cahaya (`modules/level/m4mVisual.ts`, `rooms/raceRoom.ts`, `three/data/raceView.ts`)
Spesifikasi: "perbandingan DCA vs lump sum sebagai dua jalur cahaya yang berjalan paralel di sepanjang sumbu waktu", dengan aturan Modul 4 yang sama (grafik utama 2D akurat, 3D hanya lapisan tambahan, sumbu/satuan/sumber/waktu pembaruan selalu tampil, tanpa perspektif yang mendistorsi perbandingan, catatan "Simulasi edukatif, bukan saran investasi.").

- **Grafik 2D utama (panel atas):** nilai DCA (cyan), nilai lump sum (oranye), dan setoran DCA (putus-putus, bertangga) dalam USD, sumbu X tanggal UTC, skala linear atau log. Di bawahnya lencana SIMULASI/ILUSTRASI, sumber, waktu diambil (UTC), keterangan sumbu dan satuan, tanda DATA BASI atau "hanya 365 hari terakhir" bila berlaku, dan catatan edukatif. Perhitungan memakai `core/compare.compareDcaLump` yang sama dengan widget perbandingan di Materi (uang yang sama; lump sum dibeli pada tanggal dan harga pembelian DCA pertama).
- **Kartu angka:** nilai DCA, nilai lump sum, selisih lump sum − DCA, dan setoran DCA; saat diputar kartu menunjukkan tanggal yang sedang dibaca, di akhir menunjukkan porsi titik di mana lump sum di depan.
- **Lapisan 3D (`raceRoom`):** dua lajur sejajar di satu bidang yang menghadap kamera tegak lurus (tanpa sudut perspektif yang mengubah perbandingan tinggi), sumbu waktu yang sama. Atas = DCA, bawah = lump sum. Tinggi cahaya di atas alas = nilai portofolio, linear, dengan skala SAMA untuk kedua lajur (garis putus-putus tipis = tinggi penuh, labelnya menyebut nilainya). Garis kuning putus-putus di tiap lajur = uang yang sudah disetor. Saat diputar (±8 detik berapa pun rentangnya) cahaya merambat dari kiri ke kanan dengan bola denyut di ujungnya, garis tegak menandai tanggal yang sama dengan kursor grafik 2D. Lajur bisa diklik untuk penjelasan (jumlah pembelian, biaya rata-rata, harga beli lump sum, rugi di atas kertas terdalam). Bila ruang lebar, sumbu waktu direntang (hanya sumbu x; tinggi yang membawa nilai tidak berubah).
- **Kinerja:** geometri lajur (paling banyak 600 titik cuplikan, `sampleIdx`) disusun SEKALI per data; pemutaran hanya mengubah `drawRange` dan posisi dua bola. DOM diperbarui 10×/detik dan teks hanya ditulis bila berubah (pelajaran bagian 10).
- **Aksesibilitas:** semua kendali berlabel dan bisa dipakai dengan keyboard; grafik punya teks alternatif (warna garis, rentang, nilai akhir); zona Data memuat tabel perbandingan (sama persis dengan tabel widget Materi), tabel 13 titik waktu untuk kedua jalur sebagai padanan scene, catatan skala, penyederhanaan, dan sumber lengkap. Gerakan dikurangi: Putar melompat per 1/12 rentang tanpa denyut. Mode 2D: SVG dua lajur + grafik 2D tetap.
- **Hanya USD** di visual ini; perbandingan dalam Rupiah tetap di widget Materi (ditulis di zona Data).
- **Tata letak:** legenda grafik dan kotak skala log satu baris; di panel sempit legenda memakai label pendek (container query bernama `lrhead`, `lrctl`). Status pemutaran dipersingkat agar jendela 1366×768 tetap menyisakan ruang scene.

### Hasil uji bagian 11
- `tools/check-m4mv.mjs` (baru): **33/33**. Data harga DI-MOCK dengan deret SINTETIS (bukan harga nyata). Cakupan: grafik 2D (garis DCA, lump sum, setoran putus-putus; sumbu Y dalam USD); sumber, waktu diambil (UTC), sumbu dan satuan tertulis; catatan edukatif dan lencana SIMULASI; kartu setoran (157 × 100), nilai DCA, nilai lump sum, selisih, dan porsi "lump sum di depan" sama dengan hitungan ulang di skrip uji; tabel perbandingan zona Data sama persis (7 baris) dengan tabel widget Materi; tabel padanan 13 titik dan baris terakhirnya = kartu; label 3D (nama lajur, nilai di ujung cahaya, skala sama, tanggal awal/akhir); Putar (setoran bertambah, status, kursor grafik), Jeda/Lanjutkan, selesai sendiri ±8 detik, Ke akhir; bulanan 36 pembelian; 1 tahun; skala log tertulis; nominal 0 ditolak; klik lajur 3D → penjelasan lajur; keyboard; axe desktop dan ponsel; tanpa galat konsol dan tanpa permintaan ke luar origin; 1366×768 (celah scene ≥ 110 px, terukur 163 px, label lajur terlihat); backend gagal → data ILUSTRASI berlabel (grafik, lencana, teks alternatif, Data); DATA BASI; gerakan dikurangi (lompat 1/12 rentang); mode 2D (SVG dua lajur + grafik 2D); ponsel 390×844 (tab Visual, celah 242 px, tanpa luapan, label terlihat).
- Uji unit baru 4 (`raceView.test.ts`): cuplikan merata dengan ujung persis, nilai sementara dihitung tangan (harga mingguan 100, 50, 200, 100 → DCA 450, lump sum 400, selisih −50; titik tengah DCA 150, lump sum 200), titik akhir = hasil `compareDcaLump` persis, skala `maxV`. Total unit **704** (52 berkas), `tsc` bersih.
- **Perbaikan pengujian lama:** `check-m4m.mjs` membuka tab Materi lebih dulu di ponsel (level ini kini ruang level tiga zona; sebelum diperbaiki uji ponselnya habis waktu); `check-levels.mjs` menambahkan M4 Menengah ke uji satu loop render.
- Regresi (build produksi, preview 4173 dengan backend uji 8010): ruang level 35/35, Capstone 39/39, M1 Menengah 13/13, M1 Mahir 19/19 + visual 19/19, M1 Expert 19/19 + visual 21/21, M2 Menengah 11/11, M2 Mahir 21/21, M2 Expert 31/31, M3 Pemula 23/23, M3 Menengah 33/33, M3 Mahir 19/19, M3 Expert 33/33, M4 Pemula 28/28 + visual 32/32, M4 Menengah 38/38 + visual 33/33, M4 Mahir 33/33, M4 Expert 38/38, ruang/transisi 18/18, UI 21/21, axe + luapan semua level (dev 5173) 16/16.
- Diperiksa dengan backend nyata (8010): CoinGecko 365 hari (mempool.space tidak menjawab tepat waktu); halaman menulis "hanya 365 hari terakhir", jadi pilihan "3 tahun terakhir" memakai satu tahun data yang ada. Tampilan dicek di 1440×900, 1366×768, dan 390×844.
- **Kinerja: grafik 2D saat pemutaran (ditemukan dan diperbaiki).** Versi pertama menggambar grafik 2D dari deret harian penuh (harian, semua data: 3 garis × ±6.000 titik); saat kursor bergerak FPS Sedang turun ke 45–53 dengan frame terburuk sampai 833 ms. Perbaikan: grafik 2D memakai titik cuplikan yang sama dengan jalur 3D (paling banyak 600, awal dan akhir persis); angka, porsi, rugi terdalam, dan tabel tetap dari deret penuh (ditulis di zona Data).
- **FPS** (Intel UHD, 1440×900, build produksi, rata-rata 4 detik, frame terburuk dalam kurung; data sintetis harian sejak Juli 2010) dan **draw call** (dibaca dari `renderer.info` lewat `canvas.dataset.calls`, termasuk pass efek):

| Kualitas | Diam | Putar mingguan 3 tahun | Putar harian semua data | Draw call |
|---|---|---|---|---|
| Tinggi | 60 (17 ms) | 58 (50 ms) | 57 (83 ms) | 27–28 |
| Sedang (2 run) | 60 (17–33 ms) | 57–58 (33–83 ms) | 52–58 (34–200 ms) | 27–28 |
| Rendah | 60 (17 ms) | 58 (67 ms) | 59 (33 ms) | 11–12 |

### Belum diverifikasi / keterbatasan bagian 11
- Backend nyata saat uji hanya mendapat 365 hari dari CoinGecko, jadi rentang 3 tahun, 5 tahun, dan semua data dengan harga nyata belum terlihat; jalurnya diuji dengan data sintetis.
- Grafik 2D memakai paling banyak 600 titik cuplikan: lonjakan satu hari di antara dua titik cuplikan bisa tidak terlihat di garis (angka dan tabel tetap dari deret penuh).
- Di Sedang, run kedua pemutaran terberat masih punya satu frame 200 ms (kemungkinan pengumpulan sampah); rata-rata tetap ≥ 52 FPS. Hanya satu mesin (Intel UHD, Chromium Playwright, ANGLE D3D11); ponsel sungguhan, Firefox, dan Safari belum diukur. Pembaca layar belum diuji secara formal.
- Di 1366×768 label lajur kadang digeser oleh penghindar tabrakan sehingga "Lump sum (sekaligus)" bisa berada sedikit di atas garis skala lajurnya; isinya juga ada di legenda grafik dan tabel Data.

## Bagian 12: Modul 4 Mahir, permukaan volatilitas + lembah drawdown (`modules/level/m4aVisual.ts`, `rooms/volRoom.ts`, `three/data/volView.ts`)
Spesifikasi: "permukaan 3D (terrain) volatilitas, dengan sumbu waktu, periode, dan nilai. Drawdown terlihat sebagai lembah", dengan aturan Modul 4 yang sama (grafik utama 2D, 3D hanya lapisan tambahan, sumbu/satuan/sumber/waktu pembaruan selalu tampil, tanpa perspektif yang mendistorsi perbandingan, catatan edukatif).

- **Grafik 2D utama:** pilih Volatilitas (volatilitas tahunan bergulir untuk jendela yang disorot) atau Drawdown (harga ÷ puncak tertinggi sejauh ini − 1). Sumbu X tanggal UTC, sumbu Y persen; baris sumber menulis sumber, waktu diambil, DATA BASI / "hanya 365 hari terakhir" bila berlaku, dan cara menyetahunkan (return harian × √365 atau mingguan × √(365/7)). Lencana "DATA MASA LALU · BUKAN PREDIKSI" (atau ILUSTRASI) dan catatan edukatif.
- **Periode sama dengan widget Materi:** `periods()` dipindah ke `ui/riskPeriods.ts` (diekspor ulang oleh `riskWidgets.ts`) karena lapisan visual tidak boleh mengimpor berkas `*Widgets`. Data BTC lama hanya mingguan, jadi periode panjang memakai grid mingguan; jendela harian 7, 14, 30, 60, 90, 180, 365 hari, jendela mingguan 4, 8, 13, 26, 52, 104 minggu; jendela lebih dari separuh deret dilewati. Jendela yang disorot dipertahankan saat periode diganti bila tersedia (bila tidak: 30 hari / 13 minggu).
- **Kartu angka:** volatilitas tahunan seluruh periode (sama dengan widget Materi), volatilitas jendela yang disorot pada tanggal yang dibaca ("belum penuh" sebelum jendela terisi), drawdown pada tanggal itu, max drawdown.
- **Lapisan 3D (`volRoom`):** lantai dengan x = waktu (sama dengan grafik 2D), kedalaman = panjang jendela (depan = terpanjang dan paling halus, belakang = terpendek, agar puncak tajam tidak menutupi), tinggi = volatilitas tahunan, LINEAR dengan satu skala untuk seluruh permukaan (garis putus-putus di dinding belakang tiap 25% bila puncak ≤ 100%, selain itu tiap 50%; labelnya tampil). Warna mengikuti tinggi (teal → cyan → kuning → oranye). Baris jendela yang disorot digambar sebagai garis terang. Di tepi depan, tirai merah tegak menghadap kamera: drawdown turun di bawah lantai (0%) sampai dasar (−100%), jadi penurunan terlihat sebagai lembah. Kamera tidak diputar ke samping (garis waktu tetap mendatar) dan memandang ±39° dari atas; nilai pasti ada di grafik 2D, kartu, tabel, dan saat diklik.
- **Interaksi:** penggeser Tanggal (keyboard: panah, Home, End; `aria-valuetext` membacakan tanggal, volatilitas, dan drawdown), tombol "Ke lembah terdalam" dan "Ke puncak volatilitas", klik permukaan (pindah ke tanggal dan jendela itu) atau tirai (pindah ke tanggal itu, grafik 2D beralih ke drawdown). Label 3D: skala nilai dan drawdown serta tanggal sumbu waktu didahulukan, lalu baris yang disorot, pembacaan, lembah, puncak.
- **Zona Data:** tabel per jendela (terakhir, tertinggi + tanggal, terendah + tanggal, rata-rata), tabel drawdown (max, puncak, lembah, pemulihan, drawdown terakhir), tabel padanan permukaan (13 tanggal × drawdown + semua jendela), catatan skala dan cara hitung, sumber lengkap. Grafik 2D dan permukaan memakai titik cuplikan yang sama (paling banyak 400, ujung persis); kartu dan tabel dari deret penuh.
- **Mode 2D:** peta panas SVG (baris = jendela, kolom = 60 waktu, warna lewat kelas karena CSP) + garis drawdown. Scene statis, jadi gerakan dikurangi tidak mengubah apa pun selain efek global.

### Hasil uji bagian 12
- `tools/check-m4av.mjs` (baru): **31/31**. Data harga DI-MOCK dengan deret SINTETIS deterministik (jalan acak dengan satu masa "badai"; bukan harga nyata). Cakupan: grafik 2D (volatilitas 30 hari, sumbu Y persen, legenda), sumber/waktu/sumbu/satuan dan cara menyetahunkan, catatan edukatif dan lencana; kartu volatilitas periode, volatilitas 30 hari akhir, drawdown akhir, dan max drawdown sama dengan hitungan ulang independen di skrip uji; volatilitas tahunan dan max drawdown sama dengan widget Materi; tabel jendela (6 jendela untuk 1 tahun, baris 30 hari = kartu); tabel padanan (13 × 8, "–" untuk jendela belum penuh); label 3D (skala %, "DD 0%", baris "30 h", tanggal, lembah); penggeser Home/End/panah dan `aria-valuetext`; ke lembah terdalam (drawdown = max) dan ke puncak volatilitas (= "Tertinggi" di tabel); jendela 7 hari; mode Drawdown; periode harian (7 jendela termasuk 365 hari) dan mingguan (jendela dalam minggu, 7 hari tidak ada → 13 minggu); klik permukaan 3D; axe desktop dan ponsel; tanpa galat konsol dan tanpa permintaan ke luar origin; 1366×768 (celah 151 px); backend gagal → ILUSTRASI berlabel; DATA BASI; mode 2D (360 sel + garis drawdown); ponsel 390×844 (celah 220 px, tanpa luapan, label terlihat).
- **Bug ditemukan dan diperbaiki saat uji:** saat periode diganti, jendela yang disorot dicari di permukaan BARU, sehingga indeks lama selalu "ditemukan" dan jendela bisa berganti diam-diam. Kini label jendela lama dicatat sebelum permukaan dihitung ulang.
- Uji unit baru 6 (`volView.test.ts`): daftar jendela harian/mingguan dan pemangkasan, volatilitas bergulir = `core/risk.stdev` sampel × √365 di tiap indeks, hitungan tangan (return ±0,1 → σ = √0,02), kolom cuplikan dan skala (`niceTop`, `niceScale`), permukaan (drawdown = `maxDrawdown`, lembah terdalam, volatilitas tertinggi), tampilan 3D (−1 untuk jendela belum penuh). Total unit **710** (53 berkas), `tsc` bersih.
- **Perbaikan pengujian lama:** `check-m4ma.mjs` membuka tab Materi lebih dulu di ponsel; `check-levels.mjs` menambahkan M4 Mahir ke uji satu loop render (61 callback/detik).
- Regresi (build produksi, preview 4173 dengan backend uji 8010): ruang level 36/36, Capstone 39/39, M1 Menengah 13/13, M1 Mahir 19/19 + visual 19/19, M1 Expert 19/19 + visual 21/21, M2 Menengah 11/11, M2 Mahir 21/21, M2 Expert 31/31, M3 Pemula 23/23, M3 Menengah 33/33, M3 Mahir 19/19, M3 Expert 33/33, M4 Pemula 28/28 + visual 32/32, M4 Menengah 38/38 + visual 33/33, M4 Mahir 33/33 + visual 31/31, M4 Expert 38/38, ruang/transisi 18/18, UI 21/21, axe + luapan semua level (dev 5173) 16/16.
- Diperiksa dengan backend nyata (8010): CoinGecko 365 hari; halaman menulis "hanya 365 hari terakhir", hanya periode "1 tahun terakhir (harian)" yang tersedia.
- **FPS** (Intel UHD, 1440×900, build produksi, rata-rata 4 detik, frame terburuk dalam kurung; data sintetis harian 2022–2026) dan **draw call** (`renderer.info` lewat `canvas.dataset.calls`, termasuk pass efek):

| Kualitas | Diam, 1 tahun (6 jendela) | Geser tanggal 20×/detik | Diam, sejak 2022 (7 jendela × 400 kolom) | Draw call |
|---|---|---|---|---|
| Tinggi | 60 (33 ms) | 51 (100 ms) | 60 (33 ms) | 33–34 |
| Sedang | 60 (17 ms) | 47 (83 ms) | 60 (33 ms) | 33–34 |
| Rendah | 60 (17 ms) | 52 (50 ms) | 60 (17 ms) | 17–18 |

  Satu percobaan optimasi ditolak: buffer kursor tetap dengan `needsUpdate` memberi jeda ±800 ms di awal geseran (terukur, dapat diulang), jadi kursor tetap memakai geometri kecil baru per geseran. Larik tampilan 3D kini hanya disusun ulang bila data atau jendela berubah.

### Belum diverifikasi / keterbatasan bagian 12
- Saat menggeser tanggal sangat cepat (20×/detik), FPS Sedang 47: di atas batas 45, tetapi tipis. Penyebab jeda buffer tetap di Chromium/ANGLE belum diselidiki.
- Backend nyata hanya 365 hari, jadi periode "sejak data harian tersedia" dan "sejak 2014 (mingguan)" dengan harga nyata belum terlihat; jalurnya diuji dengan data sintetis.
- Permukaan 3D memakai perspektif (kamera ±39° dari atas) agar terbaca sebagai medan: tinggi di baris belakang tampak sedikit lebih kecil daripada di baris depan. Karena itu nilai dibaca dari grafik 2D, kartu, tabel, dan klik, bukan dari tinggi 3D; ini ditulis di zona Data.
- FPS hanya di satu mesin (Intel UHD, Chromium Playwright, ANGLE D3D11); ponsel sungguhan, Firefox, dan Safari belum diukur. Pembaca layar belum diuji secara formal.

## Bagian 13: Modul 4 Expert, Monte Carlo sebagai kipas jalur tipis dengan pita persentil (`modules/level/m4xVisual.ts`, `rooms/fanRoom.ts`, `three/data/fanView.ts`)
Spesifikasi: "Monte Carlo sebagai ratusan jalur tipis yang menyebar (fan chart), dengan pita persentil yang lebih terang", dengan aturan Modul 4 yang sama (grafik utama 2D, 3D hanya lapisan tambahan, sumbu/satuan/sumber/waktu pembaruan selalu tampil, tanpa perspektif yang mendistorsi perbandingan, catatan "Simulasi edukatif, bukan saran investasi.").

- **Grafik kipas 2D utama:** median, persentil 25/75, dan persentil 5/95 dari nilai DCA ÷ total disetor setelah tiap minggu, skala log, garis impas putus-putus. Sumbu X minggu, sumbu Y persen. Baris sumber menulis sumber harga, waktu diambil (atau DATA BASI), jumlah return mingguan dan tanggal mulai sampel, benih, serta sumbu dan satuan. Lencana "SIMULASI: asumsi model" (atau ILUSTRASI) dan catatan edukatif.
- **Garis skala yang sama di 2D dan 3D:** opsi baru `yTickValues` di `ui/priceChart.ts` (khusus skala log): domain = rentang data + garis acuan + 4% tanpa `.nice()`, garis nilai diambil dari `fanTicks` yang juga dipakai lapisan 3D. Garis yang kurang dari 14 px dari garis lain dibuang, garis impas didahulukan. Grafik lain tidak berubah.
- **Perhitungan sama dengan widget Materi:** pengaturan bawaan sama (sejak 2014, bootstrap, tren dinolkan, 3 tahun, 5.000 jalur, benih 2026, rumus "Benih lain" sama). `weeklyReturns` dipindah ke `core/montecarlo.ts` (diekspor ulang oleh `scenarioWidgets.ts`) karena lapisan visual tidak boleh mengimpor berkas `*Widgets`. `simulate()` mendapat opsi `keep`: menyimpan N jalur pertama per langkah SETELAH simulasi selesai, sehingga urutan bilangan acak dan semua hasil tidak berubah (diuji). Metode lain (blok, normal) dan jumlah jalur tetap di widget Materi.
- **Kartu angka:** median, persentil 5, dan persentil 95 pada minggu yang sedang dibaca; peluang berakhir rugi di model (akhir horizon).
- **Lapisan 3D (`fanRoom`):** satu bidang yang menghadap kamera tegak lurus (tanpa sudut perspektif yang mengubah lebar pita). x = minggu, y = nilai ÷ disetor pada skala log (sama dengan grafik 2D). 300 dari 5.000 jalur digambar sebagai garis tipis aditif (cyan bila berakhir di atas impas, merah redup bila di bawah). Pita 5–95 dan 25–75 dari SEMUA jalur lebih terang, tepi pita 5/95 terang, median paling terang, impas kuning putus-putus. Semua jalur ada dalam satu geometri yang disusun per langkah, jadi "menyebar" cukup dengan `drawRange` (tanpa membangun ulang geometri saat diputar). Tinggi bidang mencakup pita 5–95 dan persentil 1–99 hasil akhir semua jalur; jalur tipis yang lebih ekstrem dipotong TEPAT di tepi bidang (interpolasi segmen, bukan ditekan ke tepi) agar satu jalur langka tidak memampatkan kipas. Ini ditulis di zona Data.
- **Interaksi:** Putar/Jeda/Lanjutkan (kipas menyebar dalam ±6 detik; gerakan dikurangi: lompat 1/12 horizon tiap 600 ms), Ke akhir, Benih lain, pilihan sampel, asumsi tren, horizon. Klik pita di 3D membaca minggu itu. Label 3D: impas didahulukan, lalu skala persen, minggu 0 dan akhir, median, P5/P95 (disembunyikan bila bidang terlalu pendek), jumlah jalur yang digambar.
- **Zona Data:** tabel persentil hasil akhir DCA mingguan vs beli sekaligus (sama persis dengan `#mc-table` di Materi), asumsi rata-rata dan volatilitas, tabel pita per minggu (13 baris), penjelasan jalur yang digambar vs semua jalur, peringatan bila tren historis dipilih, batasan model, sumber lengkap.
- **Mode 2D:** ilustrasi SVG (pita 5–95 dan 25–75, 40 jalur tipis, median, impas) di samping grafik kipas 2D utama.
- Perbaikan kecil yang ikut: teks legenda P25–75/P5–95 sebelumnya ikut redup (kelas garis memberi `opacity` ke teks legenda); kini hanya penanda garisnya yang redup. Ini juga memperbaiki legenda widget Monte Carlo di Materi.

### Hasil uji bagian 13
- `tools/check-m4xv.mjs` (baru): **31/31**. Data harga DI-MOCK dengan deret SINTETIS deterministik (jalan acak harian 2013–2026; bukan harga nyata). Cakupan: grafik kipas 2D (median, 2 garis P25/P75, 2 garis P5/P95, garis impas), sumbu persen dan minggu, sumber/waktu/sumbu/satuan/benih, catatan edukatif dan lencana SIMULASI; tabel persentil sama dengan `#mc-table` di Materi (6 baris identik), kartu = tabel, ringkasan Materi menyebut median yang sama; tabel pita (minggu 0 semua 0,0%, baris akhir = kartu); label 3D (impas, skala, minggu, median/P5/P95, "300 dari 5.000 jalur"); garis skala 2D dan 3D dari kandidat yang sama; draw call < 150; putar (status, kartu, kursor 2D pada minggu yang sama), jeda, ke akhir; klik pita 3D; horizon 1 tahun; "Benih lain" = "Benih lain" di Materi (hasil identik); peringatan tren historis; gerakan dikurangi (lompat 13 minggu); axe desktop dan ponsel; tanpa galat konsol dan tanpa permintaan ke luar origin; 1366×768 (celah 130 px, impas dan median terlihat); backend gagal → ILUSTRASI berlabel; DATA BASI; mode 2D (2 pita + 41 garis); ponsel 390×844 (celah 265 px, tanpa luapan).
- Uji unit baru: `fanView.test.ts` 4 (rentang mencakup pita dan persentil 1–99 tetapi tidak mengikuti jalur terekstrem; hitung tangan return tetap ln 2 → rasio 2 lalu 3; garis skala; batas kepala) dan 1 di `montecarlo.test.ts` (jalur yang disimpan = jalur simulasi, hasil tidak berubah). Total unit **715** (54 berkas), `tsc` bersih.
- **Perbaikan pengujian lama:** `check-m4x.mjs` membuka tab Materi lebih dulu di ponsel (sebelumnya gagal karena tab Visual kini terpilih awal); `check-levels.mjs` menambahkan M4 Expert ke uji satu loop render. Satu cek baru sempat gagal sekali di regresi karena membaca status dan kartu pada tick berbeda saat diputar; uji kini menjeda dulu lalu membaca (31/31 setelahnya).
- Regresi (build produksi, preview 4173 dengan backend uji 8010): ruang level 37/37, Capstone 39/39, M1 Menengah 13/13, M1 Mahir 19/19 + visual 19/19, M1 Expert 19/19 + visual 21/21, M2 Menengah 11/11, M2 Mahir 21/21, M2 Expert 31/31, M3 Pemula 23/23, M3 Menengah 33/33, M3 Mahir 19/19, M3 Expert 33/33, M4 Pemula 28/28 + visual 32/32, M4 Menengah 38/38 + visual 33/33, M4 Mahir 33/33 + visual 31/31, M4 Expert 38/38 + visual 31/31, ruang/transisi 18/18, UI 21/21, axe + luapan semua level (dev 5173) 16/16.
- **FPS** (Intel UHD, 1440×900, build produksi, rata-rata 4–5 detik, frame terburuk dalam kurung; data sintetis, 5.000 jalur × 156 minggu) dan **draw call** (`renderer.info`, termasuk pass efek):

| Kualitas | Diam | Putar (kipas menyebar) | Draw call | "Benih lain" (hitung ulang 5.000 jalur) |
|---|---|---|---|---|
| Tinggi | 60 (17 ms) | 54 (150 ms) | 25–26 | 198 ms |
| Sedang | 60 (17 ms) | 53 (67 ms) | 25–26 | 304 ms |
| Rendah | 60 (17 ms) | 60 (33 ms) | 9–10 | 678 ms |

- Screenshot: `docs/screenshots/tahap5/m4xv-desktop.png`, `m4xv-play.png`, `m4xv-1366.png`, `m4xv-mobile.png`.

### Belum diverifikasi / keterbatasan bagian 13
- Simulasi 5.000 jalur berjalan di thread utama (sama dengan widget Materi): "Benih lain" dan ganti pilihan membekukan halaman 0,2–0,7 detik di mesin uji. Belum dipindah ke Web Worker. Satu frame 150 ms saat mulai diputar di kualitas Tinggi belum diselidiki.
- Diperiksa dengan backend nyata (8010): CoinGecko hanya 365 hari, jadi ketiga pilihan sampel memakai 52 return mingguan yang sama (4 Des 2025 – 3 Des 2026). Baris sumber menulis "hanya 365 hari terakhir · 52 return mingguan sejak 4 Des 2025", dan hasilnya sama dengan widget Materi. Sampel "sejak 2014/2018" dengan harga nyata belum terlihat di mesin ini; jalurnya diuji dengan data sintetis. Sampel 52 minggu sangat pendek untuk Monte Carlo 3 tahun; ini terbaca di baris sumber dan zona Data, tetapi tidak ada peringatan khusus.
- Jalur tipis = 300 jalur PERTAMA dari simulasi (bukan pilihan "yang menarik"); pita dan semua angka dari seluruh 5.000 jalur. Warna jalur (atas/bawah impas) memakai hasil akhir jalur itu.
- FPS hanya di satu mesin (Intel UHD, Chromium Playwright, ANGLE D3D11); ponsel sungguhan, Firefox, dan Safari belum diukur. Pembaca layar belum diuji secara formal.

## Bagian 14: Audit lintas level (16 ruang level, aturan yang sama)

Alat: `frontend/tools/audit-levels.mjs`. Skrip ini membuka ke-16 level di build produksi (CSP aktif) dengan progres "selesai" dari registry konten, dan memakai harga SINTETIS yang di-mock. Untuk setiap level skrip mengukur:
- FPS diam rata-rata 4 detik (frame terburuk dalam kurung) di Tinggi, Sedang, dan Rendah;
- draw call (`renderer.info`, termasuk pass efek);
- ponsel tiruan: 375×812, sentuh, DPR 2, CPU diperlambat 4× lewat CDP, kualitas Rendah. GPU tidak diperlambat, jadi ini bukan pengganti ponsel sungguhan;
- gerak dikurangi: jumlah draw call WebGL saat diam;
- mode 2D: canvas tersembunyi dan ilustrasi SVG ada;
- deskripsi teks untuk pembaca layar, tabel di zona Data, dan semua kendali punya nama;
- Modul 4: sumber, waktu pengambilan, dan "Simulasi edukatif, bukan saran investasi.".

### Hasil (Intel UHD, Chromium Playwright, ANGLE D3D11, 1440×900; satu putaran ukur)
| Level | Tinggi | Sedang | Rendah | Draw call T / R | Ponsel: FPS · siap · ruang scene | Draw/dtk diam (T) |
|---|---|---|---|---|---|---|
| M1 Pemula | 58 (67) | 54 (50) | 59 (83) | 32 / 16 | 59 (67) · 1,3 s · 345 px | 1.888 |
| M1 Menengah | 60 (33) | 58 (33) | 58 (67) | 23 / 7 | 60 (17) · 2,2 s · 345 px | 1.392 |
| M1 Mahir | 59 (33) | 56 (50) | 42 (1.166)\* | 38 / 22 | 60 (33) · 1,3 s · 345 px | 2.299 |
| M1 Expert | 58 (67) | 59 (50) | 60 (33) | 44 / 28 | 60 (17) · 1,5 s · 345 px | 2.695 |
| M2 Pemula | 59 (33) | 57 (130) | 55 (83) | 31 / 15 | 60 (33) · 0,7 s · 357 px | 1.852 |
| M2 Menengah | 60 (17) | 56 (83) | 60 (17) | 39 / 23 | 60 (33) · 1,3 s · 345 px | 2.418 |
| M2 Mahir | 60 (17) | 60 (33) | 60 (17) | 28 / 12 | 60 (17) · 1,9 s · 345 px | 1.694 |
| M2 Expert | 59 (83) | 60 (17) | 60 (17) | 47 / 31 | 60 (33) · 2,5 s · 345 px | 2.891 |
| M3 Pemula | 60 (17) | 60 (17) | 60 (33) | 37 / 21 | 60 (33) · 1,5 s · 345 px | 2.239 |
| M3 Menengah | 60 (17) | 60 (17) | 60 (17) | 23 / 7 | 60 (17) · 1,6 s · 345 px | 1.386 |
| M3 Mahir | 60 (17) | 60 (17) | 60 (17) | 28 / 12 | 60 (17) · 1,6 s · 345 px | 1.687 |
| M3 Expert | 60 (17) | 60 (17) | 60 (17) | 36 / 20 | 60 (33) · 4,6 s · 469 px | 2.178 |
| M4 Pemula | 60 (17) | 60 (17) | 60 (17) | 33 / 17 | 59 (67) · 1,7 s · 279 px | 1.997 |
| M4 Menengah | 60 (17) | 60 (17) | 60 (17) | 27 / 11 | 59 (50) · 2,3 s · 227 px | 1.627 |
| M4 Mahir | 60 (17) | 60 (17) | 60 (17) | 33 / 17 | 59 (50) · 2,3 s · 211 px | 1.988 |
| M4 Expert | 60 (17) | 60 (17) | 60 (17) | 25 / 9 | 59 (50) · 3,1 s · 214 px | 1.513 |

\* M1 Mahir Rendah: satu frame 1,2 detik pada putaran pertama. Saat diukur ulang hasilnya 60 FPS (frame terburuk 17 ms), juga Tinggi 59 dan Sedang 60, jadi jedanya tidak terulang. Penyebabnya belum diketahui (kemungkinan langkah simulasi jaringan yang jatuh di jendela ukur, atau gangguan dari mesin). Diselidiki ulang di bagian 14e: tidak terulang dalam 66 pengukuran, dan dugaan "langkah simulasi" gugur.

Ringkasan:
- Semua level memenuhi anggaran: Sedang ≥ 45 FPS, ponsel tiruan ≥ 30 FPS, draw call < 150 (maksimal 47).
- Gerak dikurangi: 0 draw call saat diam di ke-16 level, artinya render sesuai permintaan berjalan.
- Mode 2D: canvas tersembunyi dan ilustrasi SVG ada di ke-16 level.
- Deskripsi teks ada di semua level (285–835 huruf). Tidak ada kendali tanpa nama.
- Tanpa luapan di ponsel. Modul 4 lengkap: sumber, waktu, dan catatan edukatif.

### Temuan dan perbaikan
1. **Monte Carlo membekukan halaman (bagian 13)** → dipindah ke Web Worker (`core/mcWorker.ts`, `core/mcAsync.ts`). Widget Materi dan visual Expert memakai jalur yang sama.
   - Kode perhitungannya sama, jadi hasil per benih identik. Ini diuji dengan unit test dan dengan check-m4x/check-m4xv yang membandingkan Materi dan Visual.
   - Selama menghitung, hasil lama diredupkan (`aria-busy`) dan status menulis "Menghitung 5.000 jalur…". Hasil dari permintaan yang sudah tergantikan dibuang.
   - Bila Worker tidak tersedia, perhitungan jatuh ke cara sinkron yang sama. CSP sudah mengizinkan `worker-src 'self'`.
   - Diukur dengan backend nyata, "Benih lain" ×3. Desktop: long task 59–81 ms; sebelumnya halaman membeku 200–700 ms. Ponsel tiruan (CPU 4×): 71–282 ms, yaitu menggambar ulang grafik dan membangun geometri 300 jalur yang tetap di thread utama.
2. **Sampel lebih pendek dari horizon tanpa peringatan (bagian 13)** → `shortSampleWarning()`.
   - Baris sumber menandai "(SAMPEL PENDEK)", dan zona Data serta widget Materi menulis peringatannya. Contoh dengan backend nyata: "sampel hanya 52 return mingguan, lebih pendek dari horizon 156 minggu… ±3× kali".
   - Unit test ditambahkan.
3. **Backend: `/api/price/pipeline` sesekali galat 500.** `PriceStore.stats()` menjumlah ukuran `*.sqlite*`, tetapi SQLite bisa menghapus berkas `-wal` di antara glob dan `stat()`, sehingga terjadi `FileNotFoundError`. Ini terlihat di log backend saat audit.
   - Perbaikan: berkas yang hilang dihitung 0 byte.
   - Uji `test_stats_tahan_berkas_wal_hilang` ditambahkan.
4. **M2 Pemula: zona Data tanpa tabel** (hanya daftar). Kini daftar itu menjadi tabel "Tahap · Ukuran · Sifat"; tahap aktif ditandai `aria-current="step"`.
5. **M3 Menengah dan M3 Expert tanpa tabel pada keadaan awal**: bukan cacat. Tabel muncul setelah transaksi atau PSBT dibuat di Materi, dan sebelum itu zona Data menulis "Belum ada …". Audit kini membedakan keadaan ini.

### Status daftar "belum diverifikasi" bagian 1–13
- **Sudah tidak berlaku:**
  - "Level selain M1/M2 Pemula masih teks biasa": ke-16 level kini punya visual.
  - "Modal siaran dua langkah belum dipasang": terpasang di Modul 3 (bagian 5) dan di Capstone/Studio.
  - Peringatan sampel pendek dan Monte Carlo di thread utama: diperbaiki di atas.
- **Diukur ulang di audit ini:**
  - Bagian 9, "FPS build akhir saat mesin tenang": M1 Expert 58/59/60, frame terburuk saat diam 67 ms.
  - Bagian 10, "draw call belum diukur langsung": M4 Pemula 33 (Tinggi) / 17 (Rendah).
- **Masih terbuka (tidak bisa diverifikasi di mesin ini):**
  - ponsel sungguhan, Firefox, Safari, dan pembaca layar (NVDA/VoiceOver);
  - TBT mobile saat pemuatan awal;
  - harga nyata lebih dari 365 hari: mempool.space tidak menjawab tepat waktu dari mesin ini, dan CoinGecko gratis hanya 365 hari;
  - siaran ke Bitcoin Core regtest sungguhan.
- **Masih terbuka (keterbatasan model, sengaja):** model jaringan, mempool, dan serangan adalah SIMULASI skala kecil; agregasi MuSig2 hanya ilustrasi.
- **Belum diselidiki:**
  - ~~frame 150 ms saat mulai memutar M4 Expert di Tinggi, dan frame 200 ms saat memutar M4 Menengah di Sedang~~ → diselidiki di bagian 14c;
  - jeda 1,2 detik sekali di M1 Mahir Rendah (tidak terulang; lihat bagian 14e). Polanya mirip jeda GPU di bagian 14c, tetapi belum dibuktikan;
  - unit test `netSim` (1.500 langkah) sempat melewati batas waktu saat CPU penuh oleh regresi yang berjalan bersamaan. Saat dijalankan sendiri tes itu lulus.

### Hemat daya saat diam (keputusan pemilik proyek: opsi b), `three/engine/idle.ts`, `three/engine/director.ts`
Audit menemukan bahwa dengan gerak normal setiap ruang terus menggambar 60 frame per detik walau pengguna diam (1.400–2.900 draw call/detik, kolom terakhir tabel). Kini loop render punya tiga keadaan (`canvas.dataset.idle`):
- **aktif:** render penuh. Kurang dari 4 detik sejak aktivitas terakhir, atau kamera sedang terbang.
- **hemat:** 4–15 detik tanpa aktivitas. Animasi ambien tetap berjalan, tetapi hanya 30 frame per detik; frame vsync lainnya dilewati tanpa render dan tanpa biaya GPU.
- **diam:** lebih dari 15 detik tanpa aktivitas. Render berhenti; gambar terakhir tetap tampil.

Aktivitas yang membangunkan render:
- gerak pointer (juga tanpa paralaks), sentuh, roda, tombol, gulir;
- penerbangan kamera;
- setiap `invalidate()` dari ruang, yaitu data atau visual berubah. Contohnya: pemutaran Modul 4, simulasi, blok baru di landing.

Gerak dikurangi tetap render sesuai permintaan seperti sebelumnya.

Frame mode hemat tidak dinilai oleh pengatur kualitas Otomatis (`governor.reset()`), jadi 30 FPS saat diam tidak menurunkan kualitas. Diperiksa di landing dengan kualitas Otomatis: tetap "Sedang" setelah 21 detik diam dan setelah bangun.

Hasil (`audit-levels.mjs`, bagian `idle`, kualitas Sedang): di ke-16 level, frame yang digambar per detik adalah aktif 40–61, hemat 29–30, diam 0, dan setelah gerak pointer 58–61. Landing: hemat → diam setelah 16 detik, aktif lagi sesaat ketika blok baru tiba dari backend, lalu kembali hemat → diam.

Uji yang disesuaikan:
- check-levels mengukur "satu loop render" setelah gerak pointer, yaitu saat aktif.
- Pengukuran FPS di audit-levels mengirim gerak pointer tiap detik agar mengukur render penuh.

Belum diverifikasi:
- Penghematan baterai/GPU yang nyata di laptop atau ponsel belum diukur. Yang diukur hanya jumlah frame dan draw call.
- Bila sebuah ruang menjalankan animasi lebih dari 15 detik tanpa `invalidate()`, animasinya berhenti sampai ada aktivitas. Tidak ditemukan di regresi.

### Hasil uji setelah perbaikan
- Unit 718 (55 berkas), `tsc` bersih, backend pytest 131.
- check-m4xv 31/31, check-m4x 38/38.
- Audit ulang level dengan temuan: tanpa temuan.
- Setelah hemat daya: unit 720 (56 berkas), tsc bersih; audit 16 level dengan bagian `idle` (aktif/hemat/diam/bangun sesuai di semua level; tiga angka FPS rendah di putaran panjang tidak terulang saat diukur ulang: M1 Mahir 56–58, M3 Menengah 58–60).
- Regresi penuh semua skrip `check-*` dan axe 16 level: semua lulus (24 skrip, termasuk check-levels 37/37 dan check-cap 39/39; axe 16/16 level tanpa luapan; galat halaman 0).

## Bagian 14c: Frame lambat saat memutar Modul 4 (Expert dan Menengah)

Metode:
- Skrip ukur sementara (tidak disimpan) dengan build produksi dan data harga SINTETIS. Kedua level di kualitas Tinggi dan Sedang, masing-masing diputar dua kali per halaman.
- Yang dicatat: setiap frame (rAF), long task, `long-animation-frame` (LoAF, termasuk atribusi skrip), dan pemanggilan `linkProgram` WebGL.
- Profil CPU (CDP) di server dev, dan trace Chromium untuk semua proses, termasuk kategori GPU, ANGLE, dan Skia.

Mesin: Intel UHD, Chromium Playwright, ANGLE D3D11, 1440×900.

### Temuan 1: biaya JS per tick yang sia-sia (diperbaiki)
Setiap tick pemutaran (100 ms) memformat puluhan angka: kartu, status, label 3D, dan tanda ± (`sign` memformat dua kali). Setiap pemformatan membuat `new Intl.NumberFormat`. Di profil, `nf` (M4 Expert) memakan 336 ms waktu sendiri, dan `usd` (M4 Menengah) 274 ms, untuk dua putaran.
- `core/numfmt.ts` (baru): `numFmt(opsi)` menyimpan formatter id-ID per opsi. Semua 18 tempat yang membuat formatter per pemanggilan kini memakainya: Modul 4 visual, `priceData`, widget Materi, `journey`, `montecarlo`. Hasil format identik; diuji dengan unit test yang membandingkannya dengan formatter baru.
- `fanRoom`: kursor minggu tidak lagi membuat `BufferGeometry` baru setiap tick. Geometrinya tetap, hanya `position.x` yang digeser.
- Profil CPU, dua putaran di Tinggi, waktu inklusif:

  | Level | `tick` (sebelum → sesudah) | `onAnchors` (sebelum → sesudah) |
  |---|---|---|
  | M4 Expert | 445 → 82–176 ms | 572 → 409–462 ms |
  | M4 Menengah | 498 → 139–184 ms | 644 → 423–442 ms |

- Sisa terbesar di `onAnchors` adalah satu layout per tick di `placeLabels`, saat ukuran label dibaca setelah teksnya berubah. Pembacaan ini sudah sekali per tick dan memang dibutuhkan untuk menghindari tabrakan label, jadi tidak diubah.
- FPS rata-rata saat putar ternyata sangat berisik di mesin ini: 42–59 FPS antar putaran pada build yang sama, tergantung beban mesin. Perbandingan A/B build lama dan baru secara bergantian tidak memberi selisih FPS yang bisa diklaim. Yang terukur pasti hanya turunnya waktu JS per tick. Saat mesin tenang, kedua level diputar pada 56–60 FPS.

### Temuan 2: jeda ±0,4–1 detik berasal dari proses GPU, bukan dari skrip halaman
Frame "150 ms / 200 ms" dari bagian 11 dan 13 termasuk keluarga yang sama. Kadang muncul satu frame 800–1.000 ms saat putar.
- **LoAF:** frame 830–1.017 ms tanpa skrip, `blockingDuration` 0, render 2–3 ms. Thread utama menganggur selama jeda.
- **Trace:** jeda terjadi di proses GPU (`CrGpuMain`), pada `RendererRasterWorker` → `CommandBuffer::Flush` selama 815–910 ms, tanpa event anak, termasuk dengan kategori ANGLE dan Skia. Artinya tertahan di dalam driver atau ANGLE, di bagian yang tidak terekam.
- **Pemicu yang dicoret:**
  - Tidak ada `linkProgram` WebGL selama putar, jadi bukan kompilasi shader three.js.
  - Saat diam 14 detik di 8 halaman: 0 jeda.
  - Diputar berulang di halaman yang sama (21 putaran, dengan bagian DOM bergantian disembunyikan): 0 jeda.
  - Dengan `--disable-gpu-rasterization` jeda tetap muncul (2 dari 8), jadi bukan khusus raster GPU.
- **Pola:** hanya pada halaman level pertama setelah browser diluncurkan dengan profil KOSONG (Playwright memakai profil sementara, sehingga cache shader GPU di disk selalu kosong). Dibandingkan bergantian pada build yang sama:
  - profil baru: 2 dari 12 peluncuran ada jeda (817 dan 800 ms);
  - profil persisten (cache tetap ada, seperti browser pengguna sungguhan): 0 dari 24 peluncuran, dengan FPS putar 51–60.
- **Kesimpulan:** kemungkinan besar biaya awal "dingin" driver (kompilasi atau pembuatan state GPU di ANGLE D3D11). Di browser pengguna dengan profil tetap, ini diperkirakan terjadi paling banyak sekali. Tidak ada perbaikan di kode aplikasi, karena tidak ada kerja halaman yang bisa dipindah atau dihapus.

### Belum diverifikasi bagian 14c
- Isi jeda di dalam driver tidak terlihat di trace, jadi penjelasan "cache dingin" adalah kesimpulan dari pola (24 vs 12 peluncuran), bukan bukti langsung.
- Hanya satu mesin (Intel UHD, ANGLE D3D11). GPU lain, Firefox, Safari, dan ponsel sungguhan belum diukur. Edge, Chrome, dan emulasi ponsel sudah diukur di bagian 14d.
- Jeda 1,2 detik di M1 Mahir Rendah (bagian 14) kemungkinan dari keluarga yang sama, tetapi tidak diuji ulang dengan trace.

### Hasil uji bagian 14c
- Unit 722 (57 berkas; 2 baru untuk `numFmt`), `tsc` bersih.
- Regresi penuh (build produksi, preview 4173 + backend 8010): semua lulus, yaitu 24 skrip `check-*` (termasuk check-m4xv 31/31, check-m4mv 33/33, check-m4x 38/38, check-levels 37/37, check-cap 39/39), axe 16/16 level tanpa luapan, dan galat halaman 0.

## Bagian 14d: Pemutaran M4 di Edge, Chrome, dan emulasi ponsel
Pemilik proyek tidak bisa menguji di perangkat lain, jadi pengukuran dilakukan di mesin yang sama dengan browser yang terpasang. Firefox dan Safari tidak terpasang. Mengunduh browser tambahan tidak dilakukan.

**Cara:**
- Build produksi `f4289b6` dan data harga SINTETIS (di-mock, sama seperti `check-m4*`).
- Tiap konfigurasi diluncurkan dengan profil browser baru, headless, dengan ANGLE D3D11.
- Urutan per peluncuran: Expert, Menengah, Expert, Menengah. Tiap putaran diukur 8 detik sejak tombol Putar ditekan, memakai sampel `requestAnimationFrame` dan Long Animation Frames.
- Emulasi ponsel: 390×844, DPR 3, sentuh, UA Android, dan CPU diperlambat 4× atau 6× lewat CDP. GPU tidak ikut diperlambat, jadi ini perkiraan kasar, bukan ponsel sungguhan.

**Hasil** (FPS rata-rata; "frame >50 ms" = jumlah dalam 8 detik; urutan Expert#1, Menengah#1, Expert#2, Menengah#2):

| Konfigurasi | FPS | Frame terburuk | Frame >50 ms |
|---|---|---|---|
| Edge 158, Tinggi (2 peluncuran) | 59–60 | 18–50 ms | 0 |
| Chrome 158, Tinggi | 60 | 18–33 ms | 0 |
| Chromium Playwright 159, Tinggi | 45 / 50 / 57 / 52 | 1000 ms (Expert#1), lainnya ≤100 ms | 0–4 |
| Ponsel, Otomatis (= Rendah), CPU 4× | 59–60 | 33–117 ms | 0–2 |
| Ponsel, Otomatis (= Rendah), CPU 6× | 56–58 | 117–200 ms | 1–2 |
| Ponsel, Sedang dipilih manual, CPU 4× | 50–55 | 100–183 ms | 6–12 |
| Ponsel, Tinggi dipilih manual, CPU 4× | 42–48 | 133–367 ms | 8–25 |

**Temuan:**
- **Edge dan Chrome:** mulus di kedua level, tanpa beku, termasuk pada putaran pertama dengan profil baru. Beku 1 detik pada putaran pertama hanya muncul lagi di Chromium Playwright, sesuai temuan 2 bagian 14c.
- **Ponsel dengan pilihan bawaan (Otomatis):** ponsel mendapat Rendah dan pemutaran tetap mulus, bahkan dengan CPU 6×.
- **Ponsel bila pengguna memilih Sedang atau Tinggi sendiri:** terjadi patah 100–200 ms berulang. Menurut Long Animation Frames, isinya adalah:
  - callback animasi (render three.js plus penempatan label) 45–90 ms dalam waktu yang diperlambat;
  - 20–45 ms di antaranya adalah layout yang dipaksa oleh `placeLabels` setelah tick mengubah teks kartu;
  - tick `setInterval` itu sendiri hanya 5–20 ms.
- Gubernur kualitas menurunkan Tinggi ke Sedang sesuai rancangan: FPS paruh kedua naik di sebagian putaran. Gubernur hanya melihat rata-rata FPS, jadi Sedang dengan rata-rata 50 dan patah berkala tetap dipertahankan.

**Yang dicoba dan tidak diterapkan:** `contain: content` pada zona Materi dan Data, dengan A/B 2×2 peluncuran. Total layout paksa tidak berubah melewati noise (A 42–514 ms, B 264–448 ms), FPS juga sama. Layout itu sudah satu kali per frame, dan memindahkannya tidak mengurangi kerja, jadi kode tidak diubah.

**Belum diverifikasi:**
- Ponsel sungguhan, karena GPU ponsel jauh lebih lemah dan emulasi tidak memperlambat GPU.
- Firefox, Safari, dan GPU selain Intel UHD.
- Apakah gubernur sebaiknya juga bereaksi pada patah berkala, bukan hanya rata-rata FPS. Ini keputusan rancangan dan belum diubah.

## Bagian 14e: Jeda 1,2 detik di M1 Mahir saat diam
**Cara:**
- Urutan sama dengan audit bagian 14: Tinggi, lalu Sedang, lalu Rendah, masing-masing halaman baru dalam satu browser. Tunggu 2,5 detik setelah scene siap, lalu ukur 4 detik diam dengan gerak pointer tiap detik supaya loop tetap aktif.
- 20 peluncuran Chromium Playwright: 10 dengan profil baru, 10 dengan profil persisten. Ditambah 2 peluncuran pembanding.
- Build produksi `f4289b6`. Long Animation Frames direkam sejak halaman mulai dimuat, bukan hanya di jendela ukur.

**Hasil:**
- **Jeda tidak terulang.** 66 pengukuran (22 peluncuran × 3 kualitas) semuanya 59–60 FPS, dengan frame terburuk 17–50 ms dan tanpa satu pun frame >300 ms di jendela ukur.
- **Dugaan lama "langkah simulasi jatuh di jendela ukur" gugur.** Simulasi M1 Mahir hanya berjalan setelah tombol Jalankan ditekan (`setInterval` di `m1maVisual.ts`); saat diam tidak ada timer halaman.
- **Yang tersisa:** frame panjang tanpa skrip (330–390 ms, tanpa waktu blokir, render 1–13 ms) muncul sesekali sekitar 2 detik sebelum jendela ukur, di profil baru maupun persisten. Polanya sama dengan jeda proses GPU di bagian 14c, hanya lebih pendek. Frame 1,2 detik pada audit kemungkinan kejadian langka dari keluarga ini atau gangguan dari mesin. Ini tidak terbukti, karena tidak bisa dipicu ulang.
- **Kode tidak diubah**, karena tidak ada kerja halaman yang terkait jeda ini.

**Temuan sampingan (belum ditangani):**
- Saat level dibuka langsung lewat URL (muat halaman penuh), ada satu frame 450–750 ms di awal. Isinya evaluasi modul utama 190–470 ms, termasuk forced layout sekitar 130–170 ms.
- Ini tidak khas M1 Mahir: M2 Mahir 400–470 ms skrip, M4 Pemula di bawah ambang.
- Biasanya muncul pada halaman ke-2 dan ke-3 dalam browser yang sama, bukan yang pertama. Pada build tanpa minify polanya berbeda (yang panjang justru `import.then` dan frame pertama scene di halaman pertama).
- Ini biaya sekali saat halaman dimuat, sebelum pengguna berinteraksi. Navigasi di dalam aplikasi (tanpa muat ulang) belum diukur. Ditangani di bagian 14f.

## Bagian 14f: Frame panjang saat level dibuka (widget Materi)
**Cara:**
- Trace Chromium dan profil CPU (CDP, sampel 100 µs) saat level dibuka lewat URL, pada build tanpa minify supaya nama fungsi terbaca.
- Halaman ke-2 dalam browser yang sama, untuk ke-16 level.
- A/B navigasi di dalam aplikasi dan centang checklist: build lama (`git stash`) vs baru, dua putaran.

**Temuan:**
- **Layout paksa.** Layout yang dipaksa (98 ms, 1.136 objek) berasal dari `focus()` ke `#konten` di `render()` (`main.ts`). Itu adalah layout pertama halaman yang memang harus terjadi sebelum gambar pertama; memindahkannya tidak mengurangi kerja, jadi tidak diubah.
- **Widget Materi menjalankan kriptografi sungguhan secara sinkron saat dibangun, sebelum gambar pertama:**

  | Widget | Level | Biaya | Isi |
  |---|---|---|---|
  | `sighashLabWidget` | M3 Expert | 540 ms | 42 + 6 verifikasi ECDSA dengan `core/ec` |
  | `chainWidget` | M1 Menengah | 163 ms | penambangan rantai contoh |
  | `taprootWidget` | M2 Expert | 103 ms | — |
  | `rbfCpfpLabWidget` | M3 Mahir | 95 ms | — |
  | `descriptorWidget` | M2 Expert | 57 ms | — |
  | `passphraseWidget` | M2 Mahir | 52 ms | PBKDF2 2048 putaran |
  | `schnorrWidget` | M2 Expert | 46 ms | — |
  | `ecdsaWidget` | M2 Mahir | 45 ms | — |
- **Centang di level yang sama ikut membayar biaya ini lagi.** Mencentang latihan atau checklist memanggil `rerender()` dan membangun ulang semua widget, kecuali empat widget berkeadaan. Akibatnya di M3 Expert setiap centang memakan ±530 ms.

**Perubahan:**
1. **Widget dibangun setelah gambar pertama** (`ui/pages.ts`, `deferredWidget`). Saat level baru dibuka, tiap widget diganti slot "Menyiapkan alat interaktif…" (`aria-busy`). Setelah frame berikutnya, slot diisi satu per task `setTimeout`. Widget yang halamannya sudah ditinggalkan tidak dibangun. Gambar ulang di level yang sama tetap sinkron, supaya tinggi halaman dan posisi gulir tidak berubah.
2. **Semua widget disimpan selama pengguna tetap di level yang sama**, bukan hanya empat widget berkeadaan. Centang tidak lagi menghitung ulang, dan isian pengguna di widget tidak hilang. Cache tetap dibuang saat pengguna meninggalkan level.
3. **Lab sighash berjalan di Web Worker** (`core/sighashWorker.ts`, `core/sighashAsync.ts`, dengan pola sama seperti Monte Carlo).
   - Kunci acak sesaat dibuat dan dibuang di dalam Worker (`runSighashLabFresh`), tidak dikirim ke halaman.
   - Bila Worker tidak tersedia, perhitungan sinkron yang sama dipakai sebagai cadangan.
   - Hasil lama tetap tampil sampai hasil baru tiba; tombol dinonaktifkan selama menghitung.
   - Kode verifikasinya tidak diubah.

**Hasil (Intel UHD, Chromium Playwright, build tanpa minify):**

| Ukuran | Sebelum | Sesudah |
|---|---|---|
| Frame modul saat level dibuka lewat URL | 127–714 ms (M3 Expert 714, M2 Expert 390, M1 Menengah 310, M2 Mahir 277, M3 Mahir 247) | 122–184 ms di ke-16 level |
| Navigasi ke level dalam aplikasi, kerja sinkron: M3 Expert | 623–737 ms | 147–194 ms |
| … M2 Expert | 303–397 ms | 218–225 ms |
| … M1 Menengah | 230–261 ms | 208–228 ms |
| Centang checklist, kerja sinkron: M3 Expert | 530–537 ms | 42–72 ms |
| … M2 Expert | 204–277 ms | 29–91 ms |
| … M1 Menengah | 198–271 ms | 66–82 ms |

Setelah gambar pertama, widget dibangun dalam task terpisah; yang terpanjang 183 ms (rantai contoh M1 Menengah). Di M1 Menengah kerja navigasi sinkron hampir tidak berubah; sisanya kemungkinan pembangunan visual 3D level itu, tetapi belum diprofil.

**Uji:**
- Unit 724 (58 berkas; 2 baru untuk `runSighashLabAsync`: pola valid/batal sama dengan versi sinkron, dan tanda tangan berbeda tiap panggilan). `tsc` bersih, uji penjaga kunci lulus.
- Regresi penuh di build produksi: 24 skrip `check-*` lulus, axe 16/16 level tanpa luapan, galat halaman 0.
- Cek langsung M3 Expert di build produksi:
  - Worker dimuat dan tabel 6 × 7 tampil dengan pola BIP143.
  - Setelah tombol "kunci baru" ditekan, tanda tangan berganti dan pola tetap sama.
  - 0 permintaan ke luar origin, 0 galat.

**Belum diverifikasi atau belum ditangani:**
- **Frame tanpa skrip sekitar 1 detik setelah level dibuka.** Panjangnya 300–470 ms, tanpa waktu blokir, dengan render 1–13 ms. Frame ini muncul di ke-16 level, baik sebelum maupun sesudah perubahan. Polanya sama dengan jeda proses GPU di bagian 14c; dugaan saya ini terkait pergantian scene ke ruang level, tetapi belum diselidiki.
- **Widget lain dengan kriptografi** (rantai contoh, taproot, RBF/CPFP) masih berjalan di thread utama, 95–183 ms per task setelah gambar pertama. Tombol "ulang" di widget itu juga masih sinkron.
- **Mode 2D (kualitas Mati):** tidak ada cache level, jadi centang tetap membangun ulang semua widget. Perilaku ini sama dengan sebelumnya.
- Ponsel sungguhan, Firefox, dan Safari belum diukur.

## Bagian 14g: Frame tanpa skrip ±1 detik setelah level dibuka
**Cara:**
- Trace Chromium dengan kategori GPU/cc/viz, Long Animation Frames, dan penanda peristiwa WebGL (`linkProgram`, `texImage2D`, ukuran kanvas).
- A/B dengan mematikan panggilan gambar WebGL dalam jendela waktu tertentu (hanya di skrip uji).
- Beberapa cara masuk: tab baru, reload, klik tautan dari halaman lain di situs yang sama, dan dari halaman `data:`.
- Diuji di Chromium 159 (bawaan Playwright), Chrome 158, dan Edge 158.

**Mekanisme (Chromium 159):**
- Tepat ±1 detik setelah dokumen dimuat, thread utama menjalankan task tertunda bawaan browser (`task_delay` 1 dtk) yang menghancurkan `LayerTreeHost` dokumen sebelumnya.
- Penghancuran itu memanggil `Finish` pada compositor. Di proses GPU, satu perintah teardown (`RendererCompositor`, `put_offset 1`) tertahan 411 ms di dalam driver, dan selama itu thread utama halaman terblokir.
- Ini terjadi di semua cara masuk di atas, tetapi hanya bila 3D aktif. Dengan 3D mati, atau di halaman glosarium, tidak ada stall.
- Panggilan gambar WebGL dimatikan 0–1.400 ms: stall hilang, dan tidak muncul juga saat gambar dimulai sesudahnya. Dimatikan hanya 950–1.400 ms: stall masih 294–308 ms (normal 364–416).
- Kesimpulan: yang ditunggu adalah kerja driver dari gambar-gambar PERTAMA (±650–950 ms; kemungkinan kompilasi shader saat pertama dipakai), bukan render terus-menerus.

**Di Chrome 158 dan Edge 158 stall ini tidak muncul** (2 peluncuran masing-masing). Jadi ini khas build Chromium uji, dan kode aplikasi tidak diubah.

**Temuan di Chrome/Edge (belum ditangani, butuh keputusan):**
- Frame awal scene (±600–680 ms) berisi skrip 178–310 ms dengan blokir 128–248 ms. Di Chromium uji frame yang sama ±145–177 ms.
- Profil Chrome, biaya sekali saja:
  - `onFirstUse` three.js (`getProgramInfoLog`/`getShaderInfoLog` yang menunggu penautan 16 program shader): ±130 ms.
  - `computeBoundingSphere` sebuah InstancedMesh saat culling pertama: ±78 ms.
  - `onBeforeRender` pertama: ±71 ms.
  - `EdgesGeometry`: ±24 ms.
- A/B melewati log shader (hanya di skrip uji): blokir 183–195 ms dibanding 202–248 ms. Hanya ±40–50 ms yang hilang, karena sisanya adalah waktu menunggu driver menautkan shader.
- Perbaikan yang berarti: jangan menggambar scene sebelum `compileAsync` selesai, dan kompilasi juga pass efek (bloom dan lainnya) di latar. Akibatnya scene akan tampil sedikit lebih lambat (perkiraan ±0,1–0,2 dtk) agar halaman tidak membeku. Ini keputusan rancangan dan belum dibuat.
- `computeBoundingSphere` dan `onBeforeRender` pertama bisa dipindah ke waktu bangun atau dihindari dengan bola batas tetap. Ini belum diukur per ruang.

## Bagian 14h: Gerbang kompilasi shader (keputusan pemilik proyek: scene boleh tampil sedikit lebih lambat)
**Perubahan (`three/engine/director.ts`):**
- **Gerbang.** Frame pertama Director tidak menggambar. Ia memulai `compileAsync` untuk scene, sekaligus untuk materi semua pass pasca-proses, termasuk pass di dalam efek (luminance, mipmap blur bloom).
  - Materi itu dikumpulkan oleh `postMaterials()`, karena pustaka tidak menyediakan daftarnya.
  - Gambar pertama baru dibuat setelah semuanya siap (KHR_parallel_shader_compile), atau setelah batas aman `WARM_MAX_MS` = 1,5 dtk.
  - Lama gerbang dicatat di `canvas.dataset.warmMs`.
- **Segitiga layar penuh untuk kompilasi** hanya membawa `position` dan `uv`, sama dengan milik postprocessing. Percobaan pertama dengan `PlaneGeometry` menambah `HAS_NORMAL`, sehingga kunci program berbeda: 4 program tetap ditautkan saat gambar pertama, dan 6 program terkompilasi sia-sia.
- Kompilasi berikutnya (ruang yang dibangun ulang, prewarm ruang lain) tidak berubah.

**Hasil:**
- Cara ukur: masuk ke level lewat klik tautan dari glosarium, build produksi lama vs baru, profil browser baru, Intel UHD.
- "Link sesudah" = jumlah program yang ditautkan setelah gambar pertama.

| Browser · level · kualitas | Blokir terbesar saat scene mulai | Link sesudah | Gambar pertama |
|---|---|---|---|
| Chrome · M2 Mahir · Sedang (2×) | 149–153 → 38–89 ms | 14 → 0 | +138–152 ms |
| Edge · M2 Mahir · Sedang (2×) | 122–133 → ≤66 ms (frame scene hilang) | 14 → 0 | +99–103 ms |
| Chromium · M2 Mahir · Sedang (2×) | 97–109 → 0 ms | 14 → 0 | +49–64 ms |
| Chrome · M2 Mahir · Tinggi | 164 → 58 ms | 14 → 0 | +117 ms |
| Chrome · M2 Mahir · Rendah | 82 → 39 ms | 5 → 0 | +33 ms |
| Chrome · M4 Expert · Sedang | 199 → 30 ms | 12 → 0 | +49 ms |
| Edge · M4 Expert · Sedang | 152 → 0 ms | 12 → 0 | +39 ms |
| Chrome · M1 Pemula · Sedang | frame scene 183 ms hilang | 6 → 0 | +99 ms |

- Gerbang berlangsung 48–110 ms.
- Total program 16 → 18: dua materi bloom cadangan (`KawaseBlurMaterial`, `CopyMaterial`) ikut dikompilasi di latar walau tidak dipakai saat mipmap blur aktif. Biayanya hanya di latar.
- Di M1 Pemula frame 151 ms (±280 ms) yang tersisa adalah frame muat halaman, bukan frame scene.
- Stall Chromium 159 di ±1 dtk (bagian 14g) tetap ada, karena itu kerja driver saat gambar pertama, bukan penautan.

**Uji:**
- Unit 725 (59 berkas; 1 baru: `postMaterials` mengumpulkan EffectMaterial, Luminance, Downsampling, Upsampling tanpa duplikat). `tsc` bersih.
- Regresi penuh di build produksi: 24 skrip `check-*` lulus, axe 16/16, galat halaman 0.
- Gerak dikurangi tetap menggambar scene (32 draw dalam 2,5 dtk), lalu berhenti saat diam (+0 dalam 2 dtk berikutnya). Gerak normal tetap berjalan terus.

**Belum diverifikasi:**
- Browser tanpa KHR_parallel_shader_compile (mis. Firefox). Di sana `compileAsync` selesai segera dan biaya penautan kembali ke gambar pertama, seperti sebelumnya; ini belum diukur.
- Ponsel sungguhan.
- `computeBoundingSphere` dan `onBeforeRender` pertama (bagian 14g): lihat bagian 14i.

## Bagian 14i: Bola batas, persiapan render, dan cek log shader
**Yang diminta:** menangani biaya `computeBoundingSphere` (±78 ms) dan `onBeforeRender` (±71 ms) pada frame pertama, yang tercatat di bagian 14g.

**Temuan (profil CPU Chrome, 16 level, masuk lewat klik dari glosarium, build tanpa minifikasi):**
- `computeBoundingSphere` hanya 0–6 ms dan `onBeforeRender` 0–3 ms per pembukaan level. Angka 78/71 ms di bagian 14g **tidak terulang**. Dugaan saya angka itu adalah biaya waktu inklusif yang tertimpa kerja lain di frame yang sama (sebelum gerbang 14h), tetapi dugaan ini belum dibuktikan. Karena biayanya kecil, keduanya tidak diubah.
- Biaya yang masih tersisa adalah `onFirstUse` di three.js. Saat program shader pertama kali dipakai (`WebGLProgram.getUniforms` ← `setProgram` ← `renderBufferDirect`) dengan `renderer.debug.checkShaderErrors = true` (bawaan three), three memanggil `getProgramInfoLog` dan `getShaderInfoLog` untuk tiap program. Di Chrome setiap panggilan itu bolak-balik sinkron ke proses GPU, walau kompilasinya sudah selesai di gerbang 14h. Terukur 130–244 ms di dalam frame 600–1000 ms.
- A/B dengan kedua fungsi itu ditambal agar langsung mengembalikan "" (2 ronde; level M2 Menengah, M3 Expert, M4 Expert, M1 Pemula), memakai blokir adegan (LoAF setelah 450 ms):

| Browser | Dengan cek log | Tanpa cek log |
|---|---|---|
| Chrome | 32–141 ms | 0–35 ms |
| Edge | 0–50 ms | 0–31 ms |

**Perubahan (`director.ts`):**
- `renderer.debug.checkShaderErrors = import.meta.env.DEV`. Mode dev tetap memakai cek bawaan three, lengkap dengan log galatnya. Build produksi tidak lagi membaca log di jalur render.
- Pengganti di produksi: `checkPrograms()` memeriksa `LINK_STATUS` tiap program di `renderer.info.programs`, satu kali per program (`failedPrograms()`, ada uji unitnya).
  - Pemeriksaan berjalan 1 dtk (`PROGRAM_CHECK_MS`) setelah gerbang kompilasi selesai, 1 dtk setelah setiap pindah ruang, dan saat adegan masuk keadaan diam. Dengan begitu program ruang baru ikut diperiksa di luar jalur frame. Saat itu program sudah pasti tertaut, karena three menautkannya pada gambar pertama.
  - Hasilnya ditulis di `canvas.dataset.shaderCek` (jumlah program yang sudah diperiksa) dan `canvas.dataset.shaderGalat` (nama program yang gagal). Tidak ada `console`.
  - `tools/check-all-levels.mjs` sekarang juga memastikan ruang `lv-…` yang benar tampil, menunggu `shaderCek`, dan gagal bila `shaderGalat` terisi.
- **Kelemahan lama `check-all-levels` (ditemukan saat menambah cek ini).**
  - Skrip menulis progres "selesai" ke localStorage setelah aplikasi termuat, lalu store progres menimpanya. Akibatnya 12 level selain Pemula selama ini tampil sebagai **"Level terkunci"**. Hasil "16/16 lulus axe" di bagian-bagian sebelumnya hanya benar-benar mengaudit 4 halaman level Pemula, ditambah 12 halaman terkunci.
  - Perbaikan: muat ulang halaman setelah menulis progres, lalu periksa judul (bukan "terkunci") dan ruang adegan.
  - Hasil setelah perbaikan: ke-16 level terbuka, lulus axe, tanpa luapan. Cek tautan berjalan untuk setiap ruang: jumlah program yang diperiksa naik dari 5 ke 33 sepanjang 16 level, 0 galat.
  - Dari 24 skrip `check-*.mjs` lainnya, 23 mengisi localStorage lewat `addInitScript` sebelum halaman dimuat, dan `check-ui` tidak mengisi progres sama sekali. Jadi skrip-skrip itu tidak terkena masalah ini.
- Yang hilang di produksi: teks log galat kompilasi. Program yang gagal tetap terdeteksi (namanya tercatat), tetapi pesan galatnya hanya terlihat di mode dev.

**Hasil (build produksi lama vs baru, profil browser baru, Intel UHD, kualitas Sedang, 2 ronde × 4 level):**

| Browser | Blokir adegan terbesar, lama | Blokir adegan terbesar, baru |
|---|---|---|
| Chrome | 0–90 ms (7 dari 8 pembukaan > 0) | 0 ms (8 dari 8) |
| Edge | 0–42 ms | 0–37 ms (setara; Edge sudah murah sebelumnya) |

- Cek tautan di build produksi, M1 Pemula: 12 program diperiksa, 0 galat. Gerbang 106–134 ms.
- Saat `LINK_STATUS` dipaksa gagal lewat tambalan, ke-12 program tercatat di `shaderGalat`.

**Uji:**
- Unit 726 (60 berkas; 1 baru: `failedPrograms` melaporkan program gagal dan menanyai tiap program sekali). `tsc` bersih.
- Regresi penuh di build produksi akhir: 24 skrip `check-*` lulus. `check-all-levels` yang sudah diperbaiki: 16/16 level terbuka, lulus axe, tanpa luapan, shader tertaut. Galat halaman 0.
- Catatan: tabel A/B di atas diukur sebelum cek tambahan saat pindah ruang dipasang. Cek itu berjalan 1 dtk setelah pindah ruang, di luar frame pembukaan level, dan tidak diukur ulang secara terpisah.

**Belum diverifikasi:**
- Firefox/Safari dan ponsel sungguhan (sama seperti 14h).
- Pada browser tanpa KHR_parallel_shader_compile, `LINK_STATUS` di `checkPrograms()` bisa menunggu kompilasi. Ini terjadi di luar frame, tetapi belum diukur.

## Bagian 14j: Uji kebocoran 20 siklus di ke-16 ruang level
**Alasan:** spesifikasi bagian 10 meminta "uji kebocoran 20×". Sampai sekarang uji itu (`check-rooms`) hanya melewati landing, peta, ruang modul, dan glosarium, belum ruang level.

**Alat baru: `tools/check-level-leak.mjs`.**
- Build produksi (CSP aktif), kualitas Sedang. Harga Modul 4 di-mock dengan data SINTETIS.
- Navigasi di dalam aplikasi (`location.hash`) melewati ke-16 level secara berurutan.
- Pemanasan: 1 siklus pelan (1,5 dtk per level, agar semua ruang tergambar) lalu 8 siklus cepat (agar kode JIT V8 stabil).
- Pengukuran: 20 siklus × 16 level (±140 dtk). Sebelum dan sesudahnya dicatat:
  - geometri dan tekstur GPU (`renderer.info`, kini juga `canvas.dataset.textures`);
  - heap JS setelah gc (CDP);
  - jumlah elemen DOM, Worker hidup, dan jumlah canvas;
  - galat halaman/konsol.

**Temuan: setiap kunjungan level menahan salinan halaman lama di memori.**
- Heap setelah gc naik hampir linear: 16,0 → 19,9 → 23,8 → 29,2 → 34,4 MB setelah 0/5/10/20/30 siklus, yaitu ±0,6 MB per siklus 16 level (±37 KB per kunjungan). Geometri/tekstur GPU, DOM, dan Worker tetap.
- Diff dua snapshot heap: yang bertambah adalah elemen DOM yang sudah terlepas (label opsi kuis, checkbox, sel tabel, SVG), yaitu satu halaman Materi utuh per kunjungan.
- Rantai penahan (snapshot heap):
  - `Set` pelanggan tingkat modul di `utxoSession.ts` → callback widget "Simulasi konsep UTXO" (M3 Pemula) → seluruh halaman lama;
  - pendengar `window` untuk `TICK_EVENT` → widget "Keadaan pipeline data harga" (Modul 4) → seluruh halaman lama.
- **Penyebab:** widget melepas langganannya secara "malas", hanya ketika menerima pemberitahuan berikutnya dan mendapati dirinya sudah terlepas dari DOM. Bila pemberitahuan itu tidak datang (pengguna tidak mengubah koin, atau tidak ada lagi tick harga setelah meninggalkan Modul 4), pelanggan lama tidak pernah dilepas.
  - Pola yang sama ada di penjelajah HD (`hdWidgets`), dompet (`walletWidgets`), harga terkini (`marketWidgets`), polling status transaksi (`feeWidgets`), dan kolom rahasia (`secretField`).

**Perbaikan: cakupan pembersih widget (`ui/lifecycle.ts`).**
- Widget mendaftarkan pembersihnya dengan `onDispose()` saat dibangun.
- Widget yang disimpan di cache level (`pages.ts`) memakai cakupan milik cache. Cakupan itu dibuang saat pengguna **meninggalkan** level, bukan saat halaman yang sama digambar ulang, sehingga widget yang disimpan tetap hidup selama pengguna di level itu (perilaku bagian 14f tetap).
- Widget lain (halaman tanpa cache, mode 2D) memakai cakupan render, yang dibuang di `leavePage()` sebelum halaman berikutnya dirender.
- Widget yang diubah:
  - simulasi UTXO dan penjelajah HD: langganan sesi dilepas;
  - panel pipeline: pendengar `TICK_EVENT` dilepas;
  - harga terkini: timer, hitung mundur, dan pendengar visibilitas dihentikan;
  - status transaksi: timer polling dihentikan;
  - dompet: langganan sesi dompet dilepas;
  - kolom rahasia: pendengar visibilitas, timer tutup otomatis, dan MutationObserver dilepas (pengamat lama tetap sebagai cadangan).
- Uji unit baru (`lifecycle.test.ts`, 4 tes): urutan pembersihan, cakupan cache yang tidak ikut dibuang saat render ulang, cakupan bersarang dipulihkan walau pembangun melempar galat, dan satu pembersih gagal tidak menghentikan yang lain.

**Hasil (build produksi, Chromium Playwright, Intel UHD):**

| Ukuran | Sebelum | Sesudah |
|---|---|---|
| Heap setelah gc, 0/5/10/20/30 siklus | 16,0 / 19,9 / 23,8 / 29,2 / 34,4 MB (naik terus) | 15,0 / 16,4 / 17,8 / 18,1 / 18,1 MB (datar setelah ±10 siklus) |
| `check-level-leak`, 20 siklus setelah pemanasan | heap 21,8 → 34,5 MB (+58%): gagal | heap 16,8 → 18,3 MB (+9%): lulus |
| Geometri / tekstur GPU | 260 → 256 / 21 → 21 | 258 → 258 / 21 → 21 |
| Elemen DOM / Worker / canvas | 526 → 526 / 2 → 2 / 1 | sama |

- Sisa kenaikan setelah perbaikan sebagian besar kode hasil kompilasi V8 (±2,8 MB, terbatas) dan artefak alat ukur (sesi CDP, pesan konsol 404 dari mock, buffer `PerformanceResourceTiming`).
- Ada juga ±1.300 objek `MediaQuery` Blink (±280 KB dalam 480 kunjungan) dari pemanggilan `matchMedia` per kunjungan. Heap tetap datar dari siklus 20 ke 30, jadi ini dianggap cache internal browser, tetapi penahannya belum ditelusuri.
- Ambang heap di skrip 15%: setelah pemanasan heap naik 2–9% lalu datar, sedangkan kebocoran yang diperbaiki memberi +58–70%.

**Uji:**
- Unit 730 (61 berkas; 1 berkas baru `lifecycle.test.ts`, 4 tes). `tsc` bersih.
- Regresi penuh di build produksi: 25 skrip `check-*` lulus, termasuk `check-level-leak` 7/7, `check-cap` 39/39, dan `check-levels` 37/37. `check-all-levels`: 16/16 level lulus axe, tanpa luapan, shader tertaut. Galat halaman 0.

**Belum diverifikasi:**
- Kebocoran saat pengguna **berinteraksi** di dalam level (memutar Modul 4, menjalankan simulasi, membuat dompet) lalu pindah level. Uji ini hanya menavigasi.
- Mode 2D (kualitas Mati) dan halaman di luar level (katalog, capstone) tidak diukur dengan skrip ini. Keduanya memakai cakupan render yang sama dan diuji di unit test, tetapi tidak di browser.
- Browser lain dan ponsel sungguhan.

## Bagian 15: Muat awal ponsel (pemecahan kode)
**Alasan:** permintaan "percepat muat ponsel". Sebelumnya semua halaman mengunduh satu berkas JS utama 1.026 KB (348 KB gzip): seluruh teks 16 level, semua widget dan kriptonya, serta halaman level, walaupun pengguna hanya membuka landing atau peta.

**Perubahan:**
- **Halaman level dan capstone dimuat malas** (`ui/levelPages.ts`). `ui/pages.ts` kini hanya berisi halaman ringan (beranda, ruang modul, glosarium, keamanan, 404).
  - Bila URL awal sudah menunjuk level atau capstone, `main.ts` mulai mengunduh chunk itu seketika (sebelum render pertama), jadi tidak menunggu `index.js` selesai.
  - Saat chunk belum siap, halaman menampilkan "Memuat halaman level…" lalu merender ulang sendiri bila pengguna masih di URL yang sama.
  - Dari peta dan ruang modul, chunk level diunduh lebih dulu saat browser senggang (`requestIdleCallback`), **kecuali** ponsel dalam mode hemat data (`Save-Data`).
- **Widget dipisah ke chunk sendiri** (`ui/widgetRegistry.ts`, 96 KB gzip), diunduh paralel dengan halaman level. Teks pelajaran tampil dulu, slot widget terisi begitu chunk tiba. Perilaku cache widget (bagian 14f, 14j) tetap.
- **Teks pelajaran tidak lagi ikut di JS awal.** Landing, peta, dan palet perintah hanya butuh judul level dan ID checklist/latihan (untuk progres dan kunci). Data itu ada di `src/content/meta.ts`, yang **dihasilkan** dari konten oleh `npm.cmd run content-meta` (`tools/gen-content-meta.mjs`, memakai Vite `ssrLoadModule`). Tes `content/meta.test.ts` gagal bila meta tidak sama dengan konten, jadi lupa menjalankan generator ketahuan di unit test.
- **Gagal unduh** (jaringan putus, deploy baru): halaman level/capstone menampilkan peringatan "Gagal memuat … Periksa koneksi lalu muat ulang halaman."; slot widget menampilkan "Alat interaktif gagal dimuat…". Navigasi berikutnya mencoba lagi.

**Ukuran (build produksi):**

| Berkas | Sebelum | Sesudah |
|---|---|---|
| JS awal (`index`) | 1.026 KB / **348 KB gzip** | 90 KB / **34 KB gzip** |
| Halaman level (`levelPages`) | (di JS awal) | 610 KB / 203 KB gzip, malas |
| Widget (`widgetRegistry`) | (di JS awal) | 285 KB / 96 KB gzip, malas |
| Scene 3D (`sceneHost`) | 193 KB gzip, malas | sama |

Anggaran spesifikasi JS awal < 250 KB gzip kini terpenuhi dengan jauh (`docs/design-spec.md` diperbarui).

**Hasil: throttling sungguhan** (`tools/measure-load.mjs`, baru). Chromium Playwright, emulasi ponsel 412×823, CPU diperlambat 4× dan jaringan dibatasi lewat CDP; median 3 putaran; build lama dan baru di-preview berdampingan. "Siap" = teks utama halaman muncul (`.lead` di landing, judul di peta, status visual di level).

| Halaman | Jaringan | FCP lama → baru | Siap lama → baru | TBT setelah FCP lama → baru | Unduhan lama → baru |
|---|---|---|---|---|---|
| Landing | slow 4G | 3,06 → 1,47 s | 2,92 → 1,49 s | 293 → 273 ms | 709 → 424 KB |
| Peta | slow 4G | 2,88 → 1,16 s | 2,76 → 1,04 s | 274 → 259 ms | 633 → 638 KB |
| M1 Pemula | slow 4G | 3,38 → 1,00 s | 3,27 → 2,94 s | 177 → 810 ms | 633 → 641 KB |
| M3 Pemula | slow 4G | 3,15 → 1,01 s | 3,04 → 2,65 s | 191 → 499 ms | 634 → 643 KB |
| Landing | 4G | 1,44 → 1,08 s | 1,50 → 0,93 s | 259 → 220 ms | 709 → 424 KB |
| Peta | 4G | 1,16 → 0,76 s | 1,04 → 0,63 s | 239 → 262 ms | 633 → 641 KB |
| M1 Pemula | 4G | 1,63 → 0,62 s | 1,54 → 1,35 s | 220 → 210 ms | 633 → 641 KB |
| M3 Pemula | 4G | 1,40 → 0,58 s | 1,31 → 1,04 s | 206 → 531 ms | 634 → 643 KB |

(Baris peta slow 4G dari putaran sebelum widget dipisah; perubahan itu tidak menyentuh peta.)

Cara membaca:
- Landing dan peta: layar pertama 1,3–2,5× lebih cepat. Landing juga mengunduh 40% lebih sedikit.
- Level yang dibuka langsung: sesuatu tampil jauh lebih cepat (FCP 3,4 → 1,0 s di slow 4G), tetapi yang tampil dulu adalah kerangka halaman dan "Memuat halaman level…". Status visual (teks utama) hanya 0,2–0,4 s lebih cepat, karena halaman level tetap harus mengunduh ±300 KB gzip sebelum bisa digambar.
- **TBT setelah FCP naik di level** (hingga 810 ms). Ini bukan kerja tambahan: total waktu blokir thread utama justru turun atau setara (mis. slow 4G M3 917 → 740 ms). Yang berubah, FCP kini terjadi lebih awal, sehingga evaluasi chunk level dan pembangunan widget jatuh *setelah* FCP dan ikut dihitung. Pengguna bisa melihat halaman tetapi interaksi pertama bisa tertunda sampai ±0,8 s.
- Unduhan halaman level sedikit naik (±8 KB) karena overhead beberapa chunk.

**Lighthouse (mobile) tidak sepakat dengan dirinya sendiri:**

| Halaman | Throttling simulasi (bawaan) lama → baru | Throttling devtools (sungguhan) lama → baru |
|---|---|---|
| Landing | skor 69 → 70–71; LCP 0,76 → 0,76–1,1 s | skor 63 → 83–85; LCP 4,4 → 2,5 s |
| Level Pemula (M1/M2/M3) | skor 65–75 → 50–61; LCP 0,76–2,6 → 5,7–6,6 s | skor 60–72 → 70–83; LCP 4,2–5,8 → 2,0–2,1 s |

- Throttling **simulasi** (lantern) tidak memperlambat apa pun saat muat; ia memperkirakan waktu dari grafik ketergantungan permintaan. Untuk level yang dibuka langsung, elemen LCP (status visual) menunggu rantai `index.js` → `levelPages.js` → `sceneHost.js`, dan lantern menghitung rantai itu dengan RTT dan bandwidth perkiraan. Hasilnya LCP 5,7–6,6 s, jauh di atas yang terukur dengan throttling sungguhan (2,0–2,1 s). Bagian mana dari model lantern yang membuat selisih sebesar itu tidak saya telusuri.
- Throttling **devtools** (benar-benar memperlambat jaringan dan CPU) dan `measure-load.mjs` sama-sama menunjukkan perbaikan. Saya menganggap angka sungguhan lebih dekat ke ponsel, tetapi skor Lighthouse bawaan yang turun untuk level dicatat apa adanya; alat audit pihak lain (mis. PageSpeed Insights) memakai throttling simulasi dan akan melaporkan skor level lebih rendah daripada sebelumnya.
- TBT Lighthouse level juga naik dengan throttling devtools (±0,3 → 0,5–1,6 s), dengan alasan yang sama seperti di atas.

**Uji:**
- Unit 731 lulus (62 berkas; baru: `content/meta.test.ts`). `tsc` bersih.
- Regresi penuh di build produksi: 25 skrip `check-*` lulus, termasuk `check-level-leak` 7/7; `check-all-levels` 16/16 (axe, tanpa luapan, shader tertaut). Galat halaman 0. Alat yang mengimpor konten langsung (`audit-levels`, `check-all-levels`, `check-level-leak`) kini mengimpor `registry.ts` dan `levels.ts`.
- Jalur gagal diuji dengan skrip sementara: permintaan `levelPages` dan `widgetRegistry` diblokir lalu dibuka lagi. Kedua peringatan tampil, navigasi berikutnya pulih, galat halaman 0.
- Pengecekan `Save-Data` ditambahkan setelah regresi; hanya diperiksa `tsc` dan build, belum diuji di browser dengan mode hemat data aktif.

**Belum diverifikasi / keterbatasan:**
- Ponsel sungguhan dan browser lain. `measure-load.mjs` tidak memperlambat GPU; angka di atas perkiraan ponsel dari mesin ini (Intel UHD).
- Pengguna yang membuka level langsung kini melihat "Memuat halaman level…" sebentar sebelum isi muncul (sebelumnya layar kosong lebih lama). Ini perubahan perilaku yang terlihat.
- TBT setelah FCP di level belum diturunkan. Calon langkah: menunda pembangunan widget yang berat di bawah lipatan, atau menggeser kerja visual M1 (mining saat konstruksi) ke saat browser senggang.

## Bagian 16: TBT level setelah tampil pertama
**Alasan:** bagian 15 membuat halaman level tampil jauh lebih awal, tetapi kerja berat setelah itu membuat interaksi pertama di ponsel bisa tertunda (TBT setelah FCP sampai 0,8 dtk di level Pemula dan, ternyata, sampai 1,7 dtk di level Mahir/Expert yang belum terukur di bagian 15).

**Cara mencari:** profil CPU (CDP `Profiler`) saat level dibuka langsung, CPU 4× lebih lambat + slow 4G, build tanpa minify. Sampel dipetakan ke long task setelah FCP. Level selain Pemula dibuka dengan mengisi progres "selesai" lebih dulu.

**Temuan (tugas panjang setelah FCP):**
- **Menambang ulang rantai contoh setiap level dibuka:** visual M1 Pemula ±245 ms; widget rantai M1 Menengah ±920 ms. Hasilnya selalu sama karena datanya tetap.
- **Perkalian titik kurva eliptik kode belajar** (double-and-add afin BigInt, invers modular di setiap langkah, ±18 ms per perkalian di CPU penuh): widget Taproot ±550 ms, RBF/CPFP ±470 ms, ECDSA ±265 ms, Schnorr ±245 ms, multisig ±160 ms.
- **PBKDF2 2048 putaran**: widget passphrase menghitung 3 seed (±260 ms); widget deskriptor 1 seed (±95 ms).
- **Tata letak seluruh halaman Materi** (±110–230 ms) dalam tugas yang sama dengan evaluasi chunk level (±80 ms).
- **Pembuatan renderer dan pembangunan ruang 3D** dalam satu tugas (±200 ms).

**Perbaikan:**
- **Nonce prasetel** (`core/chain.ts`, `PRESET_NONCES`): rantai bawaan memakai nonce hasil penambangan sungguhan (nonce pertama dari 0 yang memenuhi target). Nonce itu **diverifikasi** saat dipakai (hash tiap blok dihitung ulang). Bila tidak lolos (data atau aturan header berubah), `buildChain` kembali menambang. Tes memastikan isinya sama persis dengan `mineChain` (nonce dan jumlah percobaan). Tombol "Tambang ulang" tetap menambang langsung.
- **Jalur cepat perkalian titik** (`core/ec.ts`, `mulPoint`): perhitungan yang hanya butuh hasil (kunci publik, tanda tangan, verifikasi, tweak Taproot) memakai `@noble/curves` (sudah menjadi dependensi untuk BIP32). Jejak langkah double-and-add yang ditampilkan visual tetap kode belajar (`scalarMul`). Tes baru: `scalarMul` cocok dengan noble untuk kunci acak, dan `mulPoint` = `scalarMul` untuk G, titik lain, dan skalar tepi (0, 1, n−1, n, n+1, > n).
- **PBKDF2 asinkron** (`mnemonicToSeedAsync`, `pbkdf2Async` noble, dipecah ±10 ms): dipakai widget passphrase. Widget itu juga mengingat hasil terakhir tiap kolom, jadi mengetik di satu kolom tidak menghitung ulang dua kolom lain. Sebelum seed siap, widget menampilkan "Menghitung seed (PBKDF2, 2048 putaran)…".
- **Seed vektor uji publik** (`PUBLIC_TEST_SEED_HEX`, mnemonic "abandon … about" tanpa passphrase): dipakai widget deskriptor. Tes memastikan sama dengan PBKDF2.
- **`content-visibility: auto`** pada bagian Materi (`.lv-sec`): bagian di luar layar tidak ditata saat level pertama dibuka. Tidak dipakai saat halaman yang sama digambar ulang (centang latihan/checklist), karena elemen baru belum punya ukuran yang diingat sehingga pemulihan posisi gulir bisa meleset.
- **Jeda satu tugas** (`setTimeout 0`): antara evaluasi chunk level dan render halaman (`main.ts`), serta antara pembuatan renderer dan pembangunan ruang saat host 3D baru dibuat (`three/stage.ts`).

**Hasil: profil ke-16 level** (satu putaran per level, build tanpa minify; TBT setelah FCP, ms):

| | M1 | M2 | M3 | M4 |
|---|---|---|---|---|
| Pemula | 690 → 281 | 512 → 353 | 454 → 393 | 345 → 317 |
| Menengah | 1.388 → 224 | 473 → 286 | 390 → 305 | 451 → 263 |
| Mahir | 488 → 356 | 1.047 → 505 | 922 → 544 | 433 → 140 |
| Expert | 543 → 277 | 1.713 → 418 | 377 → 227 | 514 → 319 |

**Hasil: build produksi** (`tools/measure-load.mjs`, kini dengan opsi `UNLOCK=1`; slow 4G, CPU 4×, median 3 putaran, sebelum vs sesudah bagian 16):

| Level | TBT setelah FCP | Total blokir | Siap |
|---|---|---|---|
| M1 Pemula | 726 → 363 ms | 966 → 558 ms | 2,94 → 2,66 s |
| M3 Pemula | 564 → 340 ms | 728 → 566 ms | 2,69 → 2,59 s |
| M1 Menengah | 1.338 → 368 ms | 1.583 → 583 ms | 2,74 → 2,66 s |
| M2 Mahir | 1.067 → 459 ms | 1.253 → 708 ms | 2,85 → 2,72 s |
| M2 Expert | 1.704 → 476 ms | 1.931 → 681 ms | 2,69 → 2,60 s |
| M3 Mahir | 969 → 452 ms | 1.187 → 693 ms | 2,69 → 2,64 s |
| M4 Expert | 605 → 457 ms | 830 → 668 ms | 2,72 → 2,67 s |

FCP tidak berubah (±1 s); unduhan bertambah ≤1 KB.

**Sisa (tidak dikerjakan):**
- Tiga tugas scene 3D masing-masing ±100–150 ms: inisialisasi renderer, bangun ruang + kompilasi shader, frame pertama (render target). Ketiganya unit alami; memecahnya lebih jauh berarti mengubah urutan kompilasi yang diputuskan di bagian 14h.
- Tugas render halaman level ±130–180 ms (tata letak bagian yang terlihat dan pembuatan DOM).
- Widget RBF/CPFP (M3 Mahir) masih ±200 ms, sebagian besar pembuatan tabel prakomputasi `@noble/curves` saat perkalian pertama di halaman. Mengecilkan jendela tabel (4 bukan 6) menghemat ±15 ms di CPU penuh tetapi memperlambat setiap perkalian berikutnya; tidak diubah.

**Uji:**
- Unit 737 lulus (62 berkas; tes baru: nonce prasetel 2, `mulPoint`/`scalarMul` 2, seed asinkron dan konstanta 2). `tsc` bersih.
- Regresi penuh di build produksi: 25 skrip `check-*` lulus, `check-all-levels` 16/16 (axe, tanpa luapan, shader tertaut), galat halaman 0.
- **Temuan saat regresi:** tiga skrip Modul 4 (`check-m4pv`, `check-m4mv`, `check-m4av`) membandingkan zona Data dengan widget Materi lewat `innerText`. Selama bagian Materi dilewati oleh `content-visibility: auto`, `innerText` kosong (`textContent` tetap terisi). Kode aplikasi tidak membaca `innerText`; skrip kini menggulir ke widget dan menunggu teksnya tertata, seperti yang terjadi saat pengguna menggulir.

**Belum diverifikasi:**
- Ponsel sungguhan dan browser lain; angka di atas perkiraan dari mesin ini.
- `content-visibility: auto`: lompat ke jangkar bagian (mis. dari daftar isi) di ponsel sungguhan; di Chromium ukuran perkiraan 900 px diganti ukuran nyata setelah bagian pernah tampil.
- INP (respons saat mengetik di widget) tidak diukur; widget passphrase kini tidak memblokir saat mengetik, widget lain tidak diubah.

## Bagian 17: Uji kebocoran dengan interaksi
**Alasan:** uji kebocoran bagian 14j hanya menavigasi antarlevel. Belum diuji apa yang terjadi bila pengguna **memakai** kontrol di dalam level (memutar simulasi, mengubah input, menekan tombol, menjawab kuis) lalu pindah level, atau membiarkan simulasi berjalan.

**Alat baru: `tools/check-interact-leak.mjs`.**
- Build produksi (CSP aktif), kualitas Sedang. Semua `/api/*` di-mock: harga Modul 4 dengan data SINTETIS, endpoint lain 404. Tidak ada permintaan jaringan sungguhan. Tombol bertuliskan "Siarkan" tidak pernah ditekan, dan uji gagal bila ada permintaan ke `/api/broadcast` (hasil: tidak ada).
- Setiap kunjungan level (16 level per siklus, ±50 dtk per siklus) melakukan hal berikut:
  - menggulir ke setiap bagian Materi, sehingga widget tertunda dibangun;
  - memindah setiap `<select>` ke opsi berikutnya lalu mengembalikannya;
  - menggeser range;
  - mengetik di kolom teks/angka (jalur galat), lalu memulihkannya;
  - mencentang lalu membatalkan checkbox widget;
  - menekan setiap tombol widget dan kontrol visual: 7–30 tombol per level, 230 per siklus;
  - menjawab dan mengirim kuis;
  - membatalkan lalu mencentang lagi satu latihan (halaman digambar ulang dua kali);
  - menyeret dan mengeklik kanvas 3D.
- Setelah pemanasan, siklus berikutnya dibandingkan pada heap JS setelah gc, geometri/tekstur GPU, elemen DOM, pendengar di `window`/`document` (CDP `DOMDebugger`), interval dan timer hidup (dihitung lewat pembungkus `setInterval`/`setTimeout`), Worker, canvas, dan galat.
- Fase terakhir: simulasi otomatis M1 Mahir dan M1 Expert dibiarkan berjalan 20 dtk; jumlah objek `MediaQuerySet` Blink (dari snapshot heap) tidak boleh naik.
- Opsi: `CYCLES`, `WARM`, `TRACE=1` (cetak tiap siklus), `SNAP=awalan` (simpan snapshot heap awal/akhir), `CENSUS=1` (sensus aksi per level).

**Temuan 1: kode aplikasi tidak menahan halaman, pendengar, timer, atau Worker setelah interaksi.**
- 8 siklus × 16 level dengan interaksi (sebelum perbaikan apa pun): pendengar `window`/`document` 22/1 → 22/1, interval hidup 0 → 0, Worker 2 → 2, DOM 533 → 533, galat 0.
- Node DOM terlepas di snapshot heap: 14 → 14 (pemanasan → akhir). Pola bocor bagian 14j (salinan halaman lama) tidak muncul lagi.
- Heap JS naik 18,8 → 21,2 MB lalu melandai. Diff snapshot (+2,5 MB dalam 6 siklus):
  - ±1,8 MB kode hasil kompilasi V8. Interaksi menjalankan jauh lebih banyak fungsi daripada navigasi saja.
  - ±0,35 MB objek `MediaQuerySet` Blink (temuan 2).
  - Sisanya artefak alat ukur: pesan konsol 404 dari mock, data jaringan DevTools karena sesi CDP, dan buffer Resource Timing.

**Temuan 2: Chromium menahan satu objek untuk setiap `<thead>`/`<tfoot>` yang dimasukkan ke dokumen.**
- Objek ±1.300 `MediaQuery` yang dicatat di bagian 14j tanpa ditelusuri ternyata naik terus. Dengan interaksi jumlahnya ±21 per kunjungan level; dalam 6 siklus bertambah 2.140.
- Rantai penahan: `HTMLDocument` → `StyleEngine` → tabel hash → `MediaQuerySet` → `MediaQuery` → `MediaQueryFeatureExpNode`, ±160 B per objek. Kode aplikasi tidak memegangnya.
- Uji pemisahan (snapshot sebelum/sesudah):
  - `matchMedia` tanpa pendengar ×1.500: tidak bertambah. Dengan pendengar `change`: +1 per daftar, tetapi aplikasi hanya memasang satu, sekali di `stage.ts`.
  - Mode 2D: angkanya sama, jadi penyebabnya bukan scene 3D.
  - Menyalin isi panel Data menambah objek; menyalin per jenis elemen menunjukkan hanya `<thead>` yang menambah.
- Di halaman HTML kosong tanpa CSS aplikasi:

| Aksi (masing-masing 20×) | `MediaQuerySet` bertambah |
|---|---|
| `<table><thead>` dimasukkan lalu dibuang | +20 |
| `<table><tfoot>` | +20 |
| `<table><tbody>` | 0 |
| `<thead>` yang sama dipindah ke tabel baru | +20 |
| `<thead>` tetap, isi tabel diganti (`replaceChildren`) | +20 |
| Tabel tanpa `<thead>` (baris `th scope="col"` di `tbody`) | 0 |
| `<thead>` dibuat tetapi tidak dimasukkan ke dokumen | 0 |

- Tidak dibatasi: 5.000 `<thead>` meninggalkan 5.000 objek. Objek ini berada di heap native Blink, sehingga hampir tidak terlihat di `Runtime.getHeapUsage` (+1 KB untuk 4.000 `<thead>`). Ukuran heap JS di skrip uji tidak menangkapnya; jumlah objeknya hanya terlihat di snapshot.
- Sama di Chromium 159.0.8154.6 (Playwright), Chrome 158.0.8127.90, dan Edge 158.0.4370.45 yang terpasang di mesin ini. Firefox dan Safari belum diuji.
- **Dampak:** tabel yang digambar ulang karena klik menambah ±160 B per `<thead>`, yaitu ±3,4 KB per kunjungan level dengan banyak klik. Ini kecil. Yang tidak kecil adalah tabel yang digambar ulang **setiap langkah simulasi otomatis**: M1 Mahir menambah ±186 objek per menit dan M1 Expert ±87 per menit, selama simulasi dibiarkan berjalan.

**Temuan 3: simulasi yang dibiarkan berjalan menumpuk keadaan tanpa batas.**
- Simulasi jaringan M1 Mahir (`three/data/netSim.ts`) menyimpan seluruh pohon blok dan daftar transaksi tiap node. Diukur di Node (CPU penuh):

| Langkah | Blok | Tx per node | Ukuran (JSON) | Satu langkah + tampilan |
|---|---|---|---|---|
| 500 | 82 | 561 | 0,05 MB | 0,28 ms |
| 2.000 | 310 | 2.149 | 0,21 MB | 1,10 ms |
| 5.000 | 757 | 5.319 | 0,51 MB | 3,53 ms |
| 20.000 | 2.859 | 20.989 | 2,09 MB | 13,35 ms |

  Satu langkah tiap 650 ms, jadi 20.000 langkah ≈ 3,6 jam. Waktu per langkah ikut naik karena pemindaian `includes` pada daftar yang terus memanjang.
- Simulasi selfish mining M1 Expert (`three/data/attackSim.ts`) menambah satu baris log per langkah tanpa batas: 5.000 baris setelah 5.000 langkah ("+1.000 blok cepat" menambah 1.000 sekaligus). Log double spend juga tidak dipangkas, tetapi tumbuh lebih lambat (119 baris setelah 5.000 langkah). Tampilan hanya memakai 6 baris terakhir.

**Perbaikan:**
- `ui/dom.ts`: `headRow(...kolom)` membuat baris judul kolom di `<tbody class="head-row">` pertama, bukan di `<thead>`. Judul tetap judul kolom lewat `th scope="col"`. Dipakai hanya di empat tabel yang digambar ulang setiap langkah simulasi: tabel node dan pohon blok (M1 Mahir), serta tabel peluang dan blok di jendela (M1 Expert). Tidak ada CSS yang menargetkan `thead`, jadi tampilan tidak berubah. Skrip `check-m1max` dan `check-m1xv` kini menghitung baris data dengan `tbody:not(.head-row) tr`.
- `attackSim.ts`: log dipangkas berkala ke 50 baris terakhir (`LOG_KEEP`; panjang selalu 50–100). Determinisme tetap: dua simulasi dengan benih sama menghasilkan log sama.
- `m1maVisual.ts`: putaran otomatis "Jalankan" dijeda sendiri di langkah 2.000 (`RUN_MAX_TICKS`, ±22 menit berjalan). Setelah itu tombol Jalankan nonaktif dan status menulis "Putaran otomatis dijeda di langkah 2.000 agar memori dan CPU tetap ringan; tekan "Ulang" untuk mulai lagi". "Satu langkah" tetap bisa dipakai. Diuji dengan jam tiruan Playwright: 2.005 langkah dipercepat dalam 2,5 dtk, pesan muncul, tombol nonaktif, "Ulang" mengaktifkannya kembali, tanpa galat.
- Pemangkasan keadaan `netSim` di tengah jalan (membuang blok lama) tidak dikerjakan. Pohon blok dipakai untuk reorg dan tampilan, sehingga memangkasnya mengubah perilaku simulasi; batas langkah lebih aman.

**Hasil (build produksi, Chromium Playwright, Intel UHD):**

| Ukuran | Sebelum | Sesudah |
|---|---|---|
| `MediaQuerySet` selama simulasi M1 Mahir berjalan 60 dtk | 18 → 204 | 14 → 14 |
| `MediaQuerySet` selama simulasi M1 Expert berjalan 60 dtk | 17 → 104 | 15 → 15 |
| `check-interact-leak` (pemanasan 6, 10 siklus): heap setelah gc | (sebelum perbaikan, pemanasan 2, 8 siklus: 18,8 → 21,2 MB) | 20,2 → 21,7 MB; 5 siklus terakhir 21,3–21,7 |
| Diff snapshot pemanasan → akhir | +2,5 MB (6 siklus) | +2,2 MB (10 siklus): kode V8 1,55 MB, `MediaQuerySet` dari tabel yang digambar ulang karena klik ±0,54 MB (±21 per kunjungan), sisanya artefak alat ukur |
| Pendengar / interval / Worker / DOM terlepas | 22/1 · 0 · 2 · 14 | sama |

**Temuan tentang alat ukur:**
- `getHeapUsage` (dipakai `check-level-leak` dan skrip ini) hanya mengukur heap JS. Objek native Blink seperti `MediaQuerySet` hanya terlihat lewat snapshot heap, sehingga skrip ini menghitungnya di fase simulasi.
- Hitungan geometri GPU mula-mula naik-turun berkala (313–412, periode 4 siklus). Penyebabnya: director menyimpan semua ruang yang pernah dibangun, isi tiap ruang mengikuti tampilan terakhirnya, dan skrip awalnya memindah `<select>` ke opsi berikutnya tanpa mengembalikannya. Skrip kini mengembalikan select, membaca geometri di peta modul (bukan di ruang level yang keadaannya ikut diklik), dan memakai toleransi 10%. Kebocoran satu geometri per kunjungan tetap terdeteksi (±128 dalam 8 siklus).

**Sisa (tidak dikerjakan):**
- 42 tempat lain masih memakai `<thead>` untuk tabel yang digambar ulang karena klik atau perubahan input (±160 B per gambar ulang, ±3,4 KB per kunjungan level dengan banyak klik). Mengganti semuanya mengurangi semantik `thead` (mis. judul yang diulang saat dicetak) demi selisih yang kecil. Bila pengguna sangat lama di satu tab, angka ini tetap tumbuh sampai halaman dimuat ulang.
- Kenaikan kode hasil kompilasi V8 (±1,5–1,8 MB) dibatasi oleh mesin JS sendiri; tidak ada yang bisa dilakukan aplikasi.

**Uji:**
- Unit 739 lulus (62 berkas; tes baru: log `attackSim` terbatas untuk selfish mining dan double spend). `tsc` bersih.
- `check-interact-leak`: 12/12 lulus (pemanasan 3, 8 siklus; juga pemanasan 6, 10 siklus). Jeda otomatis simulasi jaringan diuji terpisah dengan jam tiruan Playwright (lihat Perbaikan).
- Regresi penuh di build produksi: 26 skrip `check-*` lulus, termasuk `check-interact-leak` yang baru serta `check-m1max` dan `check-m1xv` dengan selektor baris data yang baru. `check-all-levels`: 16/16 level lulus axe, tanpa luapan, shader tertaut. Galat halaman 0.
- **Temuan saat regresi:** `check-m4m` sekali gagal 37/38. Skrip menghitung catatan SIMULASI EDUKATIF di widget segera setelah bagian pertama muncul, padahal sejak bagian 15 widget dibangun bertahap setelah frame pertama; saat mesin sibuk hitungannya baru 3 dari 4. Dijalankan sendirian lulus 3/3. `check-m4m`, `check-m4ma`, dan `check-m4x` (pola yang sama) kini menunggu semua widget ada sebelum menghitung; lulus 38/38, 33/33, 38/38. Kode aplikasi tidak berubah karena temuan ini.

**Belum diverifikasi:**
- Firefox dan Safari (perilaku `<thead>` di atas khas Chromium; belum dicek di mesin lain).
- Ponsel sungguhan dan sesi sungguhan yang berjam-jam; skrip ini mensimulasikan ±10 menit interaksi.
- Widget yang memanggil backend sungguhan (harga terkini, status transaksi, node regtest): di uji ini semua `/api` di-mock, jadi jalur sukses dengan data nyata tidak dilewati.

## Bagian 18: Pecah tugas scene 3D
**Alasan:** sisa bagian 16: saat level dibuka di ponsel, pembuatan scene 3D masih memblokir thread utama dalam beberapa tugas besar. Yang terbesar adalah frame pertama (90–135 ms).

**Cara mencari:** profil CPU (CDP `Profiler`) pada build tanpa minify, CPU 4×, viewport ponsel 412×915 DPR 1,75. Level dibuka langsung, dan sampel dipetakan ke long task. Untuk memeriksa gerbang kompilasi, skrip sementara menghitung `renderer.info.programs` setelah gerbang selesai dan setelah frame pertama.

**Temuan:**
- **Gerbang kompilasi mengompilasi scene kosong** (regresi dari bagian 16). Bagian 16 menyisipkan jeda satu tugas antara pembuatan renderer dan pembangunan ruang. Frame pertama bisa jatuh di jeda itu, sehingga gerbang (bagian 14h) berjalan sebelum ruang ada. Akibatnya program ruang dibuat dan ditautkan sinkron di gambar pertama. Di M2 Mahir dan M4 Expert hanya ada 1 program setelah gerbang, padahal setelah frame pertama ada 5–7.
- **Frame pertama** (contoh M4 Expert, 110 ms):
  - `setProgram` 66 ms, termasuk pengambilan lokasi uniform yang malas (`getUniforms`/`WebGLUniforms`), 36–39 ms;
  - program baru ±20 ms;
  - alokasi render target 8 ms.
- **Pembuatan host** 62–90 ms dalam satu tugas:
  - `WebGLRenderer` 21–46 ms;
  - `EffectComposer` + efek 7–12 ms;
  - `resize` 8–20 ms;
  - evaluasi modul three ±15–18 ms.
- **`ctx.compile()` di dalam pembangunan ruang:** three menyusun sumber shader di thread utama (M1 Pemula ±40 ms), padahal gerbang mengompilasi ulang scene yang sama.

**Perbaikan** (`three/engine/director.ts`, `three/stage.ts`):
- **Gerbang menunggu ruang aktif:** `warmUp()` baru dimulai bila sudah ada ruang aktif. Jumlah program setelah gerbang kini sama dengan setelah frame pertama (M1 Pemula 5, M2 Mahir 7, M4 Expert 7).
- **Gerbang dipecah ke beberapa tugas** (masing-masing di `setTimeout` sendiri):
  1. buat rantai pasca-proses (`ensureComposer`, kini dibuat saat gerbang dimulai, bukan di konstruktor Director);
  2. kirim shader scene;
  3. kirim shader pasca-proses;
  4. ambil lokasi uniform/atribut tiap program, ±8 ms per tugas (`UNIFORM_SLICE_MS`);
  5. **gambar awal** ke render target 1×1, ±12 ms per tugas (`PREDRAW_SLICE_MS`). Anak ruang aktif digambar bergiliran (anak lain disembunyikan sementara, lalu dikembalikan sebelum tugas selesai), dan kamera diletakkan di pose ruang lebih dulu agar objek yang lolos frustum culling sama dengan frame pertama. Dengan begitu unggah geometri dan inisialisasi uniform material terjadi di sini, bukan di frame pertama.
- **`ctx.compile()` ditunda:** kompilasi dijalankan di tugas tersendiri (`queueCompile`, dirangkap bila dipanggil berkali-kali). Sebelum gerbang berjalan, panggilan ini dilewati karena gerbang mengompilasi seluruh scene. Selama tugas itu belum berjalan, frame tidak menggambar, supaya program tidak ditautkan sinkron.
- **Evaluasi modul three dan pembuatan renderer** dipisah satu tugas (`stage.ts`).

**Hasil: profil** (build tanpa minify, CPU 4×; long task ≥40 ms yang berasal dari scene):

| Tugas | Sebelum | Sesudah |
|---|---|---|
| Pembuatan host (renderer) | 62–90 ms | 48–57 ms. Sekali 95 ms dan sekali 151 ms, saat `getContext` sendiri 53–77 ms. |
| Gerbang kompilasi | <40 ms, karena scene masih kosong (lihat temuan) | tidak ada tugas ≥40 ms |
| Frame pertama | 90–135 ms | M1 Expert, M2 Mahir, M3 Mahir, M4 Expert: tidak ada tugas ≥40 ms. M1 Pemula: 45–53 ms, sebagian besar penempatan label DOM (`placeLabels` 9–25 ms). |
| Bangun ruang M1 Pemula | ±60 ms (termasuk `compileAsync` ±40 ms) | tidak ada tugas ≥40 ms |
| Bangun ruang M2 Mahir | 38–61 ms | 51–64 ms (tidak diubah) |

**Hasil: build produksi lama vs baru** (`tools/measure-load.mjs`, `UNLOCK=1`, **4G**, CPU 4×, median 5 putaran; jaringan berbeda dari tabel bagian 16, jadi angkanya tidak bisa dibandingkan langsung dengan tabel itu):

| Level | TBT setelah FCP | Total blokir | Siap |
|---|---|---|---|
| M1 Pemula | 271 → 127 ms | 473 → 365 ms | 960 → 878 ms |
| M2 Mahir | 374 → 242 ms | 558 → 489 ms | 914 → 963 ms |
| M3 Mahir | 383 → 217 ms | 590 → 453 ms | 914 → 892 ms |
| M4 Expert | 251 → 190 ms | 492 → 380 ms | 934 → 898 ms |

FCP tidak berubah. LCP tidak dilaporkan karena elemen LCP berganti-ganti antar putaran (512–1.044 ms di kedua build). Unduhan bertambah ±1 KB.

**Harga yang dibayar:** gerbang lebih panjang, jadi scene muncul sedikit lebih lambat. Ini sesuai keputusan bagian 14h: scene boleh tampil sedikit lebih lambat asal halaman responsif. Diukur sebagai frame sesudah gerbang selesai (CPU 4×, median 3 putaran):

| Level | Lama | Baru |
|---|---|---|
| M1 Pemula | 1.001 ms | 1.141 ms |
| M2 Mahir | 1.387 ms | 1.600 ms |
| M3 Mahir | 1.176 ms | 1.326 ms |
| M4 Expert | 993 ms | 1.029 ms |

Di build lama, frame itu masih mengerjakan 90–135 ms (penautan program dan unggah) sebelum gambar tampil. Selisih waktu tampil yang sebenarnya karena itu lebih kecil dari angka tabel, tetapi tidak diukur langsung.

**Visual:** tangkapan layar 412×823 lama vs baru setelah 2,5 dtk diperiksa mata untuk M2 Mahir dan M4 Expert, dan tampak identik. M1 Pemula dan M3 Mahir juga difoto tetapi tidak dibandingkan piksel per piksel. `check-all-levels` (shader tertaut di ke-16 level) ikut regresi di bawah.

**Sisa (tidak dikerjakan):**
- `getContext` dan `initGLContext` (±30–75 ms) adalah satu panggilan browser, jadi tidak bisa dipecah.
- Bangun ruang M2 Mahir (51–64 ms) sebagian besar berasal dari kode geometri three yang baru pertama kali dijalankan (JIT). Memecahnya berarti mengubah API semua ruang menjadi bertahap.
- Widget dengan prakomputasi tabel `@noble/curves` (ECDSA 72–93 ms, RBF/CPFP 137–148 ms) dan tugas render halaman level (120–190 ms) tidak termasuk scene 3D.

**Uji:**
- Unit 739 lulus (62 berkas), `tsc` bersih. Director memakai WebGL sungguhan, jadi diuji lewat skrip browser, bukan tes unit.
- Regresi penuh di build produksi: 26 skrip `check-*` lulus, termasuk `check-interact-leak` (kebocoran setelah interaksi, kini dengan composer yang dibuat malas). `check-all-levels`: 16/16 level lulus axe, tanpa luapan, shader tertaut. Galat halaman 0.

**Belum diverifikasi:**
- Ponsel dan GPU sungguhan. GPU tidak diperlambat dalam pengukuran ini.
- Penerbangan antarruang setelah gerbang (ruang baru lewat `queueCompile`) hanya diuji lewat skrip regresi, tanpa profil terpisah.

## Bagian 19: Widget kripto lebih ringan
**Alasan:** setelah bagian 18, tugas terpanjang yang tersisa saat level dibuka berasal dari widget Materi yang menghitung kriptografi secp256k1 sungguhan (kunci publik, tanda tangan, verifikasi).

**Cara mencari:** profil CPU ke-16 level (build tanpa minify, CPU 4×, viewport ponsel). Hanya long task ≥50 ms yang berasal dari widget yang ditampilkan.

**Temuan (sebelum):**

| Level | Widget | Tugas |
|---|---|---|
| M2 Mahir | ECDSA | 78–93 ms |
| M2 Expert | multisig PSBT | 97–106 ms |
| M2 Expert | deskriptor | 71–74 ms |
| M3 Mahir | lab RBF/CPFP | 148–152 ms |
| M3 Expert | lab sighash | 57–76 ms |

Level lain tidak punya tugas widget ≥50 ms.

Penyebabnya:
- **Perkalian G pertama di halaman** membangun tabel prakomputasi `@noble/curves` (jendela 6, untuk skalar bertopeng 384 bit), terukur 31–47 ms. Kode aritmetika noble yang belum dioptimalkan mesin JS juga berjalan di sini. Biaya ini dibayar sekali per sesi, di dalam tugas widget kripto pertama.
- **Verifikasi tanda tangan** (ECDSA `verifySignature`, Schnorr `schnorrVerifyTrace`) memakai dua perkalian waktu-konstan bertopeng, padahal semua nilainya publik. Verifikasi noble sendiri memakai Strauss–Shamir `mulAddUnsafe`.
- **Lab RBF/CPFP menghitung kunci publik yang sama berulang kali:**
  - `w.keys.map(pubKey)` dipanggil 4× untuk verifikasi;
  - setiap susunan ulang transaksi (perkiraan fee, 2–5 kali per bagian) menghitung ulang kunci publik setiap input.

**Perbaikan:**
- `core/ec.ts`: `mulAddPublic(a, b, Q)` = a·G + b·Q lewat `mulAddUnsafe` noble, khusus nilai publik. Dipakai di `verifySignature` dan `schnorrVerifyTrace` (R = s·G + (n−e)·P). Semua jalur yang memakai kunci rahasia tetap waktu-konstan.
  - Tes baru: hasilnya sama persis dengan `mulG(a) + mulPoint(b, Q)` untuk skalar 0, 1, n−1, n, > n, skalar acak, Q = G dan titik lain, serta hasil tak hingga (G − G).
  - Tes BIP340/ECDSA yang sudah ada tetap lulus.
- `core/txbuild.ts`: `BuildParams.pubs` (opsional) berisi kunci publik yang sudah dihitung, sejajar dengan `keys`.
- `ui/txLabWidgets.ts`:
  - dompet tiruan menghitung kunci publiknya sekali, lalu dipakai untuk susun ulang dan verifikasi;
  - bagian CPFP disusun di tugas berikutnya (`setTimeout`), dengan teks "Menyusun transaksi induk dan anak…" sementara.
- `ui/widgetRegistry.ts` + `ui/levelPages.ts`: sebelum widget pertama yang memakai secp256k1 (`SECP_WIDGETS`), tabel prakomputasi dibangun di tugas antrean sendiri (`warmSecpFor`). Sesudahnya widget itu dibangun di tugas berikutnya.
- **Perbaikan bagian 18 (ditemukan di sini):**
  - Batas `WARM_MAX_MS` (1,5 dtk) memotong langkah-langkah pendek gerbang kompilasi bila widget kripto sedang bergantian memakai thread. Akibatnya frame pertama mengerjakan sisanya sekaligus: frame ±50–55 ms tepat ±1,5 dtk setelah gerbang dimulai, muncul di 3 dari 6 muat M2 Mahir.
  - Kini batas itu hanya berlaku selama menunggu kompilasi shader. Langkah sesudahnya selalu maju, dan galat di langkah mana pun membuat gerbang langsung selesai (`guard`), sehingga scene tetap tampil.
  - Setelah perbaikan: 0 dari 4 muat menunjukkan frame itu (build lama: 1 dari 4).

**Hasil: profil** (build tanpa minify, CPU 4×):
- Tugas widget di M2 Mahir, M2 Expert, M3 Mahir, dan M3 Expert tidak lagi ≥40 ms.
- Tugas pemanasan tabel sendiri 44–73 ms.
- TBT setelah FCP M3 Mahir: 173–185 → 71–106 ms.

**Hasil: build produksi lama (bagian 18) vs baru** (`tools/measure-load.mjs`, `UNLOCK=1`, 4G, CPU 4×; TBT setelah FCP, median):

| Level | Putaran 1 (5×) | Putaran 2 (7×, build final) |
|---|---|---|
| M2 Mahir | 231 → 278 ms | 253 → 192 ms |
| M2 Expert | 203 → 144 ms | 182 → 167 ms |
| M3 Mahir | 250 → 151 ms | 302 → 169 ms |
| M3 Expert | 60 → 60 ms | 69 → 64 ms |

- Putaran 1 belum memuat perbaikan batas gerbang.
- **M3 Mahir** membaik jelas di kedua putaran.
- **M2 Mahir:** hasilnya belum bisa dipastikan. Di build produksi, tugas pemanasan sendiri 54–80 ms, karena kode noble yang belum dioptimalkan JIT ikut dibayar di tugas pertama mana pun. Untuk level dengan satu widget kripto ringan, memisahkannya hampir tidak mengurangi total kerja.
- FCP, "siap", dan unduhan tidak berubah.

**Tidak dikerjakan:**
- **Jendela tabel 5 (bukan 6):** diukur di Node (CPU penuh). Membangun tabel turun dari 20–25 ke 12–16 ms, tetapi setiap perkalian berikutnya naik dari 0,50–0,54 ke 0,60–0,63 ms. Pengaturannya juga global untuk semua kode secp256k1 (BIP32, alamat). Sejalan dengan bagian 16, tidak diubah.
- **Web Worker untuk kriptografi widget:** akan memindahkan seluruh kerja dari thread utama, tetapi semua widget kripto harus menjadi asinkron. Dikerjakan di bagian 20 atas permintaan pemilik proyek.
- **Widget deskriptor** (HMAC-SHA512 turunan BIP32, ±35 ms di CPU 4×) tidak diubah.

**Uji:**
- Unit 740 lulus (62 berkas; tes baru `mulAddPublic`). `tsc` bersih.
- Regresi penuh di build produksi: 26 skrip `check-*` lulus (termasuk `check-interact-leak`). `check-all-levels`: 16/16 level lulus axe, tanpa luapan, shader tertaut. Galat halaman 0.

**Belum diverifikasi:**
- Ponsel sungguhan. Biaya JIT dan tabel noble di mesin JS ponsel bisa berbeda.
- Interaksi (INP) di lab RBF/CPFP: setiap ketikan masih menyusun ulang dan menandatangani transaksi secara sinkron. Kerjanya kini lebih sedikit (kunci publik tidak dihitung ulang, verifikasi lebih murah), tetapi tidak diukur.

## Bagian 20: Kriptografi widget di Web Worker
**Alasan:** bagian 19 meringankan kerja secp256k1 widget Materi, tetapi kerjanya tetap di thread utama: saat level dibuka dan setiap kali pengguna mengetik (ECDSA, nonce, Schnorr, RBF/CPFP), halaman tertahan selama tanda tangan dan verifikasi dihitung.

**Rancangan:**
- `core/cryptoCalc.ts`: fungsi murni per widget. Tanpa DOM, jaringan, atau penyimpanan. Hanya mengembalikan data yang bisa disalin antar-thread (bigint, `Uint8Array`, teks, angka). `CALC` adalah daftar fungsi yang boleh dipanggil dari halaman.
- `core/cryptoWorker.ts`: satu Worker modul bersama untuk semua widget, sehingga tabel prakomputasi noble hanya dibangun sekali (di Worker). Menggantikan Worker lab sighash lama (`core/sighashAsync.ts` dan `core/sighashWorker.ts` dihapus).
- `core/cryptoAsync.ts`:
  - `calc("nama", …args)` mengembalikan Promise berisi hasil fungsi yang sama. Permintaan diproses berurutan oleh satu Worker.
  - Bila Worker tidak tersedia atau gagal dimuat (mis. vitest), fungsi yang sama dijalankan di thread utama pada tugas berikutnya.
  - `latest()` membuang hasil permintaan yang sudah tergantikan (pengguna terus mengetik). `cancel()` membuang permintaan yang sedang berjalan bila masukan baru tidak valid, agar pesan galatnya tidak tertimpa hasil lama.
- Kunci demo tetap hanya di memori tab: halaman dan Worker berasal dari asal yang sama, dan tidak ada yang dikirim keluar, disimpan, atau dicatat. Aturan penjaga (`guard.test.ts`) berlaku untuk ketiga berkas karena ada di `core/`. Lapisan visual 3D dan modul jaringan kini juga dilarang mengimpor modul `crypto*`.

**Yang dipindah:**

| Level | Widget | Dihitung di Worker |
|---|---|---|
| M2 Mahir | kurva | k·G secp256k1 (double-and-add + pembanding noble), saat tombol diklik |
| M2 Mahir | ECDSA, nonce | tanda tangan, verifikasi, pemulihan kunci (kunci yang dipulihkan tidak dikirim balik; hanya "sama/tidak") |
| M2 Mahir | passphrase | seed PBKDF2 + turunan alamat m/84'/1'/0'/0/0 |
| M2 Mahir | encoding | tidak perlu Worker: contoh P2WPKH/P2TR memakai kunci publik kunci privat 1, yaitu G sendiri (tanpa perkalian titik) |
| M2 Expert | Schnorr, Taproot | tanda tangan, verifikasi, tweak, control block |
| M2 Expert | deskriptor | contoh (xpub akun dari seed uji publik + 3 kunci acak) dan analisis tiap masukan |
| M2 Expert | multisig PSBT | kunci publik awal dan skrip tujuan tiruan |
| M3 Mahir | lab RBF/CPFP | dompet tiruan, penyusunan dan penandatanganan transaksi, verifikasi |
| M3 Expert | lab sighash | kunci acak, alamat tujuan acak, 48 verifikasi |

**Yang tetap di thread utama:**
- Peran penandatanganan langkah demi langkah di widget multisig PSBT (M2 Expert) dan studio multisig (M3 Expert). Hasilnya harus langsung tampil dan disinkronkan dengan visual 3D (`check-m2x`, `check-m3x`). Kedua widget tidak lagi mengalikan titik saat dibuat. Tabel prakomputasi G untuk tanda tangan per klik dibangun saat halaman menganggur (`requestIdleCallback`, `warmBaseWhenIdle` di `core/ec.ts`). Sebelum kunci awal multisig siap, perintah dari visual 3D diantrekan.
- Pembangun transaksi M3 Menengah (`txbuilder`) masih menghitung kunci publik saat dibuat. Tabelnya tetap dibangun di tugas antrean sendiri seperti bagian 19 (`SECP_WIDGETS` kini hanya berisi widget ini).
- Widget M2 Pemula/Menengah (mnemonic, dompet, HD, watch-only) tidak diubah: profil bagian 19 tidak menemukan tugas ≥50 ms dari widget itu.
- Kurva mainan mod 17 (kecil, sinkron).

**Uji:**
- **Unit:** `core/cryptoCalc.test.ts` (15 tes) menggantikan `sighashAsync.test.ts` (2 tes). Isinya:
  - setiap fungsi Worker: vektor BIP84 testnet untuk mnemonic uji publik, low-S, skenario ubah-ubah ECDSA/Schnorr ditolak, kunci yang dipulihkan tidak bocor, rahasia Taproot terkoreksi cocok dengan Q, deskriptor kunci privat ditolak, RBF/CPFP diterima/ditolak sesuai aturan;
  - G terkompresi = kunci publik dari kunci privat 1 (contoh encoding);
  - `calc` meneruskan galat sebagai Promise yang ditolak;
  - `latest()` dan `cancel()`.
  - Hasil: 753 lulus (62 berkas). `tsc` bersih.
- **Perilaku di build produksi** (Chromium Playwright, skrip sementara): 33/33 lulus di M2 Mahir, M2 Expert, M3 Mahir, dan M3 Expert. Termasuk:
  - Worker `cryptoWorker` benar-benar dipakai di keempat level, dan Worker sighash lama tidak dimuat lagi;
  - masukan tidak valid menampilkan galat (k = 0 di ECDSA dan kurva, jumlah melebihi koin di RBF, kunci privat di deskriptor);
  - alur PSBT multisig lengkap setelah kunci awal datang dari Worker;
  - 0 galat halaman.
- **Regresi penuh di build produksi:** 26 skrip `check-*` lulus (termasuk `check-m2x`, `check-m3x`, `check-m3ma`, dan `check-interact-leak`). `check-all-levels`: 16/16 level lulus axe, tanpa luapan, shader tertaut. Galat halaman 0.

**Hasil: muat level** (build produksi bagian 19 vs baru, `tools/measure-load.mjs`, `UNLOCK=1`, 4G, CPU 4×, 7×; TBT setelah FCP, median):

| Level | Lama | Baru |
|---|---|---|
| M2 Mahir | 224 ms | 211 ms |
| M2 Expert | 156 ms | 170 ms |
| M3 Mahir | 194 ms | 175 ms |
| M3 Expert | 106 ms | 134 ms |

- Selisihnya masih dalam rentang derau. TBT per muat sangat bervariasi: 7–384 ms (mis. M2 Mahir baru 167–384 ms, lama 168–325 ms). Muat awal tidak membaik secara terukur: setelah bagian 18–19, sisa tugas panjang saat level dibuka sebagian besar berasal dari scene 3D dan pembuatan widget, bukan dari kriptografi.
- **M3 Expert** (106 → 134 ms) dan **M2 Expert** (156 → 170 ms) median-nya sedikit naik, tetapi rentangnya tumpang tindih (M3 Expert lama 41–161 ms, baru 114–165 ms). Penyebabnya belum dicari. Di kedua level tabel G tetap dibangun sekali di thread utama, untuk tanda tangan multisig per klik: dulu di antrean widget, kini saat halaman menganggur. Menghapus pemanasan itu akan memindahkan ±50–80 ms ke klik tanda tangan pertama.
- FCP dan "siap" tidak berubah.
- Unduhan:
  - Berkas Worker baru 111 KB (43 KB gzip). Isinya salinan noble dan kode inti yang dibutuhkan Worker. Worker lama hanya 51 KB (19 KB gzip) dan hanya dimuat di M3 Expert.
  - Berkas Worker diunduh saat widget kripto pertama dihitung, lalu disimpan cache browser.
  - Kolom "unduhan" skrip ukur hanya naik ±1 KB. Belum dipastikan apakah skrip itu menghitung permintaan skrip Worker.

**Hasil: saat mengetik** (skrip sementara; 8 ketikan berjeda 150 ms setelah level tenang, CPU 4×, 1440×900, 3×; jumlah blokir > 50 ms dan tugas terpanjang, median):

| Masukan | Lama | Baru |
|---|---|---|
| Pesan ECDSA (M2 Mahir) | 287 ms, tugas 142 ms | 229 ms, tugas 133 ms |
| Pesan 2 nonce (M2 Mahir) | 509 ms, tugas 276 ms | 334 ms, tugas 206 ms |
| Pesan Schnorr (M2 Expert) | 527 ms, tugas 185 ms | 99 ms, tugas 118 ms |
| Jumlah RBF (M3 Mahir) | 5 ms, tugas 55 ms | 0 |
| Target CPFP (M3 Mahir) | 0 | 0 |

- Schnorr membaik paling jelas.
- **ECDSA dan nonce:** sisa tugas panjangnya berasal dari render scene 3D yang ikut berjalan saat mengetik (profil CPU: `frame`/`render` three.js, plus langkah gerbang kompilasi yang masih berjalan di M2 Mahir). Fungsi kriptografi tidak lagi muncul di profil thread utama.
- Lab RBF/CPFP di desktop sudah ringan sejak bagian 19.

**Belum diverifikasi:**
- Ponsel sungguhan, Firefox, Safari. Worker modul (`type: "module"`) didukung Safari sejak 15. Bila Worker gagal dimuat, widget tetap berfungsi lewat cadangan di thread utama, tetapi jalur cadangan itu hanya diuji di vitest, bukan di browser.
- Biaya render 3D saat mengetik di M2 Mahir tidak dibahas di sini.

## Bagian 21: Render 3D lebih ringan saat mengetik
**Alasan:** setelah bagian 20, kriptografi tidak lagi berjalan di thread utama. Namun mengetik di widget Materi M2 Mahir/Expert masih menghasilkan tugas 130–200 ms (CPU 4×).

**Cara mencari:**
- Trace Chrome (`devtools.timeline`) dan profil CPU saat mengetik di widget ECDSA, nonce, dan Schnorr, setelah gerbang kompilasi selesai.
- Pencatat sementara untuk `linkProgram` WebGL dan pembuatan konteks WebGL.

**Temuan:**

| Temuan | Status |
|---|---|
| 1. Setiap ketikan dihitung sebagai aktivitas scene | diperbaiki |
| 2. Kompilasi objek baru tidak ditunggu | diperbaiki |
| 3. Kualitas Otomatis turun saat mengetik | tidak diubah |
| 4. Sisa per ketikan: layout, paint, antrean GPU | tidak diubah |

1. **Setiap ketikan dihitung sebagai aktivitas scene.**
   - Pendengar `keydown` di `window` (bagian 14, hemat daya) membangunkan loop ke `aktif` (60 FPS). Akibatnya scene digambar penuh selama pengguna mengetik di widget Materi, padahal ketikan itu tidak menyentuh scene.
   - Terukur dengan `canvas.dataset.idle` setiap detik selama 10 detik mengetik: build lama `aktif` terus di ketiga level yang diuji.
2. **Kompilasi objek baru tidak ditunggu.**
   - `queueCompile()` (bagian 18) memulai `compileAsync`, lalu langsung memanggil `invalidate()`. Frame berikutnya pun menggambar objek baru dan menunggu tautan shader secara sinkron di dalam `program.getAttributes()` three.js.
   - Profil (dev, CPU 4×): frame scene 119–183 ms, hampir seluruhnya di `setup` → `needsUpdate`.
   - Contoh pemanggil setelah gerbang selesai: `orbitRoom.setStations` saat level dibuka, dan `vaultRoom.apply`.
3. **Kualitas Otomatis turun saat mengetik.** Saat mengetik di CPU 4×, frame melambat (layout widget ditambah render scene). Pengatur kualitas menilai perangkat lambat, menurunkan kualitas, lalu membangun ulang scene (konteks WebGL baru, ±7 program ditautkan ulang). Ini terjadi di build lama maupun baru.
4. **Sisa per ketikan:** layout halaman 5–48 ms dan paint 5–32 ms di CPU 4×, karena widget digambar ulang (hanya ±848 objek layout, berkat `content-visibility` bagian Materi). Lalu ada callback frame scene 15–32 ms. Sesekali panggilan status WebGL (`bindFramebuffer`, `setTest`) menunggu proses GPU 40–80 ms. Ini antrean GPU, bukan JS (sama dengan temuan bagian 14c).

**Perbaikan:**
- `three/engine/idle.ts`: `keyWakesScene(target)`. Tombol yang ditekan di kolom teks (`input` text/number/search/dll.), `textarea`, atau elemen contenteditable tidak dihitung sebagai aktivitas scene. Tombol di tempat lain, termasuk slider, checkbox, select, tombol, dan halaman itu sendiri, tetap membangunkan scene.
  - Gerak pointer tetap membangunkan scene sesuai keputusan bagian 14, termasuk saat mengklik kolom teks.
  - Bila ketikan mengubah data yang ditampilkan visual, ruangnya tetap memanggil `invalidate()`.
- `three/engine/director.ts`: `queueCompile()` menandai `compiling` sampai `compileAsync` selesai (paling lama `WARM_MAX_MS`), dan `frame()` tidak menggambar selama itu. Scene berhenti sejenak sampai shader objek baru siap, sama seperti gerbang awal (bagian 14h).

**Hasil: mengetik** (skrip sementara; build bagian 20 vs baru, 40 karakter berjeda 150 ms, ±6 dtk, setelah gerbang selesai, CPU 4×, 1440×900, 3×; jumlah blokir > 50 ms, median):

| Masukan | Kualitas Sedang: lama → baru | Kualitas Otomatis: lama → baru |
|---|---|---|
| Pesan ECDSA (M2 Mahir) | 1284 → 899 ms | 597 → 413 ms |
| Pesan 2 nonce (M2 Mahir) | 674 → 585 ms | 417 → 341 ms |
| Pesan Schnorr (M2 Expert) | 1323 → 754 ms | 996 → 877 ms |
| Jumlah RBF (M3 Mahir) | 0 → 0 ms | 0 → 0 ms |

- **Keadaan scene setelah 6 detik mengetik:** lama `aktif` di semua putaran; baru `hemat` di semua putaran. Setelah 15 detik tanpa aktivitas lain, render berhenti (`diam`).
- **Kualitas Otomatis:** pembangunan ulang tetap terjadi di M2 Mahir/Expert pada 3/3 putaran di kedua build. Angka Otomatis lebih kecil daripada Sedang karena setelah turun, scene lebih murah digambar.
- Tugas terpanjang per putaran masih 120–220 ms di kedua build, dari layout/paint ditambah antrean GPU atau pembangunan ulang.
- Angka bagian 20 "saat mengetik" diukur tanpa menunggu gerbang selesai (lihat temuan di atas), jadi tidak bisa dibandingkan langsung dengan tabel ini.

**Hasil: muat level** (build bagian 20 vs baru, `tools/measure-load.mjs`, `UNLOCK=1`, 4G, CPU 4×; TBT setelah FCP, median, rentang dalam kurung):

| Level | Lama | Baru |
|---|---|---|
| M1 Pemula (5×) | 162 ms (112–202) | 180 ms (113–198) |
| M2 Mahir, putaran 1 (5×) | 176 ms (146–251) | 281 ms (233–350) |
| M2 Mahir, putaran 2 (9×) | 275 ms (166–378) | 304 ms (185–355) |
| M2 Expert (5×) | 141 ms (97–202) | 169 ms (63–236) |
| M4 Expert (5×) | 173 ms (79–212) | 173 ms (99–197) |

- Tidak ada perbaikan saat level dibuka. Perubahan ini memang untuk saat berinteraksi.
- Di M2 Mahir putaran 1 build baru tampak lebih buruk, tetapi putaran 2 dengan lebih banyak muat menunjukkan rentang yang sangat tumpang tindih. Kenaikan kecil (±30 ms) belum bisa dipastikan atau disingkirkan.
- Kemungkinan sumbernya: frame kini menunggu `compileAsync` setelah `ctx.compile()`, sehingga scene tampil sedikit lebih lambat. Belum diukur terpisah.
- FCP, "siap", dan unduhan tidak berubah.

**Uji:**
- Unit 754 lulus (62 berkas; tes baru `keyWakesScene`: kolom teks, textarea, dan contenteditable tidak membangunkan scene; slider, checkbox, select, tombol, dan halaman tetap membangunkan). `tsc` bersih.
- Keadaan loop saat mengetik 10 detik (`data-idle`, build produksi): ECDSA, Schnorr, dan RBF turun ke `hemat` setelah ±4 detik.
- Regresi penuh di build produksi dengan backend lokal (8010): 26 skrip `check-*` lulus. `check-all-levels`: 16/16 level lulus axe, tanpa luapan, shader tertaut. Galat halaman 0.

**Catatan pengukuran (kesalahan prosedur, ditemukan di sini):**
- Proxy `/api` server Vite memakai bawaan `127.0.0.1:8000` bila `ACADEMY_API` tidak diisi (`vite.config.ts`). Port itu milik proyek lain; selama pengukuran tidak ada yang mendengarkan di sana, jadi semua permintaan `/api` lewat proxy itu langsung gagal (502). Tidak ada yang sampai ke proyek lain.
- Server yang terdampak:
  - di bagian 20, preview pembanding (build lama, port 4175);
  - di bagian 21, semua preview dan server dev sampai regresi pertama.
- Akibatnya:
  - **A/B muat level bagian 20 tidak setara:** build lama menerima 502 untuk `/api`, build baru menerima jawaban backend lokal. Kesimpulan "tidak membaik secara terukur" tetap, tetapi angkanya tidak sepenuhnya sebanding.
  - **A/B muat level bagian 21 setara** (kedua build tanpa backend), tetapi tidak mewakili keadaan dengan backend.
  - Pengukuran saat mengetik meniru semua `/api`, jadi tidak terdampak.
- Regresi pertama bagian 21: `check-rooms` dan `check-ui` gagal karena 502 itu. Keduanya lulus setelah server dinyalakan ulang dengan `ACADEMY_API=http://127.0.0.1:8010`, dan regresi penuh diulang.

**Tidak dikerjakan (perlu keputusan pemilik proyek):**
- Menjadikan scene langsung `hemat` begitu pengguna mulai mengetik, tidak menunggu 4 detik sejak klik. Ini mengubah aturan bagian 14 bahwa gerak pointer berarti aktif. (Disetujui dan dikerjakan di bagian 21b.)
- Mencegah pengatur kualitas Otomatis menurunkan kualitas karena frame lambat saat mengetik. Pengatur tidak bisa membedakan lambat karena DOM dari lambat karena GPU. Di perangkat yang memang lambat, penurunan itu justru bisa membantu. (Selesai lewat bagian 21b tanpa mengubah pengatur kualitas; diukur dan dikunci dengan uji di bagian 21c.)

**Belum diverifikasi:** ponsel sungguhan (mengetik dengan papan ketik layar), Firefox, Safari; penghematan GPU/baterai yang nyata.

## Bagian 21b: Scene langsung hemat saat mengetik (keputusan pemilik proyek: "Langsung hemat")
**Keputusan:** begitu pengguna mengetik di kolom teks, scene langsung turun ke `hemat` (30 FPS). Scene tidak lagi menunggu 4 detik sejak klik atau gerak pointer terakhir. Ini mengubah aturan bagian 14 ("gerak pointer = aktif") khusus untuk saat mengetik.

**Perubahan (`three/engine/idle.ts`, `three/engine/director.ts`):**
- `typingActivity(last, now)`: tombol di kolom teks memundurkan "aktivitas terakhir" paling dekat `IDLE_FULL_MS` ke belakang. Scene yang aktif langsung jadi hemat. Scene yang sudah hemat atau diam tidak disegarkan, jadi tetap menua menuju diam.
- Mode mengetik (`typing`) di `Director`:
  - Dimulai saat tombol ditekan di kolom teks.
  - Berakhir saat ada input lain: gerak pointer, klik di canvas, roda, sentuh, gulir, tombol di luar kolom teks, atau tab kembali terlihat. Semuanya lewat `wake()`.
- `invalidateActivity(last, now, typing)`: selama mode mengetik, `invalidate()` dari ruang atau tata letak hanya menjaga scene di `hemat`. Scene yang diam ikut naik ke hemat agar perubahannya tetap tergambar, tetapi tidak kembali ke `aktif` 60 FPS. Di luar mode mengetik, perilakunya sama seperti sebelumnya.
- Penerbangan kamera tetap selalu `aktif`.

**Temuan saat menguji:**
- Versi pertama hanya memakai `typingActivity`, dan uji perilaku gagal 4/8: M2 Mahir tetap `aktif` setelah ketikan.
- Penyebabnya (dilacak dengan pencatat pemanggil `invalidate()`): `curveRoom.update` → `paint()` memanggil `ctx.invalidate()` di setiap frame selama animasi kurva berjalan. Ketikan di widget memutar ulang animasi itu (±1,4 dtk), dan setiap frame-nya dihitung sebagai aktivitas.
- Ruang lain dengan animasi lewat `invalidate()` akan berperilaku sama. Batas mode mengetik di `invalidate()` menangani semuanya sekaligus, tanpa mengubah ruang satu per satu.
- Akibatnya, animasi ruang yang dipicu ketikan kini diputar 30 FPS, bukan 60 FPS.

**Uji perilaku** (skrip sementara, build produksi, M2 Mahir, kolom pesan ECDSA, `data-idle`): 8/8 lulus.
- klik kolom teks → `aktif`;
- satu ketikan → langsung `hemat`;
- tombol di luar kolom teks → `aktif`;
- mengetik lagi (fokus lewat keyboard) → `hemat`;
- berhenti mengetik → `diam` ±12,4 dtk setelah ketikan terakhir (animasi kurva ±1,4 dtk, lalu 11 dtk);
- mengetik saat diam → tetap `diam`;
- gerak pointer → `aktif`;
- tanpa galat halaman.

**Hasil: mengetik** (skrip sementara; build bagian 21 vs baru, 40 karakter berjeda 150 ms, setelah gerbang selesai, CPU 4×, kualitas Sedang, 1440×900, 3×; jumlah blokir > 50 ms, median):

| Masukan | Lama → baru | `data-idle` ±1 dtk setelah mulai mengetik |
|---|---|---|
| Pesan ECDSA (M2 Mahir) | 693 → 526 ms | lama `aktif` 3/3, baru `hemat` 3/3 |
| Pesan 2 nonce (M2 Mahir) | 430 → 211 ms | lama `aktif` 3/3, baru `hemat` 3/3 |
| Pesan Schnorr (M2 Expert) | 662 → 342 ms | lama `aktif` 3/3, baru `hemat` 3/3 |
| Jumlah RBF (M3 Mahir) | 0 → 0 ms | lama `aktif` 3/3, baru `hemat` 3/3 |

- Angka "lama" di sini lebih kecil daripada angka "baru" di bagian 21 (mis. ECDSA 899 ms). Itu variasi mesin antar sesi ukur, jadi yang dibandingkan hanya kedua build dalam putaran yang sama.
- Tugas terpanjang per putaran turun sedikit atau sama (mis. Schnorr 161 → 129 ms). Sisa biaya adalah layout/paint widget dan antrean GPU (temuan 4 bagian 21).
- Pembangunan ulang kualitas: 0/3 di kedua build (kualitas Sedang tetap, bukan Otomatis).

**Uji:**
- Unit 756 lulus (62 berkas; tes baru: scene aktif langsung hemat saat mengetik; scene hemat/diam tetap menua; 60 kali `invalidate()` beruntun saat mengetik tidak pernah kembali `aktif`; `invalidate()` saat diam naik ke hemat). `tsc` bersih.
- Regresi penuh di build produksi dengan backend lokal (8010): 26 skrip `check-*` lulus. `check-all-levels`: 16/16 level lulus axe, tanpa luapan, shader tertaut. Galat halaman 0.

**Belum diverifikasi:**
- Ponsel sungguhan: menyentuh kolom teks (`touchstart`) membangunkan scene, lalu ketikan papan ketik layar menurunkannya lagi. Ini belum diuji di perangkat.
- Gulir otomatis halaman karena kursor teks bergerak (misalnya `textarea` panjang) dihitung sebagai gulir, jadi membangunkan scene. Belum diamati di widget yang ada.
- Firefox, Safari; penghematan GPU/baterai yang nyata.

## Bagian 21c: Kualitas Otomatis saat mengetik
**Pertanyaan:** di bagian 21, pengatur kualitas Otomatis (`three/stage.ts`, `QualityGovernor`) menurunkan kualitas dan membangun ulang scene (konteks WebGL baru) saat pengguna mengetik di CPU lambat. Apakah ini masih terjadi setelah bagian 21b?

**Temuan:**
- Pengatur kualitas sejak bagian 14 sudah mengabaikan frame mode hemat: `onFrame(..., throttled)` memanggil `governor.reset()`.
- Sejak bagian 21b, setiap ketikan di kolom teks langsung membuat scene hemat. Akibatnya jendela penilaian 2 detik tidak pernah terisi frame `aktif` selama mengetik, dan kualitas tidak diturunkan.
- Masalah ini ikut selesai oleh bagian 21b. **Kode pengatur kualitas tidak diubah.**

**Hasil** (skrip sementara; build bagian 21 vs bagian 21b, kualitas Otomatis (di mesin uji mulai di Sedang), 40 karakter berjeda 150 ms setelah gerbang selesai, CPU 4×, 1440×900, 3×; median jumlah blokir > 50 ms, jumlah putaran yang membangun ulang scene):

| Masukan | Hanya mengetik: lama → baru | Bangun ulang | + pointer digeser tiap 5 ketikan: lama → baru | Bangun ulang |
|---|---|---|---|---|
| Pesan ECDSA (M2 Mahir) | 566 → 344 ms | 3/3 → 0/3 | 715 → 706 ms | 3/3 → 0/3 |
| Pesan 2 nonce (M2 Mahir) | 348 → 285 ms | 3/3 → 0/3 | 642 → 441 ms | 3/3 → 0/3 |
| Pesan Schnorr (M2 Expert) | 995 → 598 ms | 2/3 → 0/3 | 1125 → 697 ms | 3/3 → 0/3 |

- `data-idle` ±1 detik setelah mulai mengetik: lama `aktif`, baru `hemat` di semua putaran.
- Gerak pointer di sela ketikan memang membuat scene `aktif` sebentar. Namun ketikan berikutnya menurunkannya lagi sebelum jendela 2 detik pengatur kualitas terisi.
- Tugas terpanjang (median) turun, mis. Schnorr 341 → 200 ms. Penyebab utamanya: scene tidak dibangun ulang lagi.

**Uji permanen baru: `frontend/tools/check-typing-idle.mjs`** (build produksi, `/api` di-mock, 14 cek). Uji ini otomatis ikut regresi `check-*`.
- Perilaku `data-idle` bagian 21b di M2 Mahir (8 cek, sama dengan uji sementara bagian 21b).
- ECDSA (M2 Mahir) dan Schnorr (M2 Expert) dengan kualitas Otomatis, CPU 4×, pointer digeser tiap 5 ketikan. Masing-masing dicek: tanpa konteks WebGL baru, scene hemat selama mengetik, tanpa galat halaman.
- Di build bagian 21b: 14/14 lulus. Di build bagian 21: 7/14. Uji ini terbukti menangkap kemunduran: "langsung hemat", "diam", "tanpa bangun ulang", dan "hemat selama mengetik" gagal.

**Uji:** unit 756 lulus (tanpa perubahan kode aplikasi). Regresi penuh di build produksi dengan backend lokal (8010): 27 skrip `check-*` lulus (termasuk `check-typing-idle` 14/14). `check-all-levels`: 16/16 level lulus axe, tanpa luapan, shader tertaut.

**Belum diverifikasi:**
- Pengguna yang terus menggerakkan pointer lebih dari 2 detik sambil mengetik: scene aktif, dan frame lambat karena DOM tetap bisa menurunkan kualitas. Ini disengaja, karena pengatur tidak bisa membedakan lambat karena DOM dari lambat karena GPU.
- Ponsel sungguhan dan mesin dengan Otomatis = Tinggi (mesin uji: Intel UHD, mulai di Sedang).

## Bagian 21d: Mengetik di emulasi ponsel
**Tujuan:** memeriksa butir "belum diverifikasi" bagian 21b–21c di layar sempit dengan sentuhan, sejauh yang bisa dilakukan tanpa perangkat sungguhan. Hanya Chromium yang terpasang; Firefox dan Safari tidak diuji karena browser lain tidak diunduh.

**Temuan (emulasi Pixel 7 di Chromium, M2 Mahir, tab Materi, kolom pesan ECDSA):**
- tap kolom → `aktif`;
- satu ketikan → langsung `hemat`;
- 20 ketikan → tetap `hemat`;
- berhenti → `diam` setelah ±8,5–9 dtk;
- mengetik saat diam → tetap `diam`;
- tap layar → `aktif`;
- tanpa konteks WebGL baru dan tanpa galat. Kualitas Otomatis di ponsel mulai di Rendah, jadi pengatur kualitas memang tidak menurunkannya lagi.
- Di layar sempit, scene tetap digambar redup (opasitas 25%) di belakang tab Materi. Ini rancangan yang sudah ada (`stage.dim`), dan dayanya diatur oleh mode hemat/diam. Tidak diubah.

**Perubahan `frontend/tools/check-typing-idle.mjs`** (14 → 20 cek):
- Bagian 3 baru: 6 cek emulasi ponsel (urutan di atas, dengan batas diam 16 dtk).
- Uji menunggu penerbangan kamera masuk level selesai (`canvas.dataset.flying`), karena selama terbang scene selalu `aktif`.
- Jeda setelah klik (100 ms) dan setelah ketikan "mengetik lagi" (600 ms). `data-idle` hanya ditulis saat frame digambar, dan frame ditahan selama kompilasi shader (bagian 21). Tanpa jeda ini cek itu sempat gagal 2 dari 4 putaran dengan nilai lama `aktif`, padahal tidak ada event yang membangunkan scene (sudah dicatat dengan pencatat event).
- Pada kegagalan, uji kini mencetak event terakhir dan waktu/keadaan saat konteks WebGL baru dibuat.

**Temuan yang belum terjelaskan:** satu kali dari ±10 putaran sesi ini, Schnorr (M2 Expert, CPU 4×, kualitas Otomatis, pointer digeser tiap 5 ketikan) membangun ulang scene sekali. Kejadian ini tidak muncul lagi dalam 4 putaran berikutnya, dan juga 0/6 di pengukuran A/B bagian 21c. Penyebabnya belum diketahui. Bila terjadi lagi, detail kegagalan uji menunjukkan waktu dan `data-idle` saat itu.

**Uji:** `check-typing-idle` 20/20 lulus pada 4 putaran berturut-turut (build produksi). Kode aplikasi tidak berubah sejak bagian 21c (regresi penuh terakhir: bagian 21c), jadi regresi penuh tidak diulang.

**Belum diverifikasi:** papan ketik layar sungguhan (mengubah ukuran viewport dan bisa menggulir halaman), ponsel fisik, Firefox, Safari.

## Bagian 22: Lencana FPS di halaman level dan pemeriksaan akhir
**Alasan:** saat menguji di HP lewat Wi-Fi, pemilik proyek tidak bisa melihat FPS. "Tampilkan FPS" (mode pengembang) hanya ditampilkan di HUD landing (`#hud-fps`), tidak di peta atau halaman level.

**Perubahan:**
- `components/devFps.ts` (baru): lencana `#dev-fps` di pojok kiri bawah untuk semua halaman ber-scene selain landing (landing tetap memakai HUD-nya).
  - Isinya FPS (dengan draw call dan geometri, sama seperti HUD landing) ditambah keadaan render: `aktif`, `hemat (maks. 30 FPS)`, atau `diam · render berhenti`. Saat render diam, FPS lama tidak ditampilkan.
  - Tersembunyi bila "Tampilkan FPS" mati, tanpa scene, atau mode 2D.
  - Hanya teks: `aria-hidden`, `pointer-events: none`.
- `Director` memberi tahu perubahan keadaan lewat `onIdle`. `StageStatus` kini membawa `idle` (null bila scene belum atau tidak berjalan).
- `tools/run-checks.mjs` (baru): menjalankan semua `check-*` lalu `check-all-levels`, dengan pemeriksaan server di awal dan ringkasan N/M.
  - Sebelumnya urutan regresi hanya ada di skrip bash sementara milik asisten, jadi pemilik proyek tidak bisa menjalankannya sendiri.
  - Versi pertama gagal 0/28 karena jalur folder berspasi tidak di-decode (`%20`). Diperbaiki dengan `fileURLToPath`.
- `tools/check-typing-idle.mjs` (20 → 31 cek): lencana tersembunyi bila mode pengembang mati dan di landing; di level mengikuti aktif → hemat → diam → aktif; halaman level dengan lencana lolos axe; tampil di peta; di ponsel tanpa luapan horizontal.
  - Cek `data-idle` kini menunggu keadaan tercapai (maks. 1 dtk) alih-alih membaca sekali. `data-idle` ditulis di frame berikutnya, dan frame ditahan selama kompilasi shader, sehingga pembacaan tunggal sempat gagal palsu.
- `docs/status-proyek.md` (baru): ringkasan serah terima satu halaman.
- README: blok perintah memakai backend 8010 dan `ACADEMY_API` (sebelumnya 8000, bertentangan dengan teks di atasnya); "Batas verifikasi" diperbarui. `docs/menjalankan.md`: cara mengecek kelancaran di HP dengan lencana FPS.

**Pengamatan:**
- Lencana sempat menunjukkan ±22 FPS tepat setelah level dibuka. Itu masa kompilasi shader.
- Setelah scene tenang, sambil pointer digerakkan (kualitas Sedang, 1440×900), lencana menunjukkan 41–60 FPS. Laju `requestAnimationFrame` halaman pada saat yang sama 49–57/dtk.
- Pemilik proyek membuka aplikasi di HP sendiri lewat Wi-Fi (9 Des 2026) dan menilainya "cukup lancar dan mulus". FPS di HP belum tercatat.

**Uji:**
- Unit 758 lulus (63 berkas; tes baru `devFpsText`). `tsc` bersih. Backend `pytest` 131 lulus.
- `check-typing-idle` 31/31 pada 3 putaran berturut-turut.
- Regresi penuh (skrip bash) di build produksi dengan backend lokal (8010): 27 skrip `check-*` lulus, dan `check-all-levels` 16/16 level lulus axe, tanpa luapan, shader tertaut.
- Regresi penuh lewat `tools/run-checks.mjs` (setelah perbaikan jalur): 28/28 skrip lulus dalam ±27 menit (`check-interact-leak` ±10 menit).

**Belum diverifikasi:** lencana di HP fisik, Firefox, Safari.

## Bagian 23: Label 3D bertumpuk di ponsel (ditemukan saat membuat screenshot README)
**Alasan:** screenshot README di emulasi Pixel 7 memperlihatkan label "Entropi · 128 bit · RAHASIA" dan "Checksum · 4 bit · RAHASIA" saling menimpa di M2 Pemula. `walletWidgets.ts` (M2 Pemula) dan `hdWidgets.ts` (M2 Menengah) memakai salinan lokal `placeLabels` yang lebih lama: tanpa penghindar tabrakan dan tanpa batas bilah tab ponsel. Salinan itu dibuat agar berkas kunci tidak mengimpor modul halaman level.

**Perubahan:**
- `ui/labelLayout.ts` (baru): `placeLabels` dipindah dari `modules/level/levelRoom.ts` ke modul murni tanpa impor. `levelRoom.ts` mengekspor ulang, sehingga visual lain tidak berubah.
- `walletWidgets.ts` dan `hdWidgets.ts` kini memakai modul bersama itu; kedua salinan lokal dihapus. Berkas kunci tetap tidak mengimpor modul halaman atau jaringan.
- `ui/labelLayout.test.ts` (baru, 5 tes dengan DOM tiruan): label bertabrakan digeser satu baris, label berdampingan tetap, label di luar zona atau di bawah kendali disembunyikan, label `fixed` yang bertabrakan disembunyikan, dan modul tanpa impor.
- `tools/check-labels.mjs` (baru): 16 level × desktop 1440×900 dan emulasi Pixel 7 (tab Visual); gagal bila ada dua label terlihat yang bertumpuk.
- `tools/check-levels.mjs` dan `tools/check-level-leak.mjs`: dua cek rapuh dibuat tahan gangguan sesaat (lihat Uji).
- `tools/screenshots-readme.mjs` (baru): screenshot README di `docs/screenshots/readme/`, dengan pemanasan cache harga backend lebih dulu (tarikan pertama dari sumber publik sempat melewati batas waktu halaman M4 Expert).

**Uji:**
- `check-labels` di build lama: gagal, 1 tabrakan (ponsel M2 Pemula, persis yang terlihat di screenshot). Di build baru: 32/32.
- Unit 763 lulus (64 berkas). `tsc` bersih.
- Regresi penuh `tools/run-checks.mjs` pertama: 27/29 skrip lulus, termasuk `check-labels` 32/32 dan `check-all-levels` 16/16. Dua yang gagal ternyata cek yang rapuh sejak sebelum perubahan ini (diperiksa A/B dengan build tanpa perbaikan label):
  - `check-levels`, "Satu loop render" di M2 Menengah: 25/detik (batas bawah 30). Diukur 4× per build: build lama 58/27/47/44, build baru 58/48/49,5/49,5 per detik. Penurunan muncul di kedua build, bersamaan dengan satu frame panjang ±1 dtk. Cek kini mengukur ulang sekali bila hasilnya < 30, sehingga scene yang benar-benar berhenti tetap gagal.
  - `check-level-leak`, geometri GPU: +3 (261 → 264, lalu 263 → 266), batasnya +2. Tren 40 siklus (sampel tiap 10 siklus): build lama 261/258/261/264/266, build baru 259/259/264/262/261. Keduanya naik-turun tanpa tren, karena ruang level tetap hidup setelah ditinggalkan dan sebagian membangun ulang geometri sesuai animasi. Cek kini mengambil 3 sampel awal dan 3 sampel akhir, lalu membandingkan min akhir dengan maks awal (+2). Kebocoran 1 geometri per siklus tetap memberi +20. Heap tetap datar: 16,8 → 18,2 MB dalam 40 siklus.
- Setelah kedua cek diperbaiki, keduanya lulus di build baru: `check-levels` 37/37 dan `check-level-leak` 7/7 (geometri awal 266/266/266 → akhir 261/259/259; heap 16,8 → 17,4 MB). Total 29/29 skrip: 27 dalam satu putaran penuh (±30 menit), 2 dijalankan terpisah setelah diperbaiki.

**Belum diverifikasi:** HP fisik, Firefox, Safari.

## Urutan berikutnya (sesuai spesifikasi)
Tahap 5 selesai: 16 level punya visual, dan audit lintas level (bagian 14) sudah dijalankan. Usulan berikut (belum disetujui):
- uji di perangkat atau browser lain oleh pemilik proyek (ponsel sungguhan, Firefox, Safari, pembaca layar).
