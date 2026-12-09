# Bitcoin Academy

Aplikasi web belajar Bitcoin dari Pemula sampai Expert, dengan fokus pada **memahami proses di balik layar**. Alat belajar dan portofolio; **bukan** dompet dana sungguhan dan **bukan** alat investasi.

## Prinsip
- **Transparan:** tiap proses punya panel “Lihat di balik layar” (nilai antara, hex, hash).
- **Bertahap:** 4 level per modul (Pemula, Menengah, Mahir, Expert). Level berikutnya terbuka setelah latihan, checklist “Saya sudah bisa menjelaskan…”, dan kuis (≥ 70%) pada level sebelumnya selesai.
- **Progres lokal:** disimpan di `localStorage` browser. Tanpa akun, tanpa server.
- **Hanya jaringan uji.** Kunci/seed hanya di memori tab browser: tidak dikirim ke server, tidak di URL, tidak di log.

## Arsitektur
- `frontend\` — TypeScript + Vite (tanpa framework). Seluruh operasi kunci privat dan seed akan dijalankan di sini.
- `backend\` — FastAPI. Hanya proxy explorer, cache, histori harga, dan meneruskan transaksi yang **sudah ditandatangani** di browser. Tidak ada endpoint yang menerima kunci (dijaga tes).
- Harga (Modul 4): `GET /api/price/history?range=1y|3y|5y|max` di backend, dari CoinGecko dan mempool.space (saling cadangan, dengan cache dan penanganan rate limit). Browser tidak memanggil API pihak ketiga. Menengah menambah `GET /api/fx/history` (kurs USD/IDR referensi ECB lewat Frankfurter), `GET /api/price/latest` (penyegaran otomatis), dan `GET /api/price/pipeline`; Mahir menambah `GET /api/market/gold` (harga emas harian NBP lewat Frankfurter, pembanding korelasi); Expert menambah `GET /api/onchain/mining` (statistik penambangan publik jaringan utama dari mempool.space: hashrate, difficulty, fee; baca-saja), dengan histori di SQLite `backend\data\prices.sqlite` (diabaikan git; ganti lokasi dengan `ACADEMY_PRICE_DB`). Grafik memakai d3-array/d3-scale/d3-shape (ISC) dengan versi disematkan. Rincian: `docs\modul4.md`. **Simulasi edukatif, bukan saran investasi.**
- Jaringan uji tidak ditetapkan di kode: daftar dan URL ada di `backend\config\networks.json`; bawaan **signet** (alternatif testnet4, lokal regtest), bisa diganti dengan `ACADEMY_NETWORK`. Mainnet dan testnet3 ditolak untuk dompet, alamat, dan transaksi; satu-satunya data jaringan utama adalah statistik publik baca-saja di Modul 4 (harga dan, di Expert, hashrate/difficulty/fee). Alasan dan hasil pemeriksaan: `docs\jaringan-uji.md`.
- Kode referensi lama: `..\bitcoin-lab` (tidak diubah).

## Status
| Modul | Pemula | Menengah | Mahir | Expert |
|---|---|---|---|---|
| 1 Edukasi | ✅ | ✅ | ✅ | ✅ |
| 2 Dompet & kripto | ✅ | ✅ | ✅ | ✅ |
| 3 Simulasi transaksi | ✅ | ✅ | ✅ | ✅ |
| 4 Harga & DCA | ✅ (simulasi edukatif; grafik 2D + kartu DCA + koin 3D) | ✅ (simulasi edukatif; grafik 2D DCA vs lump sum + dua jalur cahaya 3D) | ✅ (simulasi edukatif; grafik 2D volatilitas/drawdown + permukaan volatilitas 3D dengan lembah drawdown) | ✅ (simulasi edukatif; grafik kipas 2D Monte Carlo + ratusan jalur 3D dengan pita persentil) |

**Capstone "Perjalanan Sebuah Koin"** (`#/capstone`, terbuka setelah Modul 2 Menengah dan Modul 3 Menengah): ✅ dibangun dan diuji dengan backend tiruan; endpoint baru `GET /api/tx/{txid}/proof` (header blok + cabang Merkle, diverifikasi ulang di browser) sudah dicek baca-saja ke signet. Faucet dan penyiaran sungguhan adalah tindakan Anda dan **belum** dijalankan. Rincian: `docs\capstone.md`.

Kerangka (navigasi level, penguncian level, kuis, checklist, glosarium, penyimpanan progres) sudah ada.

