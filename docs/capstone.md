# Capstone: Perjalanan Sebuah Koin

Rute `#/capstone`. Satu alur utuh di **jaringan uji**: buat dompet (Modul 2), minta koin dari faucet, susun dan siarkan transaksi (Modul 3), lalu buktikan transaksi itu ada di blok dengan konsep Modul 1. Setiap langkah menampilkan data mentahnya. Di akhir, Anda menulis penjelasan sendiri dan membandingkannya dengan ringkasan aplikasi.

## Kapan terbuka
Setelah **Modul 2 Menengah** dan **Modul 3 Menengah** selesai (latihan, checklist, kuis ≥ 70%). Sebelum itu halaman menampilkan "Capstone terkunci" dengan tautan ke kedua level.

## Tujuh langkah
| # | Langkah | Data mentah yang ditampilkan | Siapa yang bertindak |
|---|---|---|---|
| 1 | Entropi → kata → benih → kunci → alamat | entropi 128 bit, checksum, 12 indeks kata, jalur `m/84'/1'/0'/0/0`, kunci publik, SHA-256, HASH160, alamat `tb1q…`; kata dan benih di balik panel | aplikasi (di browser) |
| 2 | Faucet → UTXO | tautan faucet dari `networks.json`, tabel UTXO (txid:vout, nilai, konfirmasi) | **Anda** meminta koin di situs faucet |
| 3 | Susun dan tandatangani | txid, wtxid, input/output, fee = rate × vsize, pemeriksaan input − output = fee, hex beranotasi, verifikasi tanda tangan lokal (BIP143) | aplikasi (di browser) |
| 4 | Siarkan | alasan gerbang bila belum boleh; layar konfirmasi (centang + ketik kata konfirmasi) | **Anda** (dan backend harus diaktifkan dengan `ACADEMY_ALLOW_BROADCAST=1`) |
| 5 | Mempool → konfirmasi | status, jumlah konfirmasi, tinggi blok | aplikasi (baca explorer) |
| 6 | Bukti blok | header 80 byte (versi, induk, akar Merkle, waktu, bits, nonce), SHA-256d header, target, bit nol, tabel cabang Merkle (saudara kiri/kanan dan hasil tiap langkah) | aplikasi menghitung ulang di browser |
| 7 | Penjelasan sendiri | hitungan karakter, 8 konsep untuk dicentang, ringkasan aplikasi dengan angka perjalanan Anda | **Anda** |

Selesai bila: transaksi Anda tersiar, bukti blok lolos (hash header = hash blok, hash ≤ target, akar cabang = akar di header), penjelasan ≥ 200 karakter, dan kedelapan konsep dicentang. Aplikasi **tidak** menilai isi penjelasan secara otomatis; ringkasannya hanya pembanding.

## Kunci dan penyimpanan
- Kata, entropi, benih, dan kunci privat **hanya di memori tab**. Memuat ulang halaman menghapusnya; pulihkan dengan 12 kata uji yang Anda catat (hanya kata uji).
- Yang disimpan di `localStorage` (`bitcoin-academy:capstone:v1`) hanya fakta publik: jaringan, alamat, jalur, UTXO, ringkasan transaksi, txid yang disiarkan, status, hasil bukti, penjelasan, dan centang konsep. Sebelum disimpan, `assertPublicFacts` menolak fakta yang memuat nilai rahasia; saat dibaca, `sanitizeFacts` membuang field yang tidak dikenal.
- `capstoneWidgets.ts` termasuk berkas yang dijaga `guard.test.ts`: tanpa `fetch`, tanpa storage langsung, tanpa `console`; jaringan hanya lewat `JourneyPorts` (data publik). `mergeFacts` dipanggil di satu tempat saja, sesudah pemeriksaan bebas rahasia.
- Langkah 5–7 bisa dilanjutkan setelah muat ulang tanpa kunci (txid tersimpan, atau dimasukkan manual).

