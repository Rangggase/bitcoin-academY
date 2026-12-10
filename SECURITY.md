# Kebijakan keamanan

Bitcoin Academy adalah alat belajar untuk **jaringan uji** (signet, testnet4, regtest). Aplikasi ini tidak dirancang untuk dana sungguhan. Meski begitu, kami menganggap serius setiap celah yang bisa membocorkan kunci, menyiarkan transaksi tanpa persetujuan, atau menyesatkan pengguna.

*English: this is a learning tool for Bitcoin test networks only. Please report vulnerabilities privately as described below, and never include a seed or key that controls real funds.*

## Versi yang didukung
Hanya cabang `main` terbaru.

## Yang termasuk celah keamanan
- Kunci privat, seed, atau passphrase keluar dari memori tab: terkirim ke server atau pihak ketiga, masuk URL, log, `localStorage`, atau atribut DOM.
- Transaksi tersiar tanpa konfirmasi eksplisit di UI (centang dan mengetik `SIARKAN`), atau backend menyiarkan padahal `ACADEMY_ALLOW_BROADCAST` tidak aktif.
- Dompet, alamat, atau transaksi jaringan utama (mainnet) atau testnet3 diterima.
- Endpoint backend yang menerima kunci atau seed.
- XSS, injeksi skrip, atau cara melewati Content Security Policy (`script-src` dan `connect-src 'self'`).
- Data pihak ketiga yang bisa memengaruhi kode yang berjalan di browser.

Kesalahan materi, angka simulasi yang keliru, atau label SIMULASI/ILUSTRASI yang hilang sebaiknya dilaporkan lewat issue biasa.

## Cara melapor
1. Gunakan **Report a vulnerability** di tab *Security* repositori ini (pelaporan privat GitHub).
2. Bila tombol itu tidak tersedia, buka issue berjudul "Permintaan kanal keamanan" **tanpa** rincian teknis. Kami akan menghubungi Anda untuk kanal privat.

Mohon sertakan langkah reproduksi, versi browser, dan dampak yang Anda lihat. **Jangan pernah** menyertakan seed atau kunci dari dompet yang memegang dana sungguhan. Kunci jaringan uji yang dibuat aplikasi ini boleh disertakan bila perlu.

Ini proyek perorangan tanpa tim keamanan khusus, jadi tidak ada janji waktu tanggapan. Laporan privat akan dibalas secepatnya, dan Anda diberi tahu sebelum perbaikannya diumumkan.

## Perlindungan yang sudah ada
| Perlindungan | Di mana |
|---|---|
| Berkas kunci tidak mengimpor modul jaringan; `core/` dan widget tidak memanggil `fetch`, `console`, atau `localStorage` | `frontend/src/guard.test.ts` |
| Penyimpanan progres tidak memuat konsep kunci atau seed | `frontend/src/guard.test.ts` |
| Kolom rahasia tanpa tombol salin dan tidak menulis rahasia ke atribut | `frontend/src/components/secretField.ts`, dijaga `guard.test.ts` |
| Siaran butuh dua konfirmasi di UI dan izin eksplisit di backend | `frontend/src/components/modal.ts`, `backend/app/main.py`, `backend/app/noderoutes.py` |
| Jaringan utama dan testnet3 ditolak untuk dompet, alamat, transaksi | `backend/config/networks.json` + tes backend |
| CSP ketat tanpa skrip pihak ketiga atau inline di build produksi | `frontend/vite.config.ts` |
| Uji antarmuka gagal bila ada siaran tak sengaja | `frontend/tools/check-interact-leak.mjs`, `check-ui.mjs` |
