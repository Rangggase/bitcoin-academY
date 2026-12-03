# Modul 1 — Edukasi dan pemahaman dasar

## Status level
- **Pemula:** tersedia (5 bagian konsep, 2 widget interaktif, 3 latihan, 5 checklist, kuis 8 soal, 5 sumber primer).
- **Menengah:** tersedia (lihat bagian bawah).
- **Mahir:** tersedia (lihat bagian bawah).
- **Expert:** tersedia (lihat bagian bawah).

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
- **Batasan:** kesulitan demo (≤ 24 bit) jauh di bawah Bitcoin asli; blok demo berisi satu “transaksi” teks, bukan transaksi sungguhan; difficulty adjustment, orphan/stale, reorg, dan 51% dibahas di level Mahir; tautan sumber primer belum diperiksa satu per satu oleh mesin (periksa sendiri bila ada yang berubah); aksesibilitas pembaca layar belum diaudit.

## Level Mahir (tersedia): konsensus dan jaringan
- **Bagian:** (1) mempool tiap node dan propagasi, (2) blok stale/orphan dan reorganisasi, (3) aturan kerja terbanyak dan batas serangan 51%, (4) penyesuaian kesulitan, (5) subsidi, halving, dan batas pasokan. Ada 5 widget interaktif, 5 latihan, 6 checklist, kuis 8 soal, 10 sumber primer, dan 12 istilah glosarium baru.
- **Kode:**
  - `src\core\consensus.ts`: retarget, subsidi/era/pasokan, peluang penyerang, Monte Carlo, dan simulasi blok stale.
  - `src\core\forksim.ts`: tiga node (Penambang A, Penambang B, Node Anda) dengan aturan kerja terbanyak + first-seen, reorg, dan mempool.
  - Widget: `src\ui\consensusWidgets.ts`. Konten: `src\content\m1-mahir.ts`.
