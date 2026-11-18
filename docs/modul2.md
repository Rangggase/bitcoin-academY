# Modul 2 — Dompet dan kriptografi

## Status level
- **Pemula, Menengah, Mahir, Expert:** semua tersedia (lihat bawah). Modul 2 lengkap.

## Isi Pemula
5 bagian (dompet = kunci, entropi, mnemonic + checksum, alur seed→kunci→alamat, keamanan), 2 widget (alur dompet testnet; laboratorium validasi mnemonic), 4 latihan, 5 checklist, kuis 8 soal, 5 sumber (BIP39/32/84/173, Mastering Bitcoin).

## Cara kerja teknis
- `src\core\bip39.ts`: entropi → checksum → 11-bit → kata, validasi dengan error yang dijelaskan, seed PBKDF2-HMAC-SHA512 (2048 putaran).
- `src\core\bip32.ts`: kunci master (HMAC-SHA512 “Bitcoin seed”) dan derivasi anak privat (hardened dan normal).
- `src\core\address.ts`: hash160, P2WPKH (Bech32), WIF testnet.
- `src\core\wallet.ts`: alur lengkap dengan “jejak” nilai antara untuk panel balik layar. Jalur BIP84 testnet `m/84'/1'/0'/0/0`.
- Dependensi: `@noble/hashes`, `@noble/curves` (secp256k1), `@scure/base` (Bech32/Base58Check). Logika BIP39/BIP32 ditulis sendiri.

