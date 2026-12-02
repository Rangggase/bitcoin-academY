# Keputusan jaringan uji (diperiksa 19 November 2026)

Sesuai arahan, jaringan **tidak ditetapkan di kode**; semuanya ada di `backend\config\networks.json` (jaringan bawaan bisa diganti dengan variabel lingkungan `ACADEMY_NETWORK`). Mainnet dan testnet3 ditolak oleh konfigurasi, backend, dan tes. Pengecualian baca-saja: Modul 4 membaca statistik pasar dan jaringan yang sudah publik (harga; di Expert hashrate, difficulty, dan fee jaringan utama lewat `GET /api/onchain/mining`). Tidak ada alamat, transaksi, atau dompet jaringan utama di mana pun.

## Temuan pemeriksaan
| | Signet | Testnet4 |
|---|---|---|
| Spesifikasi | BIP325 | BIP94, status Deployed; didukung Bitcoin Core 28.0 (testnet3 ditandai deprecated sejak itu) |
| Pembuatan blok | Ditandatangani penanda tangan tepercaya, jarak ±10 menit | Proof of work; aturan 20 menit memungkinkan blok kesulitan minimum, jarak bisa tidak teratur |
| Explorer | mempool.space/signet: **aktif** (tinggi blok ±331.446 saat diperiksa) | mempool.space/testnet4: **aktif** (±162.109) |
| API Esplora | Diuji nyata dari backend: `/blocks/tip/height`, `/address/{a}`, `/utxo`, `/txs` berfungsi | Sama (diuji nyata) |
| Faucet | bitcoinsignetfaucet.com: aktif, 1.000–10.000 sat, 5 permintaan/IP+alamat/24 jam, tanpa login/captcha saat diperiksa; ada permintaan tersiar 2026-11-18 | coinfaucet.eu (hCaptcha), testnet.help (reCAPTCHA, ≤ 0,0001 BTC/24 jam): halaman aktif; mempool.space tidak menyediakan faucet testnet4 |
| Awalan alamat | tb1… / m,n / 2… | **Sama persis** dengan signet |

## Rekomendasi: **signet** (default), testnet4 sebagai alternatif
Alasan: blok teratur sehingga konfirmasi mudah diamati dan dijelaskan; explorer dan faucet berfungsi tanpa captcha; tidak terkena ketidakteraturan penambangan CPU. Testnet4 tetap tersedia lewat konfigurasi. Regtest (lokal) dipakai di Modul 3 Expert.

## Peringatan penting
- Alamat signet dan testnet4 tampak sama, tetapi isinya terpisah. Contoh nyata di aplikasi: alamat contoh BIP173 memiliki 1 koin (400 sat) di signet dan 15 koin (±639.000 sat) di testnet4. UI selalu menampilkan jaringan terpilih.
- Faucet menyatakan sendiri bahwa sebuah alamat saja tidak membedakan signet dari testnet atau signet khusus.

## Batas verifikasi
- Status explorer dibaca dari respons API langsung (tinggi blok, struktur JSON, backend menarik data alamat nyata di kedua jaringan). Status faucet dibaca dari halaman publik mereka (diringkas alat baca web); **saya tidak meminta koin dari faucet mana pun** (mengisi formulir adalah tindakan Anda). Apakah faucet benar-benar mengirim koin belum saya buktikan.
- Informasi ini cepat basi; periksa ulang sebelum mengandalkannya. Sumber: BIP94, BIP325, halaman explorer dan faucet di atas, catatan rilis Bitcoin Core 28.0.
