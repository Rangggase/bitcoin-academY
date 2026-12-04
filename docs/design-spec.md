# Design Spec: Lapisan Visual 3D/4D, Bitcoin Academy

Status: **disetujui 20 Nov 2026** (K1 Konsep B + glif hash C1, K2 Three.js vanilla, K6 tema gelap + Mode baca, K3–K5, K7–K8 sesuai usulan). Tahap 2 selesai, lihat `tahap2-prototipe-hero.md`.
Tanggal: 20 Nov 2026. Versi pustaka di bawah dicek pada tanggal ini dan **diperiksa ulang saat instalasi** (lihat bagian Sumber).

---

## 0. Ringkasan keputusan yang perlu Anda setujui

| # | Keputusan | Usulan saya |
|---|---|---|
| K1 | Ciri visual khas (bagian 3) | **Konsep B "Sinar-X Protokol"**, boleh ditambah glif hash dari Konsep C |
| K2 | Teknologi 3D | **Three.js vanilla** + `postprocessing`, tanpa React (alasan di 4.1) |
| K3 | Animasi UI | **Motion** (MIT), bukan GSAP (lisensi milik Webflow, bisa dicabut) |
| K4 | Grafik 2D Modul 4 | **D3 per modul** (ISC), bukan lightweight-charts (wajib tautan atribusi TradingView, bernuansa trading) |
| K5 | Posisi node di peta dunia | Node **tidak** ditempatkan seolah lokasi nyata. Peta adalah konteks; posisi node berlabel "posisi ilustratif" (alasan di 5.4) |
| K6 | Tema terang yang sekarang ada | Diganti satu tema gelap + **"Mode baca"** (panel padat, tanpa blur/glow) untuk keterbacaan |
| K7 | Aset 3D | Semua geometri **prosedural** (kubus, cincin, kurva). Tanpa glTF/Draco/KTX2 pada tahap awal (alasan di 4.6) |
| K8 | Alat uji visual | Playwright + axe-core + Lighthouse sebagai devDependency; browser Playwright dipasang **di dalam folder proyek** (`PLAYWRIGHT_BROWSERS_PATH=0`), bukan global |

---

## 1. Moodboard (deskriptif)

**Suasana:** ruang kendali di dalam inti jaringan pada malam hari. Gelap tetapi tidak hitam mati: rona marun kehitaman (`#120A10`) seperti ruangan yang diterangi lampu darurat jauh. Cahaya hanya berasal dari **sesuatu yang bekerja**: inti blok, denyut koneksi, paket transaksi.

**Kedalaman berlapis (dari jauh ke dekat):**
1. *Ruang hampa:* gradien `--bg-void` → `--bg-deep`, debu halus yang hampir tak terlihat, fog eksponensial.
2. *Peta titik:* benua dari titik-titik teal samar, berkedip sangat pelan seperti kota dilihat dari orbit.
3. *Jaringan:* kubus kaca dengan inti cyan, busur tipis antar kubus, denyut cahaya mengalir di busur.
4. *Rantai blok:* deretan kubus memanjang ke kedalaman; blok terbaru paling terang, blok lama tenggelam dalam fog.
5. *Lapisan HUD (DOM, bukan canvas):* panel kaca bersudut potong, label kapital kecil, angka monospace tabular.

**Kata kunci rasa:** presisi, tenang, instrumen ilmiah, bukan kasino. Glow dipakai seperti lampu indikator di pesawat: sedikit dan selalu berarti sesuatu.

**Yang dihindari:** hujan karakter ala "Matrix" tanpa makna, grafik candlestick hijau-merah yang memberi kesan trading, neon ungu-merah muda generik, teks dekoratif palsu (termasuk ejaan rusak dari gambar referensi), angka acak yang tampak seperti data.

**Dari referensi yang diambil semangatnya:** latar marun gelap, peta titik, kubus kaca berinti cyan, busur koneksi dengan simpul cincin, label HUD di tepi, grid halus, kedalaman lewat blur. **Yang tidak diambil:** semua teks referensi (salah eja, berbahasa Inggris), gembok/roda gigi sebagai hiasan lepas. Ikon gembok dan roda gigi hanya muncul sebagai ikon fungsi (kunci/keamanan, konsensus/aturan).

