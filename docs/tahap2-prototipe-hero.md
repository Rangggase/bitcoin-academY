# Tahap 2: Prototipe hero "Network Core", laporan

Status: **selesai, menunggu persetujuan Anda** sebelum tahap 3 (design system + katalog komponen).
Tanggal: 20 Nov 2026. Keputusan dasar: `design-spec.md` (K1 Konsep B + glif C, K2 Three.js vanilla, K3–K8 sesuai usulan).

## Yang dibangun
- **Token desain** `frontend/src/design/tokens.ts` → `tokens.css` dihasilkan (`npm.cmd run tokens`), tes sinkron + **41 tes kontras WCAG** otomatis (semua lulus, termasuk bukti bahwa `--teal-dim` tidak layak untuk teks di atas glow).
- **Tema gelap baru** untuk seluruh aplikasi (variabel lama dipetakan ke token), font self-host (Inter, Space Grotesk, JetBrains Mono, OFL), header lengket dengan badge `TESTNET • TANPA UANG SUNGGUHAN` yang tidak bisa disembunyikan, bingkai HUD chamfer, panel kaca, **Mode baca**.
- **Pengaturan visual** (`src/settings/`): kualitas Otomatis/Tinggi/Sedang/Rendah/Mati, gerakan Normal/Dikurangi, bloom/grain/parallax, mode baca, FPS pengembang. Disimpan di localStorage dengan try/catch; nilai asing dibuang. **Gubernur kualitas** turun satu tingkat bila FPS di bawah target 2 detik (hanya mode Otomatis; tidak naik otomatis karena vsync membuat "ruang lebih" tidak terukur).
- **Scene Network Core** (`src/three/networkCore.ts`, dimuat malas): 19.057 titik daratan Natural Earth (dibuat saat build, `npm.cmd run geo`), node kubus kaca + inti emissive + cincin (**posisi ilustratif**, berlabel), busur dengan denyut cahaya (shader), paket transaksi **simulasi** (ukuran ~ nilai log-normal), rantai blok, lantai grid, debu, kabut, bloom/vignette/grain/CA sesuai kualitas.
- **Ciri khas terpilih:**
  - **B1 bidang pindai:** menggulir di bagian rantai menyapu kubus blok terbaru (clipping plane); di atas bidang terlihat 6 lapisan header dengan tebal sebanding byte (4/32/32/4/4/4 = 80).
  - **B2 callout:** garis tunjuk ke label **DOM** berisi nilai field sebenarnya; di ponsel menjadi penanda bernomor + daftar.
  - **B3 rel waktu:** navigasi bagian (Angkasa → Jaringan → Rantai blok → Peta modul) dengan penanda posisi gulir dan tanda per blok.
  - **C1 glif hash:** 32 jari-jari dari 32 byte hash blok (tes: deterministik, avalanche > 25 jari-jari berubah, menolak masukan non-hash).
- **Verifikasi blok di browser:** hash dihitung ulang dari 6 field header, PoW (hash ≤ target), dan tautan ke blok sebelumnya; diuji dengan blok mainnet #1 dan #2 (data publik, hanya di tes) dan rantai simulasi.
- **Backend** `GET /api/blocks/recent?network=` (baca-saja, Esplora `/blocks`, validasi tipe tiap field, 4 tes baru; total backend 97 tes).
- **Fallback 2D** (SVG statis, semua konten tetap ada) untuk kualitas Mati, tanpa WebGL, atau saat WebGL gagal; **gerakan dikurangi** (tanpa animasi berkelanjutan, kamera melompat per bagian, render hanya saat ada perubahan).
- **CSP ketat** di hasil build (meta tag): tanpa `unsafe-eval`/`unsafe-inline`; gaya dinamis lewat CSSOM (`dom.ts` diubah agar atribut `style` dipasang lewat `style.setProperty`).

## Metrik (terukur di mesin ini)
Perangkat: laptop dengan **Intel UHD Graphics (GPU terintegrasi)**, 4 inti logis. Chromium Playwright headless memakai GPU asli (ANGLE D3D11, terkonfirmasi dari string renderer). Viewport 1440×900, dpr 1. FPS bervariasi **±10 antar-run** (mesin dipakai proses lain); angka di bawah adalah rentang dari 5 run setelah optimasi.

| Kualitas | Hero | Jaringan | Rantai + pindai | Draw call / frame |
|---|---|---|---|---|
| Tinggi | 37–53 | 42–51 | 44–52 | 33–44 |
| Sedang | 53–60 | 51–60 | 40–46 | 30–44 |
| Rendah | 60 | 60 | 48–60 | 14–28 |