**Lapisan visual 3D/4D** (rancangan: `docs\design-spec.md`): tahap 2 selesai, yaitu landing "Network Core" dengan three.js (dimuat malas), pengaturan kualitas/gerakan/mode baca, fallback 2D, dan CSP ketat di build. Laporan dan metrik: `docs\tahap2-prototipe-hero.md`. Tahap 3 (design system + katalog komponen di `#/katalog`) selesai: `docs\tahap3-design-system.md`. Tahap 4 (peta modul 3D `#/peta`, ruang modul, satu canvas bersama dengan penerbangan kamera antar ruang) selesai: `docs\tahap4-peta-modul.md`. Tahap 5 bagian 1–22 (bagian 22 = lencana FPS mode pengembang di peta dan halaman level, regresi penuh lewat `frontend/tools/run-checks.mjs`, ringkasan serah terima `docs\status-proyek.md`; bagian 21d = perilaku hemat saat mengetik diuji di emulasi ponsel; bagian 21c = kualitas Otomatis tidak lagi turun saat mengetik, dikunci dengan `frontend/tools/check-typing-idle.mjs`; bagian 21b = scene langsung hemat 30 FPS begitu pengguna mengetik di kolom teks; bagian 21 = render 3D lebih ringan saat mengetik di widget Materi; bagian 20 = kriptografi widget Materi dipindah ke satu Web Worker bersama; bagian 19 = widget kripto diringankan: verifikasi tanda tangan lebih murah, kerja ganda dihapus; bagian 18 = tugas pembuatan scene 3D dipecah agar halaman level tetap responsif di ponsel; bagian 17 = uji kebocoran saat berinteraksi di dalam level, `frontend/tools/check-interact-leak.mjs`; bagian 16 = TBT level di ponsel diturunkan; bagian 15 = muat awal ponsel: halaman level, widget, dan konten dimuat malas; bagian 14 = audit lintas level: kinerja, aksesibilitas, data, `frontend/tools/audit-levels.mjs`; ruang level 3 zona; visual Modul 1 Pemula, Modul 2 Pemula, Modul 1 Menengah, Modul 2 Menengah, Modul 3 Pemula, Modul 3 Menengah + konfirmasi siaran fokus penuh, Modul 2 Mahir (kurva eliptik ilustrasi), Modul 2 Expert (brankas multisig + penggabungan kunci Taproot), Modul 3 Mahir (SIMULASI mempool → blok, RBF, CPFP), Modul 3 Expert (PSBT sebagai dokumen antar penanda tangan), Modul 1 Mahir (SIMULASI jaringan enam node, fork, reorg; garis waktu halving), Modul 1 Expert (SIMULASI jaringan jujur vs penyerang: double spend dan selfish mining), Modul 4 Pemula (grafik harga 2D utama, hasil DCA sebagai kartu angka, koin 3D yang terkumpul per periode), Modul 4 Menengah (grafik 2D DCA vs lump sum + dua jalur cahaya 3D sejajar di sumbu waktu yang sama), Modul 4 Mahir (grafik 2D volatilitas bergulir/drawdown + permukaan 3D volatilitas dengan sumbu waktu, periode, dan nilai; drawdown sebagai lembah), Modul 4 Expert (grafik kipas 2D Monte Carlo + ratusan jalur simulasi 3D yang menyebar dengan pita persentil lebih terang)) selesai: `docs\tahap5-visual-level.md`.

## Menjalankan (PowerShell)
Panduan lengkap, termasuk membuka dari HP lewat Wi-Fi/USB dan menjalankan dari VS Code, WebStorm, atau PyCharm: `docs\menjalankan.md`. Port 8000 sering sudah dipakai aplikasi lain; panduan itu memakai backend di 8010 dengan `ACADEMY_API`.

Prasyarat: Node.js dan Python sudah terpasang (tidak ada instalasi global oleh proyek ini).
```powershell
cd "D:\new another projecte\bitcoin-academy\frontend"
npm.cmd install          # pakai npm.cmd bila npm.ps1 diblokir execution policy
$env:ACADEMY_API = "http://127.0.0.1:8010"; npm.cmd run dev   # buka http://127.0.0.1:5173 (/api diteruskan ke backend 8010)
npm.cmd test             # tes frontend (Vitest)
npm.cmd run build        # typecheck + build
npm.cmd run content-meta # wajib setelah mengubah judul/latihan/checklist level (membuat ulang src/content/meta.ts)

cd "D:\new another projecte\bitcoin-academy\backend"
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install fastapi uvicorn httpx pytest
.\.venv\Scripts\python.exe -m pytest -q
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8010   # 8000 sering dipakai aplikasi lain
```

## Batas verifikasi
- **Sudah diuji:** logika progres/penguncian, penilaian kuis, validasi konten, SHA-256 dengan vektor FIPS 180-4, konfigurasi jaringan backend. Antarmuka diuji otomatis dengan Playwright (Chromium) di build produksi: 27 skrip `frontend\tools\check-*.mjs` (desktop dan emulasi ponsel, tanpa luapan horizontal) dan audit axe di 16/16 level. Ringkasan status dan cara menjalankan semua uji: `docs\status-proyek.md`.
- **Belum diverifikasi:** faucet dan penyiaran sungguhan dari aplikasi ini (tindakan Anda sendiri; backend menolak siaran kecuali `ACADEMY_ALLOW_BROADCAST=1`), dan Bitcoin Core lokal. Bacaan explorer untuk bukti blok Capstone sudah dicek baca-saja ke signet (3 Des 2026).
- Audit aksesibilitas dengan pembaca layar sungguhan belum dilakukan; yang sudah: audit otomatis axe, landmark, label, fokus terlihat, kontras dua tema.
- Tampilan 3D di HP sungguhan: pemilik proyek membukanya lewat Wi-Fi (9 Des 2026) dan menilainya lancar; FPS belum diukur di perangkat itu. Firefox dan Safari belum diuji.

Dokumen terkait: `CATATAN.md`, `docs\regtest-windows.md` (node regtest opsional).

## Lisensi
MIT, lihat `LICENSE`. Proyek ini alat belajar untuk jaringan uji: bukan dompet dana sungguhan dan bukan saran investasi.