---

## 2. Token final

Satu sumber kebenaran: `src/design/tokens.ts`. File `src/design/tokens.css` **dihasilkan** dari situ oleh skrip kecil (`npm.cmd run tokens`), dan sebuah tes memastikan keduanya sinkron. Dengan begitu CSS dimuat sebagai file statis (tanpa kedipan atau CLS) dan TypeScript/shader membaca nilai yang sama.

### 2.1 Warna dan hasil kontras WCAG (dihitung, rumus luminans relatif WCAG 2.x)

Panel kaca dihitung sebagai `rgba(20,14,22,0.62)` di atas `--bg-deep` = `#130C14`.

| Token | Nilai | vs `--bg-void` | vs `--bg-deep` | vs panel | Boleh untuk teks normal? |
|---|---|---|---|---|---|
| `--text-high` | `#E8F6F5` | 18,21 | 17,58 | 17,36 | Ya |
| `--text-mid` | `#9FB8B6` | 9,62 | 9,29 | 9,18 | Ya |
| `--cyan-core` | `#5FF5E8` | 15,11 | 14,59 | 14,41 | Ya |
| `--cyan-mid` | `#22D3EE` | 11,17 | 10,79 | 10,66 | Ya |
| `--teal-dim` | `#2A8C8A` | 5,02 | 4,85 | 4,78 | **Hanya di latar polos.** Di atas glow turun di bawah 4,5. Dipakai untuk peta titik dan garis, bukan teks |
| `--btc-orange` | `#F7931A` | 8,79 | 8,49 | 8,39 | Ya (tetapi dibatasi ≤ 5% layar) |
| `--danger` | `#FF4D6D` | 6,28 | 6,07 | 5,99 | Ya |
| `--warning` | `#FFC857` | 13,13 | 12,68 | 12,52 | Ya |
| `--success` | `#4ADE80` | 11,59 | 11,19 | 11,05 | Ya |

- Teks gelap `#07060B` di atas tombol cyan: 15,11 (cyan-core) / 11,17 (cyan-mid); di atas oranye: 8,79.
- **Kasus terburuk** (panel di atas area glow cyan 55%): `--text-mid` 5,45, `--text-high` 10,31, masih lulus. Glow kuat di belakang panel teks tetap dibatasi.
- Fokus `--cyan-mid` vs latar: 10,79 (syarat non-teks 3:1).
- Tahap 3 menambahkan **tes otomatis** yang menghitung ulang semua pasangan teks/latar dari `tokens.ts` dan gagal bila < 4,5 (atau < 3 untuk teks besar dan elemen non-teks), ditambah axe di Playwright untuk halaman nyata.

### 2.2 Token tambahan yang saya usulkan
| Token | Nilai | Alasan |
|---|---|---|
| `--focus` | = `--cyan-mid`, outline 2px + offset 2px | satu gaya fokus di seluruh aplikasi |
| `--line-panel` | `rgba(95,245,232,0.15)` | border panel kaca (cyan 15%) |
| `--glow-1/2/3` | blur 6/14/28px, alfa 0,25/0,4/0,6 dari cyan | tepat 3 tingkat glow |
| `--glow-orange` | blur 14px, alfa 0,45 | hanya momen penting |
| `--scrim` | `rgba(7,6,11,0.72)` | latar modal konfirmasi siaran (scene diredupkan) |
| `--chamfer` | 12px (panel), 6px (chip) | ukuran sudut potong |

### 2.3 Tipografi
- Font di-host sendiri dari paket npm `@fontsource/*` (lisensi SIL OFL 1.1): Space Grotesk 600/700, Inter 400/500, JetBrains Mono 400/500. Hanya **woff2**, subset latin, `font-display: swap`; yang di-*preload* hanya Inter 400 dan Space Grotesk 600.
- Skala: 12 / 14 / 16 / 20 / 24 / 32 / 48 / 64 px. Teks dasar 16px, line-height 1,6. Judul: letter-spacing −0,02em. Label HUD: kapital, 11–12px, +0,12em.
- Data teknis (hex, txid, alamat): JetBrains Mono + `font-variant-numeric: tabular-nums`, dengan pemenggalan aman (`overflow-wrap: anywhere`, sudah dipakai sekarang).

