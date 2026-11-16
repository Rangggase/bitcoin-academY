# Modul 1 — Edukasi dan pemahaman dasar

## Status level
- **Pemula:** tersedia (5 bagian konsep, 2 widget interaktif, 3 latihan, 5 checklist, kuis 8 soal, 5 sumber primer).
- Menengah, Mahir, Expert: belum dibuat.

## Konsep di level Pemula
Blockchain, hash SHA-256 (efek longsor), blok sederhana, kunci privat/publik/alamat, transaksi peer-to-peer.

## Cara kerja teknis
- Konten ada di `frontend\src\content\m1-pemula.ts` (data, bukan kode UI). Tes `content.test.ts` memvalidasi struktur kuis dan sumber.
- Widget hash memakai `@noble/hashes` (SHA-256), diuji dengan vektor FIPS 180-4.
- Blok pada demo adalah penyederhanaan edukatif (`index|data|hashSebelumnya`), **bukan** header Bitcoin 80 byte; hal ini dinyatakan di UI.

## Batasan
Belum ada proof of work interaktif, Merkle tree, atau simulasi rantai (level Menengah). Aksesibilitas belum diaudit dengan pembaca layar.

## Menjalankan
Lihat `README.md` di akar proyek.
