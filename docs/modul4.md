# Modul 4 — Pemantauan harga dan simulasi DCA

> **Aturan keras modul ini:** tidak ada sinyal beli atau jual dan tidak ada rekomendasi investasi. Setiap halaman modul (ruang modul, halaman level, dan setiap widget) memuat catatan bahwa hasilnya **simulasi edukatif** atas data masa lalu. Teks catatan ada di satu tempat: `frontend/src/content/eduNote.ts`.

## Status level
- **Pemula, Menengah:** tersedia (konten + widget; visual 3D belum).
- **Mahir, Expert:** belum dibuat.

## Level Pemula
- **Bagian:** dari mana "harga Bitcoin" berasal (bursa, agregator; harga tidak ada di blockchain), alur data browser → backend → cache → API publik → cadangan, membaca fluktuasi (persentase, skala logaritmik, turun 50% butuh naik 100%), kalkulator DCA, dan batasan simulasi. 2 widget, 5 latihan, 5 checklist, kuis 8 soal, 5 sumber, 7 istilah glosarium baru.
- **Widget grafik harga** (`ui/priceWidgets.ts`, `ui/priceChart.ts`): rentang 1 tahun / 3 tahun / 5 tahun / semua (sejak 2010), skala logaritmik, slider pembaca harga per tanggal (juga lewat penunjuk di grafik), ringkasan (pertama, terakhir, terendah, tertinggi, perubahan), teks alternatif grafik yang merangkum angka yang sama, atribusi sumber dengan tautan, pemberitahuan bila sumber cadangan dipakai, data dipotong, atau data basi.
- **Kalkulator DCA:** masukan nominal (USD), interval (harian/mingguan/bulanan), tanggal mulai dan akhir. Keluaran: total investasi, jumlah BTC, nilai portofolio, persentase perubahan, jumlah pembelian, grafik nilai vs total disetor, tabel pembelian (di "Lihat di balik layar"). Bulanan memakai tanggal yang sama tiap bulan, dipotong ke akhir bulan (31 Jan → 29 Feb pada tahun kabisat). Bila tanggal beli tidak punya harga harian, dipakai harga terakhir yang tercatat dan kalkulator menyebut jarak terjauhnya. Penyederhanaan yang disebutkan di layar: tanpa biaya, spread, atau pajak.
- **Bila backend tidak terjangkau:** widget menampilkan pesan galat, tombol "Coba lagi", dan pilihan **data ILUSTRASI** (jalan acak geometrik deterministik). Data itu diberi label "DATA ILUSTRASI … BUKAN harga Bitcoin" di teks dan di teks alternatif grafik.

### Backend: `GET /api/price/history?range=1y|3y|5y|max` (`backend/app/prices.py`)
- **Sumber:**
  - CoinGecko `/api/v3/coins/bitcoin/market_chart?vs_currency=usd&days=365&interval=daily` (tanpa kunci; API publik hanya melayani 365 hari terakhir).
  - mempool.space `/api/v1/historical-price?currency=USD` (riwayat sejak 19 Juli 2010; data lama mingguan, harian sejak sekitar 24 Februari 2022).
- **Prioritas:** rentang 1y memakai CoinGecko, cadangannya mempool.space. Rentang lain memakai mempool.space, cadangannya CoinGecko (respons ditandai `truncated` karena hanya 365 hari).
- **Normalisasi:** satu harga per hari UTC (harga terakhir hari itu), harga ≤ 0 dibuang, dibulatkan 2 desimal.
- **Ketahanan:** cache TTL (10 menit untuk 1y, 1 jam untuk lainnya), percobaan ulang untuk 429/5xx dengan `Retry-After` (maks. 10 detik) dan timeout, batas ukuran respons 4 MB. Bila semua sumber gagal, dikembalikan data terakhir yang berhasil dengan tanda `stale`; bila belum pernah ada, 502/429/504. Rentang tak dikenal → 400.
- **Browser tidak pernah memanggil API pihak ketiga** (CSP `connect-src 'self'`); semua lewat backend lokal.