### 2.4 Gerak
| Token | Nilai |
|---|---|
| `--dur-micro` | 160ms (rentang 120–200) |
| `--dur-comp` | 320ms (rentang 250–400) |
| `--dur-room` | 1500ms (rentang 1200–1800) |
| `--ease-out` | `cubic-bezier(0.16, 1, 0.3, 1)` |
| `--ease-inout` | `cubic-bezier(0.65, 0, 0.35, 1)` |
| `spring` | kekakuan 170, redaman 26 (objek fisik: kubus, koin) |

Mode "Gerakan: Dikurangi" atau `prefers-reduced-motion`: semua durasi ruang menjadi *fade* 200ms, parallax 0, partikel berhenti, denyut menjadi statis.

### 2.5 Ruang dan bentuk
Grid 12 kolom; gutter 24px (≥ 1024) dan 16px (< 768); spasi kelipatan 4px. Radius 4 (chip), 8 (input), 16 (panel). Panel HUD memakai **chamfer** sudut kanan-atas dan kiri-bawah (dibuat dengan `clip-path` di CSS, tanpa gambar). Ikon: Lucide (ISC), stroke 1,5px, diimpor per ikon.

---

## 3. Tiga konsep ciri visual khas (pilih satu)

Ketiganya sama-sama memakai fondasi bagian 2 (warna, chamfer, panel kaca, kubus blok sebagai objek dasar). Yang berbeda adalah **tiga ciri yang menjadi tanda tangan aplikasi**. Setiap ciri wajib membawa data sungguhan.

### Konsep A: "Instrumen" (pusat kendali HUD)
Paling dekat dengan gambar referensi.
1. **Pita hash:** pita karakter hex mengalir di tepi panel. Isinya hash nyata dari konteks yang sedang dibuka (hash blok terakhir, txid yang sedang dibahas, hash header pada simulasi mining). Bila data berubah, pita "menggeser" ke nilai baru.
2. **Kubus blok:** kubus kaca berinti cyan sebagai simbol, loader (loader = kubus yang sedang "ditambang" dengan nonce yang benar-benar dihitung), dan penanda progres level (lapisan inti terisi per syarat lulus).
3. **Bingkai koordinat:** setiap panel HUD membawa koordinat kecil di sudut: `SIGNET · BLOK 284.113 · 14:02 UTC`, diambil dari tinggi blok jaringan uji sebenarnya.

- *Kelebihan:* identitas kuat, langsung terasa "pusat kendali".
- *Risiko:* pita hash paling mudah jatuh menjadi klise "hujan Matrix" dan membebani pembaca layar serta reduced-motion (pita harus diam dan `aria-hidden`, nilainya tetap ada di teks panel).
- *Biaya:* rendah–sedang.

### Konsep B: "Sinar-X Protokol" (usulan saya)
Menerjemahkan prinsip inti aplikasi, *"Lihat di balik layar"*, menjadi bahasa visual.
1. **Bidang pindai:** garis cahaya tipis yang menyapu objek 3D. Bagian yang sudah tersapu berubah dari kaca utuh menjadi **struktur dalamnya**: blok menjadi 6 lapis field header; transaksi menjadi input, output, dan witness; alamat menjadi jalur kunci publik → hash160 → Bech32. Panel "Lihat di balik layar" (DOM) terbuka sinkron dengan posisi sapuan.
2. **Garis tunjuk teknik (callout):** garis siku tipis dengan simpul cincin dari bagian objek ke **label HTML** (bukan teks di canvas) berisi nama field dan nilai sebenarnya, seperti gambar teknik. Label adalah DOM, sehingga terbaca pembaca layar, bisa disalin, dan bisa difokus dengan Tab. Di ponsel berubah menjadi penanda bernomor + daftar.
3. **Rel waktu:** penggaris tipis di tepi kanan yang memperlihatkan sumbu waktu halaman: tanda per blok (dari genesis ke blok terbaru), per percobaan nonce, atau per periode DCA. Menggulir halaman = bergerak di rel. Inilah dimensi ke-4 yang dibuat terlihat.

