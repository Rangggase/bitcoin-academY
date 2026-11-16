# Modul 1 — Edukasi dan pemahaman dasar

## Status level
- **Pemula:** tersedia (5 bagian konsep, 2 widget interaktif, 3 latihan, 5 checklist, kuis 8 soal, 5 sumber primer).
- Mahir dan Expert: belum dibuat.

## Konsep di level Pemula
Blockchain, hash SHA-256 (efek longsor), blok sederhana, kunci privat/publik/alamat, transaksi peer-to-peer.

## Cara kerja teknis
- Konten ada di `frontend\src\content\m1-pemula.ts` (data, bukan kode UI). Tes `content.test.ts` memvalidasi struktur kuis dan sumber.
- Widget hash memakai `@noble/hashes` (SHA-256), diuji dengan vektor FIPS 180-4.
- Blok pada demo adalah penyederhanaan edukatif (`index|data|hashSebelumnya`), **bukan** header Bitcoin 80 byte; hal ini dinyatakan di UI.

## Batasan
Level Menengah ada di bagian bawah. Aksesibilitas belum diaudit dengan pembaca layar.

## Menjalankan
Lihat `README.md` di akar proyek.

## Level Menengah (tersedia)
- **Bagian:** proof of work, target dan field `bits`, Merkle tree + bukti Merkle, rantai blok dan biaya pemalsuan. 4 widget interaktif, 4 latihan, 5 checklist, kuis 8 soal, 6 sumber primer.
- **Kode:** `src\core\pow.ts` (header 80 byte, target compact, mining), `src\core\merkle.ts`, `src\core\chain.ts`, widget di `src\ui\chainWidgets.ts`, konten di `src\content\m1-menengah.ts`.
- **Format asli Bitcoin** dipakai di semua demo: header 80 byte, SHA-256 ganda, byte hash dibalik untuk tampilan.
- **Bukti kebenaran:** hash blok genesis regtest dari header (`0f9188f1…`), nonce 2 memenuhi target `0x207fffff`, dekode/enkode bits (`0x1d00ffff`, `0x207fffff`, `0x1b0404cb`) dan penolakan bits tidak valid, akar Merkle untuk 1/2/3/5 transaksi dicocokkan dengan implementasi Python di bitcoin-lab, bukti Merkle untuk tiap daun, serta perilaku rantai (ubah data, tambang ulang satu blok vs semua sesudahnya).
- **Diuji di browser:** menambang 14 bit (±25 ribu percobaan, 0,3 dtk), eksperimen 30 kali (rata-rata ≈ 2^bit), pemalsuan bukti Merkle terdeteksi, rantai rusak lalu pulih setelah menambang ulang semua blok sesudahnya. Tidak ada luapan horizontal di lebar 375 px.
- **Batasan:** kesulitan demo (≤ 24 bit) jauh di bawah Bitcoin asli; blok demo berisi satu “transaksi” teks, bukan transaksi sungguhan; difficulty adjustment, orphan/stale, reorg, dan 51% ada di level Mahir; tautan sumber primer belum diperiksa satu per satu oleh mesin (periksa sendiri bila ada yang berubah); aksesibilitas pembaca layar belum diaudit.