### Dependensi baru (frontend)
- `d3-array`, `d3-scale`, `d3-shape` (ISC) untuk grafik SVG, sesuai keputusan K4 di `design-spec.md`. Seluruh keluarga d3 diterbitkan ulang pada 3 Nov 2026; versi **disematkan** lewat `overrides` di `package.json` ke rilis lama yang sudah mapan (d3-array 3.2.4, d3-scale 4.0.2, d3-shape 3.2.0, d3-path 3.1.0, d3-time 3.1.0, d3-format 3.1.0, d3-interpolate 3.0.1, d3-time-format 4.1.0, d3-color 3.1.0, internmap 2.0.3).
- Grafik dibuat lewat `createElementNS` (tanpa `innerHTML`); warna lewat kelas CSS karena CSP melarang atribut `style`.

### Bukti kebenaran
- **Unit (`core/dca.test.ts`, 10 tes, data SINTETIS):**
  - Dihitung tangan: harga 100, 50, 200, 100 per minggu, beli 100 USD tiap minggu.
  - Hasil yang diharapkan dan didapat: total 400 USD, 4,5 koin, nilai 450 USD, +12,5%, rata-rata biaya 400/4,5 (rata-rata harmonik, bukan 112,5).
  - Juga diuji: jadwal harian/mingguan/bulanan, potong akhir bulan, jam diabaikan, pencarian harga terakhir, jarak data, tanggal sebelum data dilewati, deret grafik, dan validasi.
- **Backend (`tests/test_prices.py`, 10 tes, transport tiruan):** normalisasi kedua sumber, prioritas dan cadangan, `truncated`, semua gagal, JSON rusak/terlalu besar, cache endpoint, validasi rentang, data basi.
- **Browser (`tools/check-m4p.mjs`, 28/28, backend di-mock dengan data SINTETIS):**
  - Halaman: banner di ruang modul dan halaman level, level terbuka tanpa prasyarat.
  - Grafik: 365 titik, atribusi CoinGecko + tautan, teks alternatif, pembaca, skala log, rentang 3 tahun dengan sumber cadangan + data dipotong, rentang 5 tahun gagal (502) dengan pesan, data ILUSTRASI berlabel.
  - Kalkulator: kasus hitung tangan di browser (4 × 100 = 400 USD, 0,04500000 BTC, 450 USD, +12,50%), tabel 4 baris, catatan jarak 6 hari, potong akhir bulan, dan dua validasi.
  - Lainnya: data "max" diambil sekali (cache klien), axe, glosarium, tanpa galat konsol, **tanpa permintaan ke luar origin**, 375 px tanpa luapan, axe ponsel.
- **Verifikasi nyata (3 Des 2026, jaringan sungguhan, baca-saja):**
  - Backend: 1y → CoinGecko 365 titik; max → mempool.space 2.349 titik (19 Jul 2010 US$0,09 → 2 Des 2026 US$59.380).
  - Browser lewat backend: grafik dan DCA memuat data nyata tanpa galat konsol (screenshot `1440-m4p-live-max.jpg`).
  - Klaim di materi bahwa harga pernah turun lebih dari 70% beberapa kali dicek dari data ini: 2011 −88%, 2013–15 −84%, 2017–19 −79%, 2021–22 −76%.
- **Temuan koreksi:**
  - Banner wajib awalnya hanya ada di halaman level, karena ruang modul dirender oleh `modules/map/mapPages.ts`, bukan `modulePage`. Kini ditambahkan di sana juga, lewat teks bersama di `content/eduNote.ts` (lapisan visual tidak boleh mengimpor `*Widgets`).
  - Status grafik menyebut "titik harga harian" untuk rentang yang data lamanya mingguan. Teks diperbaiki.
  - Input tanggal belum bergaya seperti input lain, dan tombol rentang yang aktif tidak terlihat berbeda. Keduanya diperbaiki.