- *Kelebihan:* paling mendidik; nilai selalu di DOM (aksesibel dan **kunci tidak pernah perlu dirender ke WebGL**); rel waktu menyatukan semua modul.
- *Risiko:* tata letak callout butuh perhitungan proyeksi dan penghindaran tumpang-tindih; sapuan harus tetap terbaca saat reduced-motion (sapuan menjadi langsung terbuka).
- *Biaya:* sedang–tinggi.

### Konsep C: "Glif Hash"
Identitas dibangun dari data itu sendiri.
1. **Glif deterministik:** setiap hash publik (hash blok, txid, alamat; **tidak pernah** kunci atau seed) digambar sebagai kristal radial unik dari 32 byte-nya (32 jari-jari, panjang = nilai byte). Muncul di permukaan kubus, daftar, dan jejak navigasi. Ubah satu bit → glif berubah total: efek avalanche terlihat mata.
2. **Lantai kisi berdenyut:** sel-sel grid lantai menyala menurut data: histogram fee rate mempool dari `/api/fees` (Modul 3), sebaran pembelian DCA per periode (Modul 4).
3. **Detak blok:** saat tinggi blok jaringan uji benar-benar bertambah, satu denyut oranye menyapu tepi HUD sekali (bukan kedipan berulang), dan kubus baru masuk ke rantai.

- *Kelebihan:* paling khas dan sulit ditiru; data = bentuk.
- *Risiko:* glif bisa dibaca sebagai "seni acak" bila tidak dijelaskan (perlu legenda di tiap tempat); glif alamat bisa membuat orang mengira glif adalah verifikasi alamat (harus ditulis "bukan pengganti memeriksa teks alamat").
- *Biaya:* sedang.

**Rekomendasi:** Konsep B sebagai tulang punggung. Ciri C1 (glif hash) bisa ditambahkan sebagai ciri sekunder karena cocok dengan materi hash di Modul 1. Konsep A paling cepat dibuat, tetapi paling dekat dengan "template kripto" yang ingin Anda hindari.

---

## 4. Pilihan pustaka dan alasannya

### 4.1 Three.js vanilla vs React Three Fiber (K2)
Spesifikasi Anda merekomendasikan React + R3F + drei. Saya mengusulkan **Three.js vanilla**, dengan perbandingan berikut:

| Aspek | React + R3F + drei | Three.js vanilla (usulan) |
|---|---|---|
| Kode yang sudah ada | UI sekarang **TypeScript tanpa framework**: ±3.000 baris widget di `src/ui/`, 42 modul `src/core/`, tes penjaga keamanan berbasis nama file dan impor. React berarti dua paradigma UI berdampingan atau menulis ulang semua widget. | Widget yang ada tetap; scene 3D ditambahkan sebagai lapisan baru. |
| Ukuran (perkiraan, diukur di tahap 2) | three (±130–170 KB gzip) + React/ReactDOM 19 (±60 KB) + R3F (±45 KB) + drei per impor | three + `postprocessing`, tanpa ±105 KB React/R3F |
| Siklus hidup dan `dispose` | Otomatis lewat komponen, nyaman | Manual; saya buat antarmuka kecil `Room { mount, update, dispose }` + tes kebocoran (`renderer.info.memory` kembali ke angka awal) |
| Kemudahan scene deklaratif | Unggul | Lebih banyak kode imperatif |
| Versi | R3F v9 untuk React 19; v10 masih alpha | three r186 (Sep 2026) adalah rilis terbaru yang saya temukan |
| Keamanan/CSP | Sama-sama tanpa `eval` | Sama |

Alasan utama: menulis ulang UI yang sudah teruji (dan penjaga keamanannya) ke React adalah risiko besar tanpa manfaat bagi pelajar. Bila Anda tetap memilih R3F, opsi tengahnya adalah React **hanya** di dalam "pulau" scene 3D, dengan biaya ±105 KB gzip tambahan yang dimuat malas.

