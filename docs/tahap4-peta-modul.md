# Tahap 4: Peta modul dan transisi ruang, laporan

Status: **selesai, menunggu persetujuan Anda** sebelum tahap 5 (visual per modul per level, mulai Modul 1 Pemula).
Tanggal: 20 Nov 2026.

## Arsitektur baru: satu canvas, banyak ruang
- **SceneDirector** (`src/three/engine/director.ts`): SATU `WebGLRenderer`, SATU scene, satu rantai pasca-proses. Setiap "ruang" adalah `Group` di lokasi dunia yang berbeda; ruang yang tidak terlibat disembunyikan (tidak digambar). Director mengurus loop render sesuai kebutuhan, ukuran, parallax/drag ±25°, klik (raycast), anchor untuk label DOM, dan **penerbangan kamera**.
- **Stage** (`src/three/stage.ts`): lapisan tingkat aplikasi tanpa impor three.js. Canvas bertahan lintas halaman; kode 3D (`sceneHost`) dimuat malas. Stage mengurus kualitas adaptif, gerakan dikurangi, fallback 2D, loader, dan menghentikan render di halaman tanpa scene.
- **Ruang inti** (`rooms/coreRoom.ts`): scene Network Core dari tahap 2, dipindah menjadi ruang (perilaku sama).
- **Ruang orbit** (`rooms/orbitRoom.ts`): peta modul dan ruang modul.
- Tes penjaga baru: hanya `src/three/engine`, `src/three/rooms`, dan `sceneHost.ts` yang boleh mengimpor three.js/postprocessing, dan stage hanya memuatnya lewat `import()` dinamis.

## Peta modul (`#/peta`)
- Empat **stasiun** di orbit, urut searah jalur belajar (M1 → M4), dengan bentuk yang melambangkan isi modul: rantai tiga blok (Edukasi), kristal kunci dalam cincin (Dompet & kriptografi), tumpukan koin UTXO (Transaksi), batang data pada sumbu waktu (Harga & DCA). Bentuk adalah **ilustrasi**, dan ini ditulis di halaman.
- **Cincin progres** 4 segmen per stasiun (Pemula → Expert): terang = selesai, redup = terbuka, abu-abu = terkunci, sangat tipis = belum tersedia. Data dari progres lokal browser ini. Legenda memakai badge ikon + teks (tidak hanya warna).
- Lintasan orbit dengan denyut berjalan searah urutan modul; inti oktahedron di tengah. Orbit berputar pelan di peta, diam di ruang modul dan saat gerakan dikurangi.
- Label stasiun DOM mengikuti posisi 3D (dibatasi agar tidak tertutup panel atau terpotong tepi). Klik stasiun di canvas (raycast) atau labelnya membuka ruang modul.
- **Keyboard:** daftar modul di panel bisa difokus dengan Tab; fokus menyorot stasiun di 3D, Enter masuk ke ruang modul.

## Ruang modul (`#/modul/mX`)
- Kamera terbang mendekati stasiun; stasiun lain dan inti orbit diredupkan (objek terisolasi).
- Panel: jejak halaman, judul, tujuan, daftar level dengan badge status, kemajuan (%), dan navigasi modul sebelumnya/berikutnya/peta.
- **Level terkunci:** redup, ikon gembok, dan **tooltip** (hover dan fokus keyboard, `role="tooltip"` + `aria-describedby`) yang menjelaskan cara membukanya, mis. "Terkunci. Selesaikan level Pemula: semua latihan ditandai, semua checklist dicentang, dan kuis ≥ 70%." Level tanpa konten: "belum dibuat".
- Fokus/hover pada level menyorot segmen cincin level itu di 3D.

## Transisi ruang
- Penerbangan pada **kurva Bezier kuadrat** yang melengkung di atas (titik kontrol diangkat sebanding jarak), easing `cubic-bezier(0.65, 0, 0.35, 1)` (dipecahkan sendiri, diuji), durasi 1,2–1,8 s sesuai jarak.
- Jam penerbangan ditahan bila ada frame yang tertahan (kompilasi/unggah GPU), sehingga kamera tidak melompat.
- Ruang orbit disiapkan di latar (bangun + kompilasi shader) setelah scene pertama tampil, agar penerbangan pertama tidak tersendat. Ini **dilewati di perangkat sentuh/kualitas Rendah** karena terukur menaikkan TBT mobile.
- **Gerakan dikurangi:** tanpa terbang; fade 180 ms lalu kamera melompat.
- Hero landing "Lihat Peta Modul" kini terbang ke `#/peta`; bagian akhir landing juga punya tautan "Buka peta modul 3D".