## Bukti kebenaran
- Vektor resmi BIP39 (Trezor: entropi 00.., 7f.., ff..; seed dengan passphrase “TREZOR”), BIP32 vektor 1 (master dan m/0'), BIP173 (alamat dari kunci publik G, testnet dan mainnet), WIF testnet untuk kunci 1.
- Silang dengan implementasi Python independen di `bitcoin-lab` untuk jalur BIP84 testnet (alamat dan kunci indeks 0 dan 1).
- Tes penjaga (`src\guard.test.ts`): modul kripto dan widget dompet tidak memakai `fetch`, `localStorage`, `console`, atau `location`; progres tidak memuat konsep kunci/seed.
- Diuji di browser: tidak ada permintaan jaringan, mnemonic tidak masuk localStorage atau URL, dan dihapus saat “Hapus dari layar”.

## Batasan
- Pada level Pemula: belum ada derivasi publik, ECDSA, multisig, Taproot (ada di level berikutnya).
- Alamat “bc” muncul hanya di satu tes vektor resmi BIP173; UI hanya memakai “tb”.
- Pustaka noble teraudit, tetapi logika BIP39/32 di sini belum diaudit; jangan dipakai untuk dana nyata.
- Daftar kata hanya bahasa Inggris.

## Level Menengah (tersedia)
- **Bagian:** dompet HD, BIP32 (normal vs hardened), jalur BIP43/44/49/84/86 dan jenis alamat, xpub dan watch-only, praktik dan risiko. 2 widget (penjelajah derivasi HD; dompet watch-only), 4 latihan, 5 checklist, kuis 8 soal, 8 sumber (BIP32/43/44/49/84/86, SLIP-44, SLIP-132), 8 istilah baru di glosarium.
- **Kode:** `src\core\extkeys.ts` (xpub/xprv, derivasi publik CKDpub, serialisasi/parsing 78 byte, versi tpub/upub/vpub, pemulihan kunci induk untuk demonstrasi), `src\core\addresses.ts` (P2PKH, P2SH-P2WPKH, P2WPKH, P2TR/BIP86, jalur, derivasi dari master dan dari xpub), `src\ui\hdWidgets.ts`, konten `src\content\m2-menengah.ts`.
- **Bukti kebenaran:** BIP32 vektor 1 (xprv/xpub m, m/0', m/0'/1, m/0'/1/2', dan derivasi PUBLIK xpub m/0' → m/0'/1); BIP49 resmi jaringan uji (uprv/upub, kunci, `2Mww8dCYPUpKHofjgcXcBCEGmniw9CoaiD2`, hash antara); BIP86 resmi (root, akun, 3 alamat Taproot, kunci internal/output); silang Python bitcoin-lab untuk BIP44 (P2PKH), tpub/tprv akun BIP84, alamat penerimaan/kembalian; kesetaraan alamat dari xpub vs dari seed untuk keempat jenis (acak); penolakan hardened dari kunci publik; pemulihan kunci induk (satu dan dua tingkat); penolakan checksum/panjang/prefiks salah.
- **Aturan keras:** xpub mainnet dan kunci privat ditolak di widget watch-only; tes penjaga mencakup `hdWidgets.ts`. Parameter mainnet ada di kode hanya untuk tes vektor resmi BIP (alamat bc1p…).
- **Diuji di browser:** keempat skema (alamat cocok vektor resmi), xpub akun, watch-only identik dengan seed, penolakan anak hardened, kebocoran dua tingkat berhasil, penolakan tprv dan xpub, tidak ada seed/xpub di localStorage, tanpa luapan horizontal di 375 px.
- **Temuan koreksi:** demo kebocoran awalnya salah (memulihkan rantai, bukan akun) sehingga menampilkan “Tidak cocok”; diperbaiki menjadi pemulihan dua tingkat dan ditambahkan tes.
- **Batasan:** output descriptor, PSBT, multisig, dan Schnorr/Taproot lanjutan ada di level Expert; tidak ada pemindaian gap limit sungguhan (tanpa jaringan); versi SLIP-132 hanya label; aksesibilitas pembaca layar belum diaudit.

## Level Mahir (tersedia)
- **Bagian:** kurva eliptik (penjumlahan titik, perkalian skalar), ECDSA langkah demi langkah, nonce dipakai ulang, Base58Check/WIF/Bech32/Bech32m, jenis alamat + passphrase BIP39. 5 widget (kurva mainan + secp256k1 asli, ECDSA, serangan nonce, penganalisis alamat/WIF, passphrase), 5 latihan, 6 checklist, kuis 8 soal, 8 sumber, 9 istilah baru di glosarium.
- **Kode:** `src\core\ec.ts` (BigInt: modInv, addPoints dengan jejak λ, double-and-add, RFC 6979, tanda tangan/verifikasi dengan jejak, DER, pemulihan kunci dari nonce berulang), `src\core\encoding.ts` (Base58Check, WIF, Bech32/Bech32m, decode alamat SegWit sesuai BIP173/350), widget `ecWidgets.ts` dan `encWidgets.ts`, konten `m2-mahir.ts`.
- **Bukti kebenaran:** tanda tangan DER dengan nonce RFC 6979 **identik byte-per-byte** dengan `@noble/curves`, dan saling diverifikasi; kunci publik sama dengan noble untuk kunci acak; 2G cocok nilai yang dikenal; sifat grup (identitas, invers, komutatif, asosiatif, ketertutupan untuk semua pasangan titik) pada kurva mainan mod 17; seluruh daftar vektor valid/tidak valid BIP173 dan BIP350 (alasan penolakan dicek satu per satu), vektor WIF, perbandingan Base58Check dengan `@scure/base`; serangan nonce pulih untuk 8+ kasus termasuk saat low-S membalik tanda, dan gagal untuk RFC 6979.
- **Aturan keras:** penganalisis menolak alamat/WIF mainnet dan tidak menampilkan isi WIF; passphrase hanya memakai mnemonic uji publik; tes penjaga mencakup `ecWidgets.ts` dan `encWidgets.ts`. Alamat `bc1…` hanya sebagai contoh yang ditolak dan di vektor tes.
- **Diuji di browser:** kurva mainan (20 titik tergambar), k·G sama dengan noble, k di luar rentang ditolak, tanda tangan valid lalu gagal untuk pesan/s/kunci diubah, nonce reuse berhasil dan RFC 6979 gagal, 10 contoh encoding dengan alasan benar, passphrase mengubah alamat, tidak ada kunci di localStorage.
- **Temuan koreksi:** tabel statis di konten membuat halaman melebar di ponsel (409 px pada layar 375 px); `trusted()` kini membungkus tabel agar bisa digulir.
- **Batasan:** implementasi kurva tidak konstan-waktu dan hanya untuk belajar; sighash transaksi nyata (BIP143/341) belum dipakai (Modul 3); Schnorr/BIP340, MuSig, multisig, dan descriptor ada di Expert; ukuran input dalam tabel adalah perkiraan umum; tautan sumber belum dicek satu per satu; pembaca layar belum diaudit.

## Level Expert (tersedia) — Modul 2 lengkap
- **Bagian:** multisig P2WSH 2-dari-3, PSBT (BIP174, enam peran), tanda tangan Schnorr (BIP340), Taproot (BIP341/342: jalur kunci dan jalur skrip), output descriptor (BIP380–386). 4 widget (multisig+PSBT, Schnorr, Taproot, descriptor), 5 latihan, 6 checklist, kuis 8 soal, 9 sumber, 9 istilah baru di glosarium.
- **Kode:** `src\core\tx.ts` (serialisasi, txid, vsize, sighash BIP143 lengkap), `schnorr.ts` (BIP340, tweak/pohon/control block BIP341), `multisig.ts` (BIP67, P2WSH), `descriptor.ts` (checksum BIP380, subset pkh/wpkh/sh(wpkh)/tr/wsh(multi, sortedmulti)), `psbt.ts` (parser/validator/serializer dan peran Creator…Extractor), widget `expertWidgets.ts`, konten `m2-expert.ts`. `tx.ts` juga menjadi fondasi Modul 3.
- **Bukti kebenaran (semua dari teks resmi BIP, disimpan di `src\core\fixtures\`):**
  - BIP340: seluruh **19 vektor CSV** (tanda tangan identik byte-per-byte, kunci publik, dan hasil verifikasi valid/tidak valid).
  - BIP341: **7 kasus scriptPubKey** (kunci internal, pohon skrip bertingkat, hash daun, Merkle root, tweak, kunci output, alamat Bech32m, semua control block).
  - BIP174: **14 PSBT valid** (urai lalu serialisasi ulang = byte sama persis) dan **20 PSBT tidak valid** (semua ditolak).
  - BIP143: sighash P2WPKH dan P2WSH (SIGHASH_SINGLE di luar rentang, OP_CODESEPARATOR). BIP67: 4 vektor. BIP173: alamat P2WSH testnet. BIP380: vektor checksum.
  - Alur 2-dari-3 end-to-end (Creator→Updater→Signer×2 pada salinan terpisah→Combiner→Finalizer→Extractor), tanda tangan sebagian diverifikasi dengan noble atas sighash; urutan witness mengikuti urutan skrip; finalisasi gagal dengan 1 tanda tangan; kunci asing ditolak; PSBT tidak memuat byte kunci privat.
- **Aturan keras:** tidak ada broadcast; descriptor menolak kunci privat dan xpub mainnet; UTXO pendanaan di demo PSBT adalah data tiruan; tes penjaga mencakup `expertWidgets.ts`. Alamat/hrp mainnet hanya di tes vektor resmi.
- **Diuji di browser:** alur PSBT penuh (hasil 338 byte / 146 vbyte), pesan "Belum cukup tanda tangan: ada 1, butuh 2 dari 3", mengubah output membatalkan semua tanda tangan sebagian, Schnorr valid lalu gagal untuk pesan/tanda tangan/kunci diubah, Taproot dua jalur ✔ dan alamat berbeda dengan/tanpa pohon, 8 contoh descriptor (valid dan ditolak), tidak ada kunci di localStorage.
- **Temuan koreksi:** alamat P2WSH 62 karakter membuat halaman melebar di ponsel (574 px); widget kini memecah string panjang. Beberapa kesalahan asumsi tes saya sendiri (urutan kunci acak, set karakter checksum, data yang dibuang saat finalisasi) ditemukan dan diperbaiki; tidak ada bug pada kode inti.
- **Batasan:** MuSig2/FROST, tapscript lanjutan (OP_CHECKSIGADD), pohon skrip di `tr()`, dan miniscript tidak diimplementasi; sighash Taproot (BIP341) untuk transaksi nyata dan penyiaran dibahas di Modul 3; PSBT hanya versi 0 dan input witness v0; tautan sumber belum dicek satu per satu; pembaca layar belum diaudit.
