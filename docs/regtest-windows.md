# Node Bitcoin Core regtest di Windows (opsional, dikerjakan Anda sendiri)

Dokumen ini untuk **Modul 3 Expert**. Bitcoin Core **tidak terpasang** di lingkungan pengembangan dan tidak dipasang oleh proyek ini; Anda yang memasangnya. Aplikasi tidak mengubah PATH, registry, atau pengaturan sistem apa pun.

> Status verifikasi: integrasi ini diuji dengan node **tiruan** (transport HTTP tiruan di tes backend) dan dengan header genesis regtest sungguhan. Belum diuji terhadap proses `bitcoind` sungguhan. Bila ada ketidakcocokan, itu temuan yang perlu dilaporkan.

## 1. Pasang Bitcoin Core
1. Unduh **hanya** dari situs resmi: <https://bitcoincore.org/en/download/> dan verifikasi tanda tangan/hash sesuai petunjuk di sana.
2. Pasang atau ekstrak (versi portabel ZIP tidak perlu hak admin). Catat lokasi `bitcoind.exe`.

## 2. Siapkan folder data dan konfigurasi regtest
Folder terpisah agar tidak menyentuh data lain, mis. `D:\regtest-data`. Buat `D:\regtest-data\bitcoin.conf`:

```ini
regtest=1
server=1
txindex=1
fallbackfee=0.0002

[regtest]
rpcbind=127.0.0.1
rpcallowip=127.0.0.1
rpcport=18443
rpcuser=academy
rpcpassword=GANTI-DENGAN-KATA-SANDI-ACAK-ANDA
```

Kata sandi ini hanya untuk node lokal Anda; jangan memakai kata sandi dari layanan lain. `rpcbind` dan `rpcallowip` harus tetap `127.0.0.1`.

## 3. Jalankan node (PowerShell)
```powershell
& "C:\Path\Ke\bitcoind.exe" -datadir=D:\regtest-data
```
Cek sehat (opsional): `bitcoin-cli.exe -datadir=D:\regtest-data -regtest getblockchaininfo` harus menampilkan `"chain": "regtest"`.

## 4. Jalankan backend Academy dengan node
Di jendela PowerShell lain (nilai hanya berlaku untuk jendela itu):
```powershell
cd "D:\new another projecte\bitcoin-academy\backend"
$env:ACADEMY_NODE_USER = "academy"
$env:ACADEMY_NODE_PASS = "GANTI-DENGAN-KATA-SANDI-ACAK-ANDA"
$env:ACADEMY_ALLOW_BROADCAST = "1"     # mengizinkan operasi tulis ke node regtest (menambang, menyiarkan)
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8010
```
Jika port 8000 bebas, boleh memakainya; bila memakai 8010, jalankan frontend dengan `$env:ACADEMY_API = "http://127.0.0.1:8010"` sebelum `npm.cmd run dev`.

Alternatif tanpa kata sandi di variabel lingkungan: `ACADEMY_NODE_COOKIE` berisi path file `.cookie` dari datadir node (Bitcoin Core membuatnya saat tanpa `rpcpassword`).

## 5. Alur latihan
1. Modul 3 Expert, bagian 1: pilih mode **Node regtest lokal**; salin alamat multisig `bcrt1q…`.
2. **Tambang 101 blok** ke alamat itu (kolom konfirmasi: ketik `SIARKAN`). Hadiah blok pertama kini matang (100 konfirmasi).
3. **Muat koin dari node**, susun PSBT, tandatangani di dua salinan terpisah, gabungkan, finalisasi.
4. Centang pernyataan, ketik `SIARKAN`, **siarkan** ke node regtest Anda.
5. Tambang 1 blok lagi, lalu verifikasi blok itu di widget “Node regtest lokal”.

## Keamanan yang dijaga aplikasi
- URL RPC wajib loopback (`127.0.0.1`/`localhost`/`::1`); lainnya ditolak.
- Sebelum tiap operasi aplikasi memeriksa `getblockchaininfo`; chain selain `regtest` (main, test, signet) ditolak.
- Hanya RPC baca-rantai, `scantxoutset`, `generatetoaddress`, dan `sendrawtransaction` yang dipakai. Fungsi dompet node tidak dipakai; kunci tidak pernah dikirim ke node maupun backend.
- Kredensial RPC tidak pernah dikembalikan ke browser atau dicatat di log.
- Operasi tulis dimatikan bawaan, butuh `ACADEMY_ALLOW_BROADCAST=1` dan kata konfirmasi.

## Masalah umum
- *Node tidak terjangkau*: pastikan `bitcoind` berjalan dan `rpcport` sama dengan `ACADEMY_NODE_URL` (bawaan `http://127.0.0.1:18443`).
- *Kredensial ditolak*: periksa `rpcuser`/`rpcpassword` dan variabel lingkungan.
- *Tidak ada koin*: coinbase butuh 100 konfirmasi; tambang ≥ 101 blok.
- *“Transaksi tidak ditemukan” untuk transaksi terkonfirmasi*: butuh `txindex=1`.
- Nama dan perilaku RPC bisa berubah antarversi Bitcoin Core; periksa dokumentasi resmi versi Anda.