- Target spesifikasi untuk GPU terintegrasi (≥ 45 FPS di Sedang): **terpenuhi di hero dan jaringan; di bagian rantai kadang di bawah (40–46)**. Mode Otomatis memulai di Sedang pada GPU ini dan gubernur turun ke Rendah bila perlu.
- Draw call jauh di bawah anggaran 150.
- **Ukuran bundle (gzip):** JS awal **154,4 KB** + CSS 5,7 KB (anggaran < 250 KB). Chunk three.js `networkCore` **157,1 KB** dimuat malas. Data peta 76 KB dimuat malas. Font woff2 ±95 KB total (5 berkas).
- **Waktu tampil:** teks hero tampil sebelum scene (0,3–1,5 s di preview lokal), scene siap ±1,1–1,7 s.
- **Kebocoran:** 20× pindah halaman landing ↔ glosarium: heap JS stabil 38–42 MB, 0 galat WebGL, tetap 1 canvas; jumlah geometri renderer stabil (21 → 44–46 setelah rantai dibangun, tidak terus naik).
- **Aksesibilitas (axe-core 4.14):** 0 pelanggaran di 5 halaman (landing, modul, glosarium, keamanan, level) setelah 2 perbaikan (label progressbar, landmark banner). Catatan: axe tidak bisa menilai kontras teks di atas canvas; itu ditangani tes kontras token dan panel padat.
- **Layout:** tanpa luapan horizontal di 375, 768, 1440 px (diuji otomatis); target sentuh 44 px di perangkat sentuh.

Screenshot: `docs/screenshots/tahap2/` (1440/768/375 untuk hero dan rantai, gerakan dikurangi, mode 2D).
Alat ukur (pengembangan saja): `frontend/tools/measure-fps.mjs`, `frontend/tools/screenshots.mjs` (jalankan `npx.cmd vite preview`, lalu di PowerShell `$env:PLAYWRIGHT_BROWSERS_PATH="0"; node tools/measure-fps.mjs`).

## Temuan dan koreksi selama tahap ini
1. **Konversi warna ganda:** dengan three r187 + postprocessing 6.39, `outputColorSpace = SRGB` membuat konversi sRGB terjadi dua kali; latar `#07060B` tampil ±`#2E2A3A` (abu-abu). Dibuktikan dengan sampel piksel screenshot (Linear → 0 konversi, SRGB → 2 konversi). Perbaikan: keluaran linear + satu efek konversi sRGB eksplisit di akhir; latar kini terukur sesuai token.
2. **Vignette teknik ESKIL** mencampur ke abu-abu (1 − darkness) sehingga mencerahkan latar gelap; diganti teknik DEFAULT (multiplikatif).
3. **Canvas dipakai ulang setelah `forceContextLoss`** membuat penurunan kualitas otomatis gagal (`reading 'precision'`); kini setiap pembangunan ulang memakai canvas baru.
4. **Callout dibangun ulang tiap frame** memicu layout tiap frame (Rendah di bagian rantai ±50 → ±59 FPS setelah diperbaiki); kini hanya saat posisi/lapisan berubah.
5. **Tes penjaga lama** `localStorage` berisi karakter backspace literal (sisa heredoc) sehingga pola `\blocalStorage.get…` tidak pernah cocok. Diperbaiki; tes diperluas untuk pengaturan visual dan larangan impor kode kunci di `src/three|modules|design|settings|components`.
6. Explorer tak terjangkau → landing awalnya menunggu ±20 detik. Kini rantai **SIMULASI berlabel** tampil seketika dan diganti data nyata bila tersedia.

## Belum diverifikasi
- **Data blok nyata di landing:** explorer jaringan uji tidak terjangkau dari mesin ini hari ini (timeout dari backend, curl, dan PowerShell), jadi landing berjalan dalam mode SIMULASI saat diuji. Pemetaan field Esplora → header sudah dibuktikan dengan blok mainnet #1/#2 di tes, tetapi alur end-to-end dengan explorer belum dicoba hari ini.
- **Ponsel dan GPU lain:** hanya emulasi viewport (375/768) di Chromium desktop; FPS ponsel nyata dan desktop dengan GPU diskret belum diukur.
- **Browser lain:** hanya Chromium (Playwright dan panel browser aplikasi). Firefox/Safari belum.
- **Lighthouse (LCP/INP/CLS):** belum dijalankan; waktu tampil di atas adalah pengukuran Playwright sederhana. Direncanakan di tahap 3.
- **Objek 3D yang bisa dipilih dengan Tab:** belum; padanannya saat ini tombol rel waktu, daftar field, dan tabel data. Direncanakan bersama komponen tahap 3–4.
- Badge testnet di header aplikasi tetap terlihat di semua ukuran yang diuji, tetapi belum ada tes otomatis yang memastikan badge tidak bisa disembunyikan lewat pengaturan (pengaturan memang tidak punya opsi itu).