- **Bukti kebenaran (Vitest, `consensus.test.ts`, 22 tes):**
  - Retarget cocok dengan **semua vektor `pow_tests.cpp` Bitcoin Core** yang dipakai: `0x1d00d86a` (blok #32255), batas powLimit `0x1d00ffff`, batas bawah `0x1c0168fd` (termasuk kasus pembulatan dan rentang waktu negatif), dan batas atas `0x1d00e1fd`.
  - Subsidi mengikuti `GetBlockSubsidy`: 50 → 25 → … BTC, subsidi terakhir 1 sat di blok 6.929.999, nol setelahnya. Total pasokan tepat **2.099.999.997.690.000 sat** (20.999.999,9769 BTC).
  - Peluang penyerang cocok dengan **dua tabel di whitepaper bagian 11** (q = 0,1 dan q = 0,3) sampai 7 desimal, beserta tabel konfirmasi minimum untuk P < 0,1% (5, 8, 11, 15, 24, 41, 89, 340).
  - Simulasi fork: seri dipecahkan dengan first-seen; saat reorg, pembayaran di blok stale kembali ke mempool dan coinbase blok stale hilang; penyebaran blok satu per satu menunjukkan konfirmasi 0 → 1 → 0.
- **Diuji di browser (`tools\check-m1ma.mjs`, 19/19):**
  - Level terkunci sebelum Menengah selesai.
  - Simulasi propagasi menghasilkan 0 fork pada jeda 0 dan ±4,9% fork pada jeda 60 dtk.
  - Langkah reorg dan log-nya sesuai.
  - Kalkulator serangan menampilkan 0,0009137 untuk q = 10%, z = 5.
  - Monte Carlo q = 30%, z = 6 menghasilkan ±15,7%, sedangkan rumus memberi 13,2%. Perbedaan ini disengaja: model per blok vs pendekatan Poisson, dan dijelaskan di UI.
  - Empat preset retarget menghasilkan bits yang benar.
  - Halving 840.000 menghasilkan 3,125 BTC.
  - axe tanpa pelanggaran, tanpa galat konsol/CSP, dan tanpa luapan di lebar 375 px.
- **Batasan:**
  - Simulasi fork memakai kerja yang sama per blok (terpanjang = terberat), hanya dua penambang, dan satu transaksi pembayaran.
  - Simulasi propagasi memakai model dua kelompok dengan jeda tetap.
  - Kalkulator serangan mengikuti model whitepaper, yang mengabaikan jeda jaringan dan selfish mining (topik Expert).
  - Tanggal halving mendatang hanya perkiraan.
  - Aturan khusus testnet (min-difficulty, BIP94) hanya dijelaskan, tidak dihitung.
  - Visual 3D level ini: SIMULASI jaringan enam node (mempool, fork, reorg) dan garis waktu halving; lihat `docs\tahap5-visual-level.md` bagian 8.
  - Tautan sumber primer diperiksa sekali dengan HTTP (semua 200) pada saat penulisan.

## Level Expert (tersedia): model keamanan dan batas desain
- **Bagian:** (1) model keamanan dan double spend (race, Finney, reorg; full-RBF), (2) selfish mining, (3) dust dan serangan dust, (4) celah desain yang diketahui (time warp, pohon Merkle/CVE-2012-2459 dan transaksi 64 byte, anggaran keamanan), (5) trade-off skalabilitas, (6) SegWit, (7) Taproot, (8) pengantar Lightning. Ada 4 widget, 5 latihan, 7 checklist, kuis 10 soal, 14 sumber primer (BIP125/141/143/340/341/350/54/94, BOLT #2/#3, makalah Eyal & Sirer, kode Core), dan 12 istilah glosarium baru.
- **Kode:**
  - `src\core\security.ts`: rumus dan simulasi selfish mining, batas dust (sama dengan `GetDustThreshold`), dan kapasitas on-chain.
  - `src\core\channel.ts`: simulasi kanal dua pihak dengan commitment, pencabutan, `to_self_delay`, dan hukuman.
  - Widget: `src\ui\securityWidgets.ts`. Konten: `src\content\m1-expert.ts`.
- **Bukti kebenaran (Vitest, `security.test.ts`, 18 tes):**
  - Simulasi mesin keadaan selfish mining (Algoritma 1 makalah) cocok dengan rumus tertutup Eyal & Sirer dalam ±0,4 poin persen pada 5 kombinasi α/γ (2 juta blok). Ambangnya 1/3 (γ = 0) dan 1/4 (γ = ½), dan pendapatan tepat sama dengan α di ambang.
  - Batas dust 546 (P2PKH) dan 294 (P2WPKH) sama dengan komentar di `policy.cpp`. P2SH 540, P2WSH/P2TR 330, OP_RETURN 0. Pembulatan ke atas mengikuti `EvaluateFeeUp`.
  - Simulasi kanal: tutup kooperatif, tutup paksa (dana penutup tertahan), kecurangan dihukum bila dipantau, dan lolos bila tidak.
- **Diuji di browser (`tools\check-m1x.mjs`, 19/19):**
  - Level terkunci sebelum Mahir selesai.
  - Hasil selfish mining (α = 35%, γ = 50%): SIMULASI 41,65%, rumus 41,60%.
  - Tabel dust, nilai bersih −46 sat, dan kapasitas 7.092 tx/blok (P2WPKH 141 vB) sesuai.
  - Tiga skenario kanal sesuai.
  - axe tanpa pelanggaran, tanpa galat konsol/CSP, dan tanpa luapan di 375 px.
- **Batasan:**
  - Model selfish mining mengabaikan jeda jaringan dan efek retarget.
  - Kapasitas adalah batas atas kasar (semua blok penuh, transaksi seragam).
  - Simulasi kanal tanpa fee, HTLC, anchor output, atau transaksi nyata.
  - Status BIP54 ditulis sesuai teks BIP saat pemeriksaan: “Complete”, belum aktif di mainnet. Periksa ulang bila berubah.
  - Visual 3D level ini: SIMULASI "jaringan jujur vs penyerang" (double spend dan selfish mining langkah demi langkah); lihat `docs\tahap5-visual-level.md` bagian 9.