Catatan: pada three r183 sistem PostProcessing bawaan untuk WebGPU berganti menjadi RenderPipeline. Usulan saya memakai `WebGLRenderer` (dukungan perangkat paling luas) dan pustaka `postprocessing` (pmndrs, lisensi Zlib); kecocokan versi keduanya dicek saat instalasi.

### 4.2 Animasi UI (K3)
**Motion** (MIT) dengan API vanilla `animate()` dan spring. GSAP kini gratis termasuk plugin, tetapi lisensinya "Standard No Charge" milik Webflow (bukan lisensi open source, bisa dicabut, dan memuat batasan produk pesaing). Gerak kamera di scene tidak memakai pustaka animasi: interpolasi sendiri di sepanjang `CatmullRomCurve3` dengan easing token.

### 4.3 Grafik 2D (K4)
**D3 per modul** (`d3-scale`, `d3-shape`, `d3-array`; ISC), digambar sebagai SVG dengan pembantu DOM yang sudah ada (tanpa `innerHTML`). Alasannya: Modul 4 butuh DCA vs lump sum, pita persentil Monte Carlo (fan chart), dan sumbu yang dapat dijelaskan, yang lebih alami di D3. lightweight-charts (Apache-2.0) mewajibkan atribusi dan tautan ke TradingView di halaman, dan dirancang untuk candlestick, yang memberi nuansa trading yang ingin dihindari aplikasi ini.

### 4.4 Peta dunia
Natural Earth 1:110m (domain publik, tanpa kewajiban atribusi; saya tetap mencantumkan "Dibuat dengan Natural Earth" di halaman Tentang). Sumber diambil dari paket npm `world-atlas` (TopoJSON turunan Natural Earth; lisensi dicek saat instalasi) sebagai devDependency. Skrip `tools/geo-points.ts` mengubahnya menjadi titik **saat build** (sampling grid pada proyeksi bola, ±20.000 titik untuk Tinggi), disimpan sebagai biner Int16 terkuantisasi (±80 KB) yang dimuat malas.

### 4.5 Lain-lain
- Ikon: `lucide` (ISC), impor per ikon.
- Font: `@fontsource/*` (OFL).
- Tidak ada pustaka UI komponen; komponen dibuat sendiri (bagian 6).
- Tidak ada analytics/telemetri.

### 4.6 Penyimpangan yang disengaja dari spesifikasi (K7)
- **glTF + Draco/Meshopt + KTX2 tidak dipakai di awal:** semua objek (kubus, cincin, busur, koin, pohon) dibangun dari geometri dasar, jadi tidak ada model yang perlu dikompres. Dekoder Draco/KTX2 memakai WebAssembly, yang menuntut `'wasm-unsafe-eval'` di CSP. Bila kelak dibutuhkan model, hal ini diajukan terpisah.
- **Teks 3D di canvas tidak dipakai:** semua label adalah DOM yang diposisikan di atas canvas. Ini lebih tajam, aksesibel, dapat diterjemahkan, dan menjamin kunci/seed tidak pernah menjadi tekstur.

---

## 5. Arsitektur visual

### 5.1 Lapisan
```
<body>
  HUD (DOM): header, badge TESTNET, rel waktu, panel kaca, callout, modal
  Konten belajar (DOM): teks, widget yang sudah ada, kuis, checklist
  <canvas> scene (posisi fixed, di belakang; aria-hidden + deskripsi teks terpisah)
```
Satu `WebGLRenderer` bersama untuk seluruh aplikasi, diatur oleh `SceneDirector`. Setiap "ruang" (landing, peta modul, tiap level) adalah modul `Room` yang dimuat malas per rute. Teks dirender lebih dulu; scene menyusul (LCP tidak menunggu WebGL).

### 5.2 Siklus render
- **Render sesuai kebutuhan:** loop hanya berjalan saat ada animasi, input, atau data baru; scene diam = 0 frame.
- Berhenti saat `document.hidden` atau canvas di luar layar (`IntersectionObserver`).
- **Gubernur kualitas:** rata-rata waktu frame 2 detik; bila di bawah target, turun satu tingkat; naik paling cepat 10 detik kemudian (histeresis, agar tidak berkedip antar tingkat).

