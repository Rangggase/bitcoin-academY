# Status proyek Bitcoin Academy (serah terima)

Keadaan per **9 Des 2026**. Isi halaman ini:
- apa yang sudah ada;
- bagaimana menjalankan dan menguji semuanya;
- angka terakhir yang terukur;
- apa yang masih menunggu tindakan atau keputusan Anda.

Rincian teknis ada di dokumen yang ditautkan.

## Isi aplikasi
- **4 modul × 4 level** (Pemula, Menengah, Mahir, Expert), semuanya berisi materi, widget interaktif, latihan, checklist, dan kuis. Level berikutnya terbuka setelah level sebelumnya selesai.
  - Modul 1: Edukasi.
  - Modul 2: Dompet & kripto.
  - Modul 3: Simulasi transaksi.
  - Modul 4: Harga & DCA, simulasi edukatif.
- **Capstone** "Perjalanan Sebuah Koin" (`#/capstone`): `docs\capstone.md`.
- **Glosarium** (`#/glosarium`), **halaman keamanan** (`#/keamanan`), dan **katalog komponen** (`#/katalog`).
- **Lapisan visual 3D:**
  - landing "Network Core";
  - peta modul (`#/peta`);
  - ruang 3D di ke-16 level, dengan zona Materi · Visual · Data;
  - mode 2D penuh tanpa WebGL;
  - pengaturan kualitas, gerakan, dan mode baca.

  Laporan: `docs\tahap2-prototipe-hero.md` s.d. `docs\tahap5-visual-level.md`.

## Prinsip keamanan yang dijaga kode dan tes
- **Hanya jaringan uji** (bawaan signet; testnet4 dan regtest alternatif). Mainnet dan testnet3 ditolak untuk dompet, alamat, dan transaksi. Satu-satunya data mainnet adalah statistik publik baca-saja di Modul 4. Lihat `docs\jaringan-uji.md`.
- **Kunci dan seed** hanya ada di memori tab browser: tidak dikirim ke server, tidak di URL, tidak di log, dan tidak disimpan. Ini dijaga tes penjaga `frontend\src\guard.test.ts` dan tes backend (tidak ada endpoint yang menerima kunci).
- **Penyiaran transaksi:**
  - di browser selalu butuh konfirmasi (centang + mengetik `SIARKAN`);
  - di backend mati kecuali Anda sendiri menyalakan `ACADEMY_ALLOW_BROADCAST=1`.
- **Tanpa saran investasi:** Modul 4 diberi label simulasi edukatif.
- **CSP ketat** di build produksi: tanpa skrip atau gaya pihak ketiga maupun inline, dan `connect-src 'self'`. Browser tidak memanggil API pihak ketiga; backend yang melakukannya, dengan cache.

## Menjalankan
Panduan lengkap untuk laptop, HP lewat Wi-Fi/USB, dan editor ada di `docs\menjalankan.md`. Ringkasnya:
- backend di **8010**;
- frontend selalu dengan `ACADEMY_API=http://127.0.0.1:8010`, karena port 8000 sering dipakai aplikasi lain.

**Mengecek kelancaran 3D (juga di HP):** buka Pengaturan, nyalakan **Tampilkan FPS**. Di peta dan halaman level, pojok kiri bawah menampilkan FPS dan keadaan render:
- `aktif`: hingga 60 FPS;
- `hemat`: maks. 30 FPS, misalnya saat mengetik;
- `diam · render berhenti`.

## Menguji
Semua perintah dijalankan dari PowerShell.

**Tes unit frontend dan backend:**
```powershell
cd "D:\new another projecte\bitcoin-academy\frontend"; npm.cmd test
```
```powershell
cd "D:\new another projecte\bitcoin-academy\backend"; .\.venv\Scripts\python.exe -m pytest -q
```

**Regresi antarmuka (Playwright, Chromium bawaan proyek).** Butuh tiga server, masing-masing di jendela PowerShell sendiri.

Backend:
```powershell
cd "D:\new another projecte\bitcoin-academy"; .\backend\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8010
```
Build produksi, lalu preview:
```powershell
cd "D:\new another projecte\bitcoin-academy\frontend"; npm.cmd run build; $env:ACADEMY_API = "http://127.0.0.1:8010"; npx.cmd --no-install vite preview --port 4173 --strictPort
```
Server dev:
```powershell
cd "D:\new another projecte\bitcoin-academy\frontend"; $env:ACADEMY_API = "http://127.0.0.1:8010"; npx.cmd --no-install vite --port 5173 --strictPort
```
Lalu jalankan semua skrip `check-*` dan audit axe semua level (±30 menit di mesin pengembangan; `check-interact-leak` sendiri ±10 menit):
```powershell
cd "D:\new another projecte\bitcoin-academy\frontend"; $env:PLAYWRIGHT_BROWSERS_PATH = "0"; node tools/run-checks.mjs
```
Pilihan `ONLY=check-ui,check-rooms` atau `SKIP=check-interact-leak` membatasi skrip yang dijalankan.

