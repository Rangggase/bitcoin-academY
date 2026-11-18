# Modul 3 — Simulasi transaksi di jaringan uji

## Status level
- **Pemula:** tersedia. Menengah, Mahir, Expert: belum dibuat.
- Keputusan jaringan uji: lihat `jaringan-uji.md` (default signet).

## Level Pemula
- **Bagian:** saldo akun vs UTXO (dengan simulasi konsep), jaringan uji yang dipakai dan alasannya, memeriksa alamat (saldo, koin, riwayat), konfirmasi dan mempool, faucet. 2 widget (simulasi UTXO; pemeriksa alamat), 4 latihan (satu di antaranya Anda kerjakan sendiri dengan faucet), 6 checklist, kuis 8 soal, 6 sumber, 6 istilah baru di glosarium.
- **Backend (`backend\app`):** `config.py` (jaringan dari berkas), `addrcheck.py` (validasi Base58Check/Bech32/Bech32m, menolak mainnet), `explorer.py` (klien Esplora: cache TTL, retry/backoff, Retry-After, timeout, batas ukuran, pemetaan error), `main.py` (`/api/config`, `/api/address/{alamat}?network=`). Klien HTTP dibuat per permintaan; log `uvicorn.access`, `httpx`, `httpcore` dimatikan agar alamat tidak tercatat.
- **Frontend:** `src\net\api.ts` (klien /api), `src\core\utxo.ts` (format satoshi tanpa float, konfirmasi, validasi alamat sisi klien, simulasi UTXO), `src\core\sample.ts` (data SIMULASI untuk belajar tanpa internet), `src\ui\txWidgets.ts`, konten `m3-pemula.ts`.
- **Tes:** backend 43 (validasi alamat dengan vektor BIP173/350 mainnet yang harus ditolak, parsing Esplora dengan bentuk data nyata, retry/429/timeout/ukuran, pemetaan HTTP, alamat tidak masuk log, konfigurasi). Frontend 299 total (+27 baru): satoshi→BTC, konfirmasi, validasi, simulasi UTXO (dana kurang, debu, pilih otomatis), klien API dengan fetch palsu, dan **tes penjaga**: modul jaringan tidak boleh mengimpor kode kunci dan sebaliknya.
- **Verifikasi nyata (read-only):** backend dijalankan terhadap mempool.space: signet (alamat BIP173: 1 koin 400 sat, 322 transaksi, 78 konfirmasi) dan testnet4 (15 koin, 266 transaksi); alur penuh browser → Vite → FastAPI → explorer diuji di browser; mainnet ditolak.
- **Temuan koreksi:** tes "alamat tidak masuk log" menangkap kebocoran nyata: `httpx` mencatat URL permintaan keluar (berisi alamat) pada level INFO. Logger itu kini dimatikan. Klien HTTP bersama juga bermasalah lintas event loop di tes; diganti klien per permintaan.
- **Aturan keras:** hanya baca; tidak ada penyiaran; tidak ada kunci di jalur jaringan; UI menampilkan jaringan terpilih; faucet tidak dipanggil oleh aplikasi.
- **Belum diverifikasi:** faucet benar-benar mengirim koin (saya tidak meminta koin); jalur ke regtest/Bitcoin Core (Expert); riwayat penuh lebih dari halaman pertama explorer; batas rate limit mempool.space di bawah beban; aksesibilitas pembaca layar; tautan sumber belum dicek satu per satu.
- **Menjalankan:** dua server — backend `uvicorn app.main:app --port 8000` dan frontend `npm.cmd run dev` (proxy `/api` ke 8000). Lihat README.