### 5.3 Tingkat kualitas
| | Tinggi | Sedang | Rendah | Mati (2D) |
|---|---|---|---|---|
| `dpr` maks | 2 | 1,5 | 1 | – |
| Titik peta | 20.000 | 10.000 | 4.000 | SVG statis |
| Node / busur | 24 / 40 | 16 / 24 | 8 / 10 | ilustrasi SVG |
| Partikel transaksi | 400 | 150 | 40 | daftar teks |
| Bloom / vignette / grain / CA | ✔ / ✔ / ✔ / ✔ | ✔ / ✔ / – / – | – / ✔ / – / – | – |
| Material kubus | transmission + clearcoat | physical tanpa transmission | standard + emissive | – |
"Otomatis" memilih tingkat awal dari lebar layar, `navigator.hardwareConcurrency`, renderer WebGL (bila dapat dibaca), dan `prefers-reduced-motion`, lalu diserahkan ke gubernur. Ponsel tidak pernah memakai chromatic aberration.

### 5.4 Data nyata, simulasi, dan ilustrasi (K5)
Setiap elemen scene punya **sumber data tertulis**, dan label status selalu terlihat di sudut scene: `DATA NYATA · SIGNET`, `SIMULASI`, atau `ILUSTRASI`.

| Elemen | Sumber | Status |
|---|---|---|
| Rantai blok (tinggi, hash, jumlah tx, waktu) | backend → explorer jaringan uji (endpoint baru baca-saja `/api/blocks/recent`) atau node regtest | nyata bila tersedia |
| Awan mempool (jumlah, fee rate) | `/api/fees` (blok proyeksi, sudah ada) | nyata |
| Paket transaksi (nilai, vsize, fee rate) | endpoint baru baca-saja `/api/mempool/recent` | nyata bila tersedia |
| Lokasi node di peta | **tidak ada sumber nyata** untuk lokasi node signet/testnet4 di sistem ini | **ilustrasi**: posisi ditulis "posisi ilustratif" |
| Simulasi mining, fork, serangan, Monte Carlo | dihitung di browser | simulasi |

Saya tidak akan menempatkan node seolah-olah itu lokasi node sungguhan. Peta adalah konteks "jaringan global"; yang nyata adalah blok, mempool, dan transaksinya. Bila backend tidak terjangkau, scene beralih ke `SIMULASI` dengan data contoh yang **ditandai**, bukan angka acak tanpa label.

### 5.5 Keamanan lapisan visual
- **Kunci dan seed tidak pernah masuk ke `src/three/`**: tes penjaga baru melarang modul di `src/three/` dan `src/modules/*/` (bagian 3D) mengimpor `bip32`, `bip39`, `wallet`, `psbt`, `extkeys`, `core/ec`, dan widget berkunci. Visual Modul 2 (pipa entropi → seed) di canvas hanya memperlihatkan **struktur dan panjang** (128 bit, 11 bit per kata, 512 bit seed); nilainya ada di DOM, tertutup blur sampai tombol "Tampilkan" diklik, dengan peringatan `HANYA UNTUK TESTNET` berwarna `--warning`.
- Judul tab, URL/hash, dan metadata tidak pernah memuat nilai kunci (diuji).
- Pengaturan visual disimpan di `src/settings/store.ts` dengan try/catch; tes penjaga `localStorage` diperluas menjadi tepat dua berkas (progres dan pengaturan), dan pengaturan tidak boleh memuat konsep kunci.
- **CSP** (berkas build, lewat meta tag dan header backend bila backend menyajikan frontend): `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'none'`. Konsekuensi: gaya dinamis hanya lewat CSSOM (`el.style.x = …`), bukan atribut `style`. Mode dev Vite butuh CSP lebih longgar (HMR), dan itu dicatat terpisah.
- Badge `TESTNET · TANPA UANG SUNGGUHAN` ada di header dan tidak bisa disembunyikan oleh pengaturan apa pun (diuji).
- Modal konfirmasi siaran: fokus penuh, scene diredupkan (`--scrim`), ringkasan jaringan/penerima/jumlah/fee/total, dua langkah (centang + ketik kata, gerbang yang sudah ada tetap dipakai). Tidak ada siaran otomatis.

---

