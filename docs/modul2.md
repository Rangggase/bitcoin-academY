# Modul 2 — Dompet dan kriptografi

## Status level
- **Pemula:** tersedia. **Menengah:** tersedia (lihat bawah). Mahir, Expert: belum dibuat.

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
- Belum ada: derivasi publik/xpub (Menengah), kurva langkah demi langkah dan ECDSA (Mahir), multisig/Taproot/PSBT (Expert).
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