Keamanan saat regresi:
- Alur siaran diuji sampai konfirmasi `SIARKAN` di `check-cap`, `check-m3m`, dan `check-m3x`. Permintaannya **dicegat** Playwright dan dijawab tiruan, jadi tidak pernah sampai ke backend atau jaringan.
- `check-ui` memastikan tidak ada permintaan siaran sama sekali.
- `check-interact-leak` menggagalkan uji bila ada permintaan siaran.
- Skrip lain memakai `/api` tiruan atau backend lokal 8010. Di backend, siaran mati bawaan; backend hanya membaca data publik (explorer jaringan uji, harga) dengan cache.

## Angka terakhir (11 Des 2026, mesin pengembangan: Intel UHD, Chromium Playwright)
| Ukuran | Hasil |
|---|---|
| Tes unit frontend | 763 lulus (64 berkas), `tsc` bersih |
| Tes backend | 131 lulus |
| Regresi antarmuka (`run-checks.mjs`) | 29/29 skrip lulus (27 dalam satu putaran penuh ±30 menit; `check-levels` dan `check-level-leak` lulus terpisah setelah diperbaiki di bagian 23): 28 skrip `check-*` (termasuk `check-labels`, label 3D tidak bertumpuk di desktop dan ponsel) + audit axe 16/16 level (tanpa luapan, shader tertaut, galat halaman 0) |
| Unduhan awal halaman | **50 KB gzip** (anggaran spesifikasi < 250 KB). Total semua aset 596 KB gzip dalam 17 berkas; three.js, halaman level, widget, dan Worker kriptografi dimuat malas. |
| FPS aktif (lencana, kualitas Sedang, 1440×900) | 41–60 FPS di peta dan level setelah scene tenang |
| Hemat daya | 30 FPS saat mengetik atau tanpa aktivitas 4 dtk; render berhenti setelah 15 dtk |

Riwayat pengukuran dan keputusan per bagian: `docs\tahap5-visual-level.md` dan `CATATAN.md`.

## Menunggu tindakan atau keputusan Anda
1. **Repo GitHub** (sudah di-push 10 Des 2026 atas permintaan Anda): `https://github.com/Rangggase/bitcoin-academY`, cabang `main`. Push berikutnya dilakukan hanya bila Anda minta, tanpa force-push. Repo lama `bitcoin-stage` tetap milik `bitcoin-lab` dan tidak disentuh. Deskripsi dan 11 topik di panel *About* sudah diisi 11 Des 2026 atas permintaan Anda (dicek lewat API publik GitHub). Masih bisa Anda ubah sendiri di GitHub: nama repo huruf kecil `bitcoin-academy` (opsional; GitHub mengalihkan tautan lama), dan *Private vulnerability reporting* (Settings → Security) yang dirujuk `SECURITY.md`. **Perhatian:** GitHub mewajibkan autentikasi dua faktor (2FA) di akun Anda sebelum 19 Des 2026; tanpa itu sebagian tindakan akun dibatasi.
2. **Faucet dan penyiaran sungguhan ke signet/testnet** belum pernah dijalankan dari aplikasi ini. Itu tindakan Anda sendiri, dan menyalakan `ACADEMY_ALLOW_BROADCAST=1` adalah keputusan Anda.
3. **Perangkat dan browser nyata:**
   - HP: sudah Anda buka lewat Wi-Fi dan terasa lancar, tetapi FPS-nya belum dicatat. Kini bisa dilihat dengan "Tampilkan FPS".
   - Firefox dan Safari belum diuji, karena di mesin ini hanya Chromium yang tersedia dan browser lain tidak diunduh.
   - Pembaca layar sungguhan belum diuji.
4. **Bitcoin Core regtest lokal** (opsional) belum dicoba: `docs\regtest-windows.md`.

## Catatan teknis yang perlu diketahui
- **`frontend\package-lock.json`** tampil "berubah" di `git status`. Isinya sama; bedanya hanya akhir baris (LF/CRLF). Berkas ini sengaja tidak di-commit.
- **Satu kali dari ±10 putaran uji** (bagian 21d), scene di M2 Expert dibangun ulang saat mengetik dengan CPU diperlambat 4× dan kualitas Otomatis. Kejadian ini tidak muncul lagi di belasan putaran berikutnya, dan penyebabnya belum diketahui. `check-typing-idle` mencatat waktu dan keadaannya bila terulang.
- **Kode referensi lama `..\bitcoin-lab`** tidak diubah.