## 6. Struktur folder yang diusulkan
```
frontend/
  tools/geo-points.ts          # Natural Earth → titik (build)
  tools/tokens.ts              # tokens.ts → tokens.css (build)
  src/
    design/                    # tokens.ts (sumber), tokens.css (hasil), motion.ts, contrast.test.ts
    settings/                  # store.ts (localStorage + try/catch), quality.ts (deteksi + gubernur), reducedMotion.ts
    three/
      engine/                  # renderer, SceneDirector, Room, loop on-demand, visibility, dispose helpers
      objects/                 # blockCube, nodeCube, arc, packet, coin, mapPoints, floorGrid
      materials/  shaders/     # glass, emissive core, pulse line (GLSL dalam repo)
      post/                    # bloom selektif, vignette, grain, CA
      data/                    # pemetaan data → visual (murni, diuji unit)
      fallback/                # ilustrasi SVG 2D per ruang
    components/                # Panel, HudFrame, Button, Modal, Tabs, DataCard, Callout, TimeRail, Badge, CommandPalette
    modules/<m1..m4>/<level>/  # ruang 3D + deskripsi teks + tabel data setara
    core/  net/  content/  progress/   # tetap seperti sekarang
    ui/                        # widget lama; dipindah bertahap ke components/ dan modules/
```
Setiap objek 3D mengekspor `dispose()` yang membersihkan geometry, material, dan texture.

---

## 7. Halaman dan "4D"

- **Landing:** scene Network Core penuh layar, judul, satu kalimat tujuan, tombol "Mulai Belajar" dan "Lihat Peta Modul". Gulir = kamera bergerak: angkasa → peta titik → busur jaringan → rantai blok (rel waktu dari genesis ke blok terbaru) → empat stasiun modul.
- **Peta modul:** empat stasiun di orbit; cincin progres terisi per syarat lulus (data dari progres lokal); level terkunci redup + gembok + tooltip cara membukanya.
- **Ruang modul:** tiga zona (Materi kiri, Visual tengah, Data kanan). Di bawah 768px menjadi tab **Materi / Visual / Data** dengan ARIA tabs.
- **Transisi ruang:** spline kamera 1,5 detik (`--ease-inout`); reduced-motion → fade.
- **HUD:** koordinat kamera, tinggi blok jaringan uji, status koneksi; FPS hanya di mode pengembang; Ctrl+K command palette.
- **Waktu sebagai dimensi:** blok baru (data nyata) menambah kubus; mempool → blok saat terkonfirmasi; scroll menggerakkan rel waktu.

Visual per level mengikuti bagian 7 spesifikasi Anda. Catatan urutan: Modul 1 Mahir/Expert dan seluruh Modul 4 **belum punya konten fungsional**, jadi visualnya dibuat setelah atau bersamaan dengan kontennya.

---

## 8. Anggaran performa dan cara mengukurnya

| Metrik | Target | Cara ukur |
|---|---|---|
| FPS desktop menengah | 60 (Tinggi) | penghitung frame bawaan mode pengembang + Playwright `requestAnimationFrame` sampling |
| FPS GPU terintegrasi | ≥ 45 (Sedang) | **mesin Anda** sebagai sampel nyata; kelas lain tidak bisa saya verifikasi |
| FPS ponsel menengah | ≥ 30 (Rendah) | emulasi Chromium hanya perkiraan; **perlu perangkat nyata (Anda)** |
| LCP / INP / CLS | < 2,5 s / < 200 ms / < 0,1 | Lighthouse (Playwright Chromium lokal) |
| JS awal | < 250 KB gzip | laporan build Vite. Tahap 5 bagian 15 (5 Des 2026): **34 KB gzip** + 6 KB bersama; halaman level 203 KB, widget 96 KB, dan three.js 193 KB dimuat malas (sebelumnya 348 KB gzip dalam satu berkas, melewati anggaran) |
| Draw call | < 150/frame | `renderer.info.render.calls` dicatat di tes |
| Kebocoran | stabil setelah 20× pindah ruang | `renderer.info.memory` (geometri/tekstur) kembali ke awal; heap JS lewat `performance.memory` (hanya Chromium, perkiraan) |

