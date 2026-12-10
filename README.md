<div align="center">

# Bitcoin Academy

**Pahami Bitcoin dari dalam jaringannya.**
Aplikasi web interaktif untuk belajar Bitcoin dari Pemula sampai Expert. Setiap visual 3D dibangun dari data atau hitungan yang bisa Anda periksa sendiri, dan semuanya hanya di jaringan uji.

[![CI](https://github.com/Rangggase/bitcoin-academY/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Rangggase/bitcoin-academY/actions/workflows/ci.yml)
[![Lisensi: MIT](https://img.shields.io/badge/lisensi-MIT-blue.svg)](LICENSE)
[![Hanya jaringan uji](https://img.shields.io/badge/jaringan-signet%20%C2%B7%20testnet4%20%C2%B7%20regtest-f7931a)](docs/jaringan-uji.md)
[![TypeScript](https://img.shields.io/badge/TypeScript-Vite-3178c6)](frontend)
[![Python](https://img.shields.io/badge/Python-FastAPI-009688)](backend)

<sub><b>In English:</b> an Indonesian-language web app that teaches Bitcoin from beginner to expert across 4 modules × 4 levels, with interactive 3D scenes built from real calculations. Test networks only: keys never leave the browser tab, broadcasting is disabled by default, and nothing here is investment advice.</sub>

</div>

![Beranda Bitcoin Academy: globe jaringan 3D dengan node dan paket transaksi berlabel SIMULASI](docs/screenshots/readme/landing.jpg)

> [!IMPORTANT]
> Ini alat belajar dan portofolio: **bukan** dompet dana sungguhan dan **bukan** saran investasi. Dompet, alamat, dan transaksi hanya berlaku di jaringan uji (bawaan **signet**). Satu-satunya data jaringan utama adalah statistik publik yang dibaca saja di Modul 4.

## Daftar isi
- [Prinsip](#prinsip)
- [Kurikulum](#kurikulum)
- [Tampilan](#tampilan)
- [Fitur](#fitur)
- [Arsitektur](#arsitektur)
- [Mulai cepat](#mulai-cepat)
- [Pengujian](#pengujian)
- [Struktur repositori](#struktur-repositori)
- [Status dan batas verifikasi](#status-dan-batas-verifikasi)
- [Dokumentasi](#dokumentasi)
- [Lisensi](#lisensi)

## Prinsip
- **Transparan.** Setiap proses punya panel *Lihat di balik layar* yang menampilkan nilai antara, hex, dan hash yang sebenarnya.
- **Bertahap.** Empat level per modul: Pemula, Menengah, Mahir, Expert. Level berikutnya terbuka setelah latihan, checklist *Saya sudah bisa menjelaskan…*, dan kuis (≥ 70%) di level sebelumnya selesai.
- **Progres lokal.** Progres disimpan di `localStorage` browser. Tanpa akun.
- **Hanya jaringan uji.** Kunci dan seed hanya ada di memori tab browser: tidak dikirim ke server, tidak masuk URL, tidak ditulis ke log atau penyimpanan.
- **Jujur soal data.** Semua yang bukan data sungguhan diberi label **SIMULASI** atau **ILUSTRASI** di layar.

## Kurikulum

| Modul | Pemula | Menengah | Mahir | Expert |
|---|---|---|---|---|
| **1 · Edukasi dan pemahaman dasar** | Konsep dasar Bitcoin | Proof of work, Merkle tree, rantai blok | Konsensus dan jaringan | Model keamanan dan batas desain |
| **2 · Dompet dan kriptografi** | Seed phrase, kunci, alamat | Dompet hierarkis (BIP32/44/49/84/86), xpub, watch-only | Kurva secp256k1, ECDSA, nonce, encoding alamat | Multisig, PSBT, Schnorr, Taproot, output descriptor |
| **3 · Simulasi transaksi di jaringan uji** | UTXO, saldo, memeriksa alamat | Membuat, menandatangani, menyiarkan transaksi | Ukuran, fee, coin selection, RBF/CPFP | PSBT, sighash BIP143, multisig, node regtest |
| **4 · Pemantauan harga dan simulasi DCA** | Membaca harga, menghitung DCA | Pipeline data, Rupiah, DCA vs lump sum | Metrik risiko, korelasi, backtest yang jujur | Monte Carlo, sensitivitas, overfitting, data on-chain |

Ditambah **Capstone "Perjalanan Sebuah Koin"** (`#/capstone`), yang terbuka setelah Modul 2 Menengah dan Modul 3 Menengah: dari entropi sampai bukti Merkle sebuah transaksi di signet, diverifikasi ulang di browser. Modul 4 selalu berlabel *simulasi edukatif, bukan saran investasi*.

## Tampilan

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/readme/peta-modul.jpg" alt="Peta modul 3D: empat stasiun modul di orbit dengan cincin progres"><br><sub><b>Peta modul.</b> Empat stasiun di orbit; cincin terbagi empat menandai level yang selesai.</sub></td>
    <td width="50%"><img src="docs/screenshots/readme/m1-pemula-rantai-blok.jpg" alt="Modul 1 Pemula: rantai empat blok 3D dengan tabel hash di panel Data"><br><sub><b>Modul 1 · Pemula.</b> Ubah data satu blok dan lihat seluruh rantai di belakangnya menjadi tidak valid.</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/readme/m2-mahir-kurva-eliptik.jpg" alt="Modul 2 Mahir: penjumlahan titik pada kurva eliptik mainan mod 17"><br><sub><b>Modul 2 · Mahir.</b> Penjumlahan titik langkah demi langkah di kurva mainan mod 17 (berlabel ILUSTRASI).</sub></td>
    <td width="50%"><img src="docs/screenshots/readme/m3-mahir-mempool.jpg" alt="Modul 3 Mahir: simulasi mempool dengan transaksi per fee rate dan proyeksi blok"><br><sub><b>Modul 3 · Mahir.</b> SIMULASI mempool: fee rate menentukan blok mana yang memuat transaksi Anda.</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/readme/m4-expert-monte-carlo.jpg" alt="Modul 4 Expert: grafik kipas Monte Carlo dan ratusan jalur 3D"><br><sub><b>Modul 4 · Expert.</b> Monte Carlo dari return historis publik, dengan pita persentil. Simulasi edukatif.</sub></td>
    <td width="50%"><p align="center"><img src="docs/screenshots/readme/ponsel-m2-pemula.jpg" alt="Modul 2 Pemula di ponsel: tab Materi, Visual, Data dan pipa entropi 3D" width="58%"></p><sub><b>Ponsel.</b> Tab Materi / Visual / Data; tahap rahasia hanya diperlihatkan bentuknya, tanpa nilai.</sub></td>
  </tr>
</table>

<sub>Screenshot dibuat ulang dengan `frontend/tools/screenshots-readme.mjs` dari build produksi.</sub>

## Fitur
- **16 ruang 3D, satu per level,** di satu canvas bersama dengan penerbangan kamera antarruang. three.js dimuat malas sehingga bundle awal tetap kecil, dan setiap ruang punya fallback 2D.
- **Kriptografi yang bisa ditelusuri.** ECDSA dan Schnorr ditulis dengan BigInt khusus untuk belajar, sehingga setiap langkah bisa diperlihatkan. Hasilnya dicocokkan dengan `@noble/curves` dan vektor resmi BIP di tes. Implementasi ini bukan konstan-waktu, salah satu alasan aplikasi ini hanya untuk jaringan uji. Hash, HMAC, operasi titik BIP32, dan encoding memakai pustaka teraudit `@noble/*` dan `@scure/base`; SHA-256 dicek dengan vektor FIPS 180-4.
- **Siaran berlapis pengaman.** Backend menolak siaran kecuali `ACADEMY_ALLOW_BROADCAST=1`. Di UI, siaran butuh centang konfirmasi dan mengetik `SIARKAN`.
- **Data harga publik tanpa memanggil pihak ketiga dari browser.** Backend mengambil dan meng-cache harga (CoinGecko dan mempool.space saling cadangan), kurs, dan statistik penambangan. Browser hanya berbicara ke `/api` sendiri (CSP `connect-src 'self'`).
- **Ringan di perangkat lemah.** Kualitas Otomatis menyesuaikan resolusi. Render turun ke 30 FPS lalu berhenti saat diam atau saat Anda mengetik. Kriptografi berat dan Monte Carlo berjalan di Web Worker.
- **Aksesibel.** Teruji axe di semua level, navigasi papan ketik, fokus terlihat, dua tema kontras, mode gerak dikurangi, dan mode baca (panel padat tanpa blur dan glow).
- **Glosarium, pencarian (`Ctrl K`), halaman Keamanan,** dan katalog komponen design system (`#/katalog`).

## Arsitektur

```mermaid
flowchart LR
  subgraph browser["Browser · frontend/"]
    ui["UI, materi, kuis<br/>TypeScript + Vite"]
    keys["Kunci dan seed<br/>hanya di memori tab"]
    scene["Scene 3D three.js<br/>dimuat malas, fallback 2D"]
  end
  subgraph api["Backend lokal · backend/ · FastAPI"]
    proxy["/api: proxy explorer, cache,<br/>histori harga, siaran tx bertanda tangan"]
  end
  ui -->|"/api saja (CSP)"| proxy
  proxy --> explorer["mempool.space<br/>signet · testnet4"]
  proxy --> prices["CoinGecko · mempool.space<br/>harga publik, baca-saja"]
  proxy --> fx["Frankfurter<br/>kurs ECB · emas NBP"]
  proxy -.->|opsional| regtest["Bitcoin Core regtest"]
```

- **`frontend/`**: TypeScript + Vite, tanpa framework UI. Semua operasi kunci privat dan seed dijalankan di sini.
- **`backend/`**: FastAPI. Hanya proxy explorer, cache, histori harga, dan meneruskan transaksi yang **sudah ditandatangani** di browser. Tidak ada endpoint yang menerima kunci (dijaga tes).
- **Jaringan uji tidak ditulis di kode.** Daftar dan URL ada di `backend/config/networks.json`: bawaan **signet**, alternatif testnet4, lokal regtest; ganti dengan `ACADEMY_NETWORK`. Mainnet dan testnet3 ditolak untuk dompet, alamat, dan transaksi. Alasan dan hasil pemeriksaan: [`docs/jaringan-uji.md`](docs/jaringan-uji.md).
- **Data Modul 4** (rincian di [`docs/modul4.md`](docs/modul4.md)):
  - `GET /api/price/history?range=1y|3y|5y|max`, `/api/price/latest`, dan `/api/price/pipeline`;
  - `GET /api/fx/history` untuk kurs USD/IDR referensi ECB;
  - `GET /api/market/gold` untuk harga emas NBP sebagai pembanding korelasi;
  - `GET /api/onchain/mining` untuk hashrate, difficulty, dan fee jaringan utama (baca-saja).

  Histori disimpan di SQLite `backend/data/prices.sqlite`. Berkas ini diabaikan git; lokasinya bisa diganti dengan `ACADEMY_PRICE_DB`.

<details>
<summary><b>Teknologi dan versi</b></summary>

| Bagian | Pustaka | Lisensi |
|---|---|---|
| Bahasa dan build | TypeScript 7, Vite 8 | Apache-2.0, MIT |
| 3D | three.js 0.187, postprocessing 6.39 | MIT, Zlib |
| Kriptografi | @noble/curves 2.4, @noble/hashes 2.4, @scure/base 2.4 | MIT |
| Grafik 2D | d3-array, d3-scale, d3-shape (versi disematkan) | ISC |
| Ikon dan peta | lucide, world-atlas, topojson-client | ISC |
| Font | Inter, Space Grotesk, JetBrains Mono (via @fontsource) | SIL OFL 1.1 |
| Backend | Python 3.13, FastAPI, Uvicorn, httpx | MIT, BSD-3-Clause, BSD-3-Clause |
| Pengujian | Vitest, pytest, Playwright (Chromium), axe-core | MIT, MIT, Apache-2.0, MPL-2.0 |

Versi persis ada di `frontend/package-lock.json` dan `backend/requirements*.txt`.
</details>

## Mulai cepat
Prasyarat: Node.js 22.12 atau lebih baru (diuji dengan 24) dan Python 3.11 atau lebih baru (diuji dengan 3.13). Proyek ini tidak memasang apa pun secara global. Panduan lengkap, termasuk membuka dari HP lewat Wi-Fi/USB dan menjalankan dari VS Code, WebStorm, atau PyCharm, ada di [`docs/menjalankan.md`](docs/menjalankan.md).

```powershell
git clone https://github.com/Rangggase/bitcoin-academY.git
cd bitcoin-academY
```

**1. Backend** (port 8010, karena 8000 sering sudah dipakai aplikasi lain):
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8010
```

**2. Frontend** (terminal kedua, dari folder root repo):
```powershell
cd frontend
npm.cmd ci               # pakai npm.cmd bila npm.ps1 diblokir execution policy
$env:ACADEMY_API = "http://127.0.0.1:8010"; npm.cmd run dev
```
Buka <http://127.0.0.1:5173>. Permintaan `/api` diteruskan ke backend 8010.

<details>
<summary>Perintah lain</summary>

```powershell
npm.cmd test             # tes unit frontend (Vitest)
npm.cmd run build        # cek tipe + build produksi
npm.cmd run content-meta # wajib setelah mengubah judul/latihan/checklist level (membuat ulang src/content/meta.ts)
.\.venv\Scripts\python.exe -m pytest -q   # tes backend (di folder backend)
```
Di Linux atau macOS, ganti `npm.cmd` dengan `npm` dan `.\.venv\Scripts\python.exe` dengan `.venv/bin/python`.
</details>

## Pengujian

| Lapisan | Alat | Cakupan | Di CI |
|---|---|---|---|
| Unit frontend | Vitest | 763 tes di 64 berkas: kriptografi (vektor resmi), konten, kuis, penguncian, aturan keamanan kode | ✅ |
| Tipe + build | `tsc`, Vite | seluruh frontend, build produksi | ✅ |
| Backend | pytest | 131 tes; panggilan ke layanan luar memakai tiruan | ✅ |
| Antarmuka | Playwright (Chromium) | 28 skrip `frontend/tools/check-*.mjs`: desktop dan emulasi ponsel, tanpa luapan horizontal, label 3D tidak bertumpuk, tidak ada siaran tak sengaja, kebocoran memori | lokal |
| Aksesibilitas | axe-core | 16 dari 16 level, lewat `check-all-levels.mjs` | lokal |

Uji antarmuka butuh GPU dan tiga server lokal, sehingga dijalankan di mesin pengembang lewat satu perintah (sekitar 30 menit):
```powershell
$env:PLAYWRIGHT_BROWSERS_PATH = "0"; node frontend/tools/run-checks.mjs
```
Cara menyiapkan servernya ada di [`docs/status-proyek.md`](docs/status-proyek.md).

## Struktur repositori
```text
bitcoin-academy/
├── frontend/
│   ├── src/
│   │   ├── core/        # kriptografi, transaksi, simulasi (tanpa DOM, tanpa jaringan)
│   │   ├── content/     # materi, latihan, kuis 16 level
│   │   ├── three/       # mesin scene 3D dan ruang tiap level
│   │   ├── modules/     # halaman level dan visualnya
│   │   ├── ui/          # widget interaktif
│   │   ├── net/         # klien /api
│   │   └── guard.test.ts  # aturan keamanan kode (mis. berkas kunci tidak mengimpor modul jaringan)
│   └── tools/           # uji Playwright, audit, screenshot
├── backend/
│   ├── app/             # FastAPI: explorer, harga, on-chain, siaran, node regtest
│   ├── config/          # networks.json (daftar jaringan uji)
│   └── tests/
└── docs/                # rancangan, laporan per tahap, panduan
```

## Status dan batas verifikasi
Semua 16 level dan Capstone selesai, termasuk lapisan visual 3D (laporan tahap 2–5 di `docs/`).

- **Sudah diuji:** logika progres dan penguncian, penilaian kuis, validasi konten, kriptografi dengan vektor resmi, konfigurasi jaringan backend, dan antarmuka di build produksi (lihat [Pengujian](#pengujian)). Bacaan explorer untuk bukti blok Capstone sudah dicek baca-saja ke signet (3 Des 2026).
- **Belum diverifikasi:**
  - faucet dan penyiaran sungguhan dari aplikasi ini (tindakan pemilik sendiri);
  - Bitcoin Core lokal;
  - pembaca layar sungguhan (yang sudah: axe, landmark, label, fokus, kontras);
  - Firefox dan Safari;
  - FPS di HP sungguhan. Tampilan 3D sudah dibuka di HP lewat Wi-Fi (9 Des 2026) dan dinilai lancar.

## Dokumentasi
| Dokumen | Isi |
|---|---|
| [`docs/status-proyek.md`](docs/status-proyek.md) | Ringkasan serah terima: prinsip keamanan, cara menjalankan semua uji, metrik |
| [`docs/menjalankan.md`](docs/menjalankan.md) | Panduan menjalankan, termasuk dari HP dan IDE |
| [`docs/modul1.md`](docs/modul1.md) … [`docs/modul4.md`](docs/modul4.md) | Catatan tiap modul |
| [`docs/capstone.md`](docs/capstone.md) | Capstone "Perjalanan Sebuah Koin" |
| [`docs/jaringan-uji.md`](docs/jaringan-uji.md) | Pilihan jaringan uji dan alasannya |
| [`docs/regtest-windows.md`](docs/regtest-windows.md) | Node regtest opsional di Windows |
| [`docs/design-spec.md`](docs/design-spec.md) | Rancangan lapisan visual 3D |
| [`docs/tahap2-prototipe-hero.md`](docs/tahap2-prototipe-hero.md) … [`docs/tahap5-visual-level.md`](docs/tahap5-visual-level.md) | Laporan pembangunan visual per tahap |
| [`CATATAN.md`](CATATAN.md) | Catatan keputusan dan pemeriksaan |

Ingin berkontribusi? Baca [`CONTRIBUTING.md`](CONTRIBUTING.md). Menemukan masalah keamanan? Lihat [`SECURITY.md`](SECURITY.md).

## Lisensi
[MIT](LICENSE). Pustaka dan font pihak ketiga tetap di bawah lisensinya masing-masing (lihat *Teknologi dan versi*). Proyek ini alat belajar untuk jaringan uji: bukan dompet dana sungguhan dan bukan saran investasi.