## Endpoint baru
`GET /api/tx/{txid}/proof?network=signet|testnet4` (backend, Esplora):
1. `/tx/{txid}/status` → bila belum terkonfirmasi: **409** (Esplora juga menjawab `{"confirmed": false}` untuk txid yang tidak dikenal, jadi pesannya menyebut keduanya). Hash blok diambil dari status **terbaru**.
2. Paralel: `/tx/{txid}/merkle-proof` dan `/block/{hash}/header`.
3. Validasi bentuk (header 160 hex, cabang ≤ 32 hash 64-hex, `pos` ≥ 0); data aneh → **502**. Mainnet → **400**.

Browser tidak mempercayai endpoint ini: `core/blockproof.ts` menghitung ulang SHA-256d header, membandingkannya dengan hash blok, memeriksa hash ≤ target dari `bits`, lalu menyusun akar dari cabang (byte internal dibalik; bit ke-k dari `pos` = 1 berarti saudara di kiri) dan membandingkannya dengan akar di header.

## Temuan nyata: reorg di signet
Data uji `journey.test.ts` dan `test_proof.py` diambil dari mempool.space signet pada 3 Des 2026: txid `98aa647e…55cb12` di blok 333.498 hash `00000010b9e0…d7b7c6` (cabang 8 hash). Beberapa jam kemudian endpoint yang sama di backend lokal mengembalikan blok **lain** di tinggi 333.498 (`00000002e4f8…cd356a`, induk dan waktu sama, akar Merkle dan nonce berbeda, cabang 10 hash). Kedua header lolos proof of work dan transaksi terbukti ada di keduanya (diperiksa terpisah dengan Python dan di `journey.test.ts`). Langkah 6 kini menjelaskan hal ini: bukti hanya berlaku untuk satu blok, dan makin banyak konfirmasi makin kecil kemungkinan reorg.

## Pengujian
- Backend: `tests/test_proof.py` (5 tes, MockTransport, tanpa internet).
- Frontend: `src/core/journey.test.ts` (bukti nyata sebelum/sesudah reorg, deteksi kecurangan, pohon 5 daun, ringkasan, syarat selesai, sanitasi, penyimpanan) dan `guard.test.ts` (penjaga Capstone).
- Browser: `frontend/tools/check-cap.mjs` (Playwright) dengan backend **tiruan**: faucet, explorer, dan `/api/broadcast` dicegat `page.route` (tidak ada yang sampai ke jaringan). Blok untuk langkah 6 dibuat SINTETIS di skrip: pohon Merkle 5 daun berisi txid transaksi yang disusun di browser, header ditambang sampai hash ≤ target `0x207fffff`. Memeriksa: terkunci tanpa prasyarat, data mentah langkah 1, faucet, fee 3 × 141 vB = 423 sat, satu siaran setelah centang + kata, status, bukti ✔ dan bukti palsu ✘, ringkasan, selesai, rahasia tidak di storage/URL/badan permintaan, muat ulang, pulihkan dari kata, gerbang saat penyiaran mati, debu ditolak, axe desktop dan 375 px, header 375/320 px tanpa luapan.
- Pemeriksaan nyata baca-saja: `GET /api/tx/98aa647e…/proof?network=signet` lewat backend lokal ke mempool.space signet (3 Des 2026) → hash, PoW, dan akar cocok (dihitung ulang dengan Python).

## Yang belum diverifikasi
- **Faucet sungguhan dan penyiaran sungguhan dari aplikasi ini belum pernah dijalankan.** Keduanya tindakan Anda: minta koin di faucet, jalankan backend dengan `ACADEMY_ALLOW_BROADCAST=1`, lalu siarkan sendiri lewat layar konfirmasi. Sampai itu terjadi, definisi selesai "minimal satu transaksi testnet nyata dibuat lewat aplikasi dan terkonfirmasi" belum terpenuhi.
- Pilihan jaringan regtest untuk Capstone belum dibuat (butuh node lokal; lihat `docs\regtest-windows.md`).