## Hasil uji (build produksi, CSP aktif)
- **Unit:** 466 tes frontend lulus (baru: status level dan petunjuk membuka, tata letak orbit, durasi penerbangan, easing cubic-bezier dengan nilai referensi, lintasan melengkung, penjaga impor three.js). Backend 97 tes (tidak berubah).
- **Ruang dan transisi** (`tools/check-rooms.mjs`): **23/23 lulus**:
  - Landing → peta terbang dan berhenti di ruang orbit: animasi 1.788–1.800 ms, waktu dinding 1.824–1.834 ms.
  - Modul 1 → Modul 2: animasi 1.429 ms.
  - Tetap satu canvas; 4 label stasiun; masuk ruang modul lewat keyboard dan lewat klik canvas (raycast).
  - Tooltip level terkunci lewat fokus; canvas tersembunyi di halaman tanpa scene.
  - **20 siklus** semua ruang: geometri GPU 72 → 72, heap JS 22 → 22 MB (setelah pemanasan).
  - axe 0 pelanggaran di `#/peta`, `#/modul/m1`, `#/modul/m4`; tanpa galat konsol/CSP.
  - Gerakan dikurangi: fade tanpa terbang; mode 2D: ilustrasi orbit SVG + daftar.
  - Tanpa luapan horizontal di 768/375 px.
- **UI tahap 3** (`tools/check-ui.mjs`): 21/21 tetap lulus.
- **FPS** (Intel UHD, Sedang, 1440×900): peta ±50, ruang modul ±56; draw call ruang modul 55.
- **Lighthouse** (aksesibilitas dan best practices 100 di semua halaman yang diuji):

| Halaman | Performa | LCP | CLS | TBT |
|---|---|---|---|---|
| Landing, desktop | 74–79 | 0,53–0,56 s | 0,002 | 440–694 ms |
| Landing, mobile | 69 | 0,76–1,7 s | ≤ 0,005 | 2,5–3,5 s |
| Peta, desktop | 77 | 0,48 s | 0,001 | 542 ms |
| Peta, mobile | 72 | 0,76 s | 0,010 | 1,86 s |

- Bundle: JS awal 162,7 KB gzip (anggaran 250 KB); kode 3D `sceneHost` 161,2 KB dimuat malas.

Screenshot: `docs/screenshots/tahap4/` (peta, ruang modul, tooltip, gerakan dikurangi, mode 2D, 768 dan 375 px).

## Temuan dan koreksi selama tahap ini
1. **Canvas tidak pernah menerima pointer sejak tahap 2:** pembungkus konten (`#app`, `main`, bagian cerita) menutupi canvas sehingga drag kamera di landing tidak berfungsi. Kini pembungkus tidak menangkap pointer; hanya panel, tautan, dan tombol yang menangkap.
2. **Penerbangan pertama tersendat** saat objek ruang orbit pertama kali diunggah ke GPU: diatasi dengan pemanasan di latar dan jam penerbangan yang ditahan saat frame tertahan.
3. **Metode ukur kebocoran:** `renderer.info.memory` hanya menghitung geometri yang pernah digambar, jadi pengukuran kini dilakukan setelah semua ruang dikunjungi (tanpa pemanasan, angka naik 61 → 72 tanpa kebocoran sungguhan).
4. Tata letak: satu stasiun di luar bingkai, label tertutup panel/terpotong, kamera ruang modul terlalu dekat; semuanya disetel ulang.
5. Pemanasan ruang orbit menaikkan TBT mobile (2,5 → 3,5 s); dimatikan di perangkat sentuh/kualitas Rendah.

## Belum diverifikasi / keterbatasan
- **TBT mobile landing tetap tinggi (±2,5 s, bervariasi antar-run)**: inisialisasi WebGL + parsing JS di CPU yang diperlambat 4×. LCP dan CLS dalam target. Kandidat perbaikan: memecah konten level per rute, menunda scene di perangkat sentuh sampai interaksi.
- Durasi penerbangan diukur sebagai durasi animasi; waktu dinding bisa sedikit lebih panjang bila ada frame yang tertahan (terukur +24 s/d +46 ms).
- Pinch-zoom sentuh belum ada (drag kamera hanya dengan mouse; sentuh dipakai untuk menggulir).
- Level page (`#/modul/mX/<level>`) belum memakai tata letak tiga zona (Materi / Visual / Data): itu bagian tahap 5 bersama visual tiap level.
- Hanya Chromium; perangkat nyata selain mesin ini belum diuji.