### Belum diverifikasi / keterbatasan
- Angka CoinGecko dan mempool.space bisa sedikit berbeda untuk hari yang sama (metode agregasi berbeda); aplikasi tidak merekonsiliasi keduanya.
- Kurs referensi ECB bukan kurs transaksi; harga Rupiah di bursa kripto lokal bisa berbeda (premi/diskon setempat).
- Single-flight dan cache hanya berlaku dalam satu proses backend; beberapa worker uvicorn masing-masing punya cache sendiri.
- Penulisan SQLite berjalan sinkron di dalam endpoint async (beberapa milidetik untuk ±6.500 baris); cukup untuk aplikasi belajar lokal.
- Batas laju CoinGecko publik tidak didokumentasikan pasti; diuji hanya dengan 429 tiruan.
- Pembaca layar belum diuji secara formal; baru teks alternatif, label, dan axe.
- Visual 3D untuk Modul 4 belum dibuat; halaman level tampil sebagai halaman materi biasa.

## Level Menengah
- **Bagian (7):**
  1. Pipeline data yang baik.
  2. Cache, rate limit, dan galat.
  3. Histori di SQLite.
  4. Penyegaran otomatis.
  5. Konversi ke Rupiah.
  6. DCA vs lump sum.
  7. Batasan dan kejujuran data.
- **Isi lain:** 4 widget, 6 latihan (satu dikerjakan sendiri, baca-saja), 6 checklist, kuis 10 soal, 8 sumber, 9 istilah glosarium baru. Terbuka setelah Pemula selesai.

### Pipeline backend (`backend/app/prices.py`, `backend/app/pricestore.py`)
- **Urutan tiap endpoint:**
  1. Cache dalam memori (TTL; umurnya dilaporkan).
  2. Single-flight: satu `asyncio.Lock` per kunci, jadi permintaan bersamaan hanya sekali ke sumber.
  3. Sumber utama, lalu cadangan (429/5xx dicoba ulang dengan `Retry-After`, maks. 10 detik).
  4. Normalisasi.
  5. UPSERT ke SQLite.
  6. Bila semua sumber gagal: data tersimpan dengan `stale: true`, `stale_reason`, dan `stored_at`.
  7. Bila tidak ada data tersimpan: 502/429/504.
- **Setiap langkah** dicatat di `fetch_log` (waktu, endpoint, hasil, sumber, durasi, keterangan), dipangkas ke 500 baris.
- **SQLite:** `backend/data/prices.sqlite` (diabaikan git; ganti dengan `ACADEMY_PRICE_DB`), mode WAL, pustaka standar `sqlite3`, kueri berparameter.
  - Tabel `series(kind, source, day, value, updated_at)` dengan kunci utama `(kind, source, day)`.
  - Tabel `ticks` (harga terkini per pengambilan ke sumber, maks. 5.000 baris).
  - Tabel `fetch_log`.
  - Isinya hanya data pasar publik.
- **Endpoint baru (semua GET, tanpa masukan pengguna selain rentang):**
  - `GET /api/fx/history?range=…`: kurs USD/IDR. Sumber utama Frankfurter v2 penyedia ECB (`/v2/providers/ecb/rates`, sejak 1999). Cadangan: kurs tersirat CoinGecko (BTC/IDR ÷ BTC/USD, 365 hari, ditandai). TTL 6 jam.
  - `GET /api/price/latest`: harga terkini USD dan Rupiah dari CoinGecko `simple/price`. Cadangan mempool.space `/api/v1/prices` (USD saja; Rupiah = USD × kurs tersimpan, ditandai). TTL 60 detik, sama dengan cache API publik CoinGecko menurut dokumentasinya.
  - `GET /api/price/pipeline`: isi cache beserta umurnya, statistik SQLite, 25 jejak terakhir, dan 120 harga tersimpan terakhir.
- **Keputusan sumber kurs:** Frankfurter v1 sudah usang (tetap tersedia). Dataset Bank Indonesia di Frankfurter baru mulai 2024, jadi dipakai kurs referensi ECB yang mencakup seluruh riwayat harga sejak 2010. ECB menyatakan kurs ini hanya untuk informasi; aplikasi menyebutkannya.