Teknik: instancing (titik peta, partikel, kubus rantai), frustum culling, LOD sederhana (rantai jauh = instance tanpa transmission), render sesuai kebutuhan, `dpr` ≤ 2, berhenti saat tab tidak aktif.

---

## 9. Aksesibilitas dan fallback
- Semua konten belajar tetap teks HTML; canvas `aria-hidden="true"`, dengan **deskripsi teks** dan **tabel data setara** untuk setiap scene.
- Objek 3D penting punya padanan tombol DOM (fokus Tab) yang memicu pilih/sorot objek; outline fokus cyan 2px.
- `prefers-reduced-motion` dan pengaturan "Dikurangi" dihormati (bagian 2.4). Tidak ada kedipan > 3 kali per detik: denyut paling cepat 1 Hz.
- Status tidak hanya warna: selalu ikon + teks (✔ lulus, ✘ gagal, ⚠ peringatan).
- **Mode 2D penuh:** tanpa WebGL atau bila dipilih "Mati", ruang memakai ilustrasi SVG statis dan semua widget/fungsi tetap berjalan (diuji dengan WebGL dimatikan).
- Target sentuh ≥ 44px; tidak ada scroll horizontal di 360/768/1024/1440/1920.

---

## 10. Pengujian per tahap
- Unit (Vitest): token dan kontras, pengaturan kualitas dan gubernur, pemetaan data → visual, tes penjaga keamanan baru.
- Playwright: screenshot setiap halaman di 3 ukuran dan mode reduced-motion; axe-core; uji WebGL mati; uji kebocoran 20×.
- Lighthouse: skor performa/aksesibilitas dilaporkan apa adanya.
- **Batas verifikasi yang jujur:** saya hanya punya mesin ini (dan Chromium dari Playwright). FPS di GPU lain dan ponsel nyata tidak bisa saya buktikan; saya akan menandainya "belum diverifikasi di perangkat nyata".

## 11. Risiko
1. **Cakupan besar.** Tiap level butuh ruang 3D sendiri. Usulan: buat 6–8 objek dasar yang dipakai ulang (kubus, koin, busur, partikel, pohon, kurva, glif), lalu tiap level menyusunnya.
2. **Keterbacaan vs efek.** Aturan: tidak ada glow kuat di belakang teks, panel teks selalu di atas scene, dan "Mode baca" tersedia.
3. **Endpoint data nyata baru** (`/api/blocks/recent`, `/api/mempool/recent`) menambah beban ke explorer pihak ketiga; tetap baca-saja, dengan cache dan batas laju yang sudah ada.
4. **Mengganti tema terang** (K6) mengubah tampilan yang sudah Anda kenal; tema terang bisa dipertahankan bila Anda mau, dengan biaya pemeliharaan dua tema untuk efek 3D.

## 12. Tahap berikutnya setelah persetujuan
Tahap 2: landing dengan Network Core, pengaturan kualitas, fallback 2D, dan reduced-motion, plus laporan FPS (mesin ini) dan ukuran bundle. Lalu berhenti untuk persetujuan Anda.

---

## Sumber (dicek 20 Nov 2026)
- Rilis three.js r183–r186: [cinevva r183](https://app.cinevva.com/id/news/2026-03-18-threejs-r183-render-pipeline), [cgworld r186](https://cgworld.jp/flashnews/01-202610-Threejs-r186.html), [utsubo 2026](https://www.utsubo.com/blog/threejs-2026-what-changed)
- R3F dan React 19: [R3F v9 migration guide](https://r3f.docs.pmnd.rs/tutorials/v9-migration-guide), [R3F installation](https://r3f.docs.pmnd.rs/getting-started/installation)
- postprocessing (pmndrs): [GitHub](https://github.com/pmndrs/postprocessing), [manual](https://pmndrs.github.io/postprocessing/manual)
- Lisensi GSAP: [gsap.com standard license](https://gsap.com/community/standard-license/), [Webflow: GSAP gratis](https://webflow.com/blog/gsap-becomes-free)
- Lisensi lightweight-charts: [npm](https://www.npmjs.com/package/lightweight-charts)
- Natural Earth: [About / terms](https://www.naturalearthdata.com/about/)
