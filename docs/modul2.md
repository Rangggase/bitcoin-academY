# Modul 2 — Dompet dan kriptografi

## Status level
- **Pemula:** tersedia. Menengah, Mahir, Expert: belum dibuat.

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