### Frontend
- **Inti murni** (`core/compare.ts`):
  - `convertSeries`: harga BTC × kurs terakhir yang diketahui pada hari itu; akhir pekan memakai kurs hari kerja terakhir.
  - `compareDcaLump`: uang yang sama; lump sum dibeli pada tanggal dan harga pembelian DCA pertama. Hasilnya: deret, selisih, porsi titik lump sum lebih tinggi, dan rugi di atas kertas terdalam untuk masing-masing.
- **Widget** (`ui/marketWidgets.ts`):
  - **Panel pipeline:** cache, SQLite, dan jejak dengan label hasil.
  - **Harga terkini:**
    - Penyegaran otomatis 60 detik, dengan dua waktu (sumber dan backend) serta status cache.
    - Saat gagal, backoff eksponensial 60 → 120 → 240 → 480 → 600 detik.
    - Dijeda saat tab tersembunyi (Page Visibility API), dan berhenti sendiri saat halaman ditinggalkan.
    - Grafik harga tersimpan dari SQLite (sumbu tidak mulai dari 0, dan ini disebutkan).
  - **Grafik kurs** dengan rentang, ringkasan arah Rupiah, dan perkiraan harga BTC dalam Rupiah.
  - **DCA vs lump sum** dalam USD atau Rupiah: tabel tujuh ukuran, tiga garis, catatan kurs, dan peringatan bahwa urutan bisa berbalik. Data ILUSTRASI hanya dalam USD.
- **Data masa lalu di materi** (dihitung dari mempool.space, 3 Des 2026, setoran mingguan 100 USD, tanpa biaya):
  - **Jendela 1 tahun** (623 jendela, dimulai tiap minggu sejak Jan 2014): lump sum berakhir lebih tinggi pada 63,9%. Rentang hasil DCA −62% s.d. +765%; lump sum −79% s.d. +1.844%.
  - **Jendela 3 tahun** (519): lump sum lebih tinggi pada 74,8%.
  - Disajikan sebagai deskripsi masa lalu yang disertai risikonya, bukan rekomendasi.

### Bukti kebenaran (Menengah)
- **Unit frontend** (`core/compare.test.ts`, 7 tes, data SINTETIS):
  - Dihitung tangan: harga 100, 50, 200, 100 per minggu, setoran 100. DCA bernilai 450, lump sum 400 (4 koin), selisih −50. Lump sum lebih tinggi pada 3 dari 4 titik; rugi terdalam DCA −25%, lump sum −50%.
  - Rupiah: kurs 15.000 → 16.000 dengan harga USD tetap. DCA Rupiah 1,9375 koin, nilai 3,1 juta, hasil +3,33% murni karena kurs.
  - Juga diuji: konversi dengan kurs yang hilang di akhir pekan, dan tanggal sebelum data.
- **Backend** (`tests/test_prices_pipeline.py`, 11 tes, transport tiruan; `tests/test_prices.py` disesuaikan):
  - UPSERT tidak menggandakan baris dan memperbarui nilai; pemilihan sumber tersimpan; pemangkasan ticks dan log.
  - Normalisasi Frankfurter (pasangan salah ditolak) dan kurs tersirat.
  - ECB → cadangan → semua gagal.
  - Harga terkini: CoinGecko, lalu cadangan mempool tanpa dan dengan kurs tersimpan.
  - Endpoint kurs disimpan dan dicache; endpoint terkini dengan TTL, tick, data basi dari SQLite, dan galat bila penyimpanan kosong.
  - **Single-flight:** 5 permintaan bersamaan menghasilkan tepat 1 panggilan ke sumber dan 4 catatan "single-flight".
  - Semua endpoint harga hanya GET.
  - Total backend **118**.
- **Browser** (`tools/check-m4p.mjs` tetap 28/28; `tools/check-m4m.mjs` **38/38**; backend di-mock dengan data SINTETIS; jam tiruan Playwright):
  - Level: terkunci tanpa Pemula, 7 bagian + banner, catatan SIMULASI EDUKATIF di keempat widget.
  - Panel pipeline: label hasil dan tabel SQLite.
  - Harga terkini: USD/Rupiah dan dua waktu.
  - Penyegaran: tidak ada permintaan sebelum 60 detik, menyegarkan pada 60 detik dengan jawaban cache, backoff 120 lalu 240 detik tanpa mencoba lebih awal, label BASI, jeda 5 menit saat tab tersembunyi lalu langsung mengambil saat terlihat, mati bila dinonaktifkan, berhenti setelah meninggalkan halaman.
  - Kurs: arah Rupiah, harga Rupiah = USD × kurs hari yang sama, dan atribusi.
  - DCA vs lump sum, dihitung tangan di browser:
    - USD: 450 vs 400, BTC 0,045 vs 0,04, rata-rata biaya 8.888,89 vs 10.000, rugi terdalam −25% vs −50%, lump sum lebih tinggi pada 75% titik.
    - Rupiah: Rp2.300.000 (−23,33%) vs Rp1.600.000 (−46,67%), dengan catatan kurs +6,67%.
  - Lainnya: tiga garis, validasi, data ILUSTRASI saat backend mati (Rupiah dinonaktifkan), galat kurs, axe, glosarium, tanpa galat konsol, tanpa permintaan ke luar origin, dan 375 px tanpa luapan.
- **Regresi:** ruang level 31/31, UI 21/21, ruang/transisi 18/18, M1 Expert 19/19, axe + luapan semua 14 level 14/14.
- **Verifikasi nyata** (3 Des 2026, baca-saja, SQLite sementara di luar proyek):
  - Kurs ECB: 4.196 titik (16 Jul 2010 Rp9.044 → 2 Des 2026 Rp18.412).
  - Harga terkini CoinGecko: US$59.761 / Rp1.100.378.542, dengan jawaban kedua dari cache.
  - SQLite terisi 2.349 harga dan 4.196 kurs.
  - Panel pipeline menampilkan jejak nyata (ECB 904 ms, CoinGecko 681 ms, mempool 7.013 ms, cache 0 ms).
  - Di browser lewat backend: tanpa galat konsol dan tanpa permintaan ke luar origin (screenshot `1440-m4m-live-banding.jpg`, `1440-m4m-live-pipeline.jpg`).
- **Temuan koreksi:**
  - Penyegaran otomatis mula-mula **tidak pernah berjalan**: pemeriksaan "widget sudah dilepas dari halaman" terpicu sebelum widget dipasang. Kini widget hanya berhenti bila pernah terpasang lalu dilepas. Ditemukan oleh uji browser.
  - Hitung mundur masih menampilkan "Sedang mengambil…" setelah pengambilan selesai. Kini diperbarui saat itu juga.
  - Grafik harga tersimpan berbentuk garis datar karena sumbu mulai dari 0, dan label waktunya kembar ("00.59"). Kini sumbu mengikuti data (diberi catatan) dan label waktu menyesuaikan rentang.
  - Di ponsel, angka di tabel perbandingan terpotong di tengah ("US$15.300, / 00"). Kini hanya memotong di antara kata, dan tabel muat di 375 px.
  - Kepala kolom kosong ditandai axe; kini diberi label.
  - Garis lump sum dan garis setoran sama-sama putus-putus dengan warna mirip. Kini lump sum garis penuh oranye.

### Menjalankan
- Butuh backend agar grafik memakai data nyata: `uvicorn app.main:app --port 8000` dan `npm.cmd run dev`.
- Tanpa backend, widget tetap bisa dicoba dengan data ILUSTRASI.
- Uji browser: `npm.cmd run build`, `npx.cmd vite preview`, lalu `$env:PLAYWRIGHT_BROWSERS_PATH="0"; node tools/check-m4p.mjs`.
