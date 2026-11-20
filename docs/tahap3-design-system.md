# Tahap 3: Design system dan katalog komponen, laporan

Status: **selesai, menunggu persetujuan Anda** sebelum tahap 4 (peta modul dan transisi ruang).
Tanggal: 20 Nov 2026. Katalog dapat dibuka di aplikasi: `#/katalog` (tautan di footer, atau Ctrl+K → "katalog").

## Komponen (frontend/src/components/)
| Komponen | Berkas | Catatan aksesibilitas / keamanan |
|---|---|---|
| Ikon (Lucide, ISC, per ikon) | `icon.ts` | dekoratif `aria-hidden`, atau `role="img"` + label |
| Tombol: utama, sekunder, bahaya, momen penting (oranye) | `ui.ts` | tinggi ≥ 44 px, fokus cyan 2 px, nonaktif tidak bisa diklik |
| Panel HUD (kaca/padat, chamfer, indikator koordinat) | `ui.ts` | koordinat wajib dari data nyata atau label status |
| Badge status (nyata/simulasi/ilustrasi/ok/peringatan/gagal/terkunci) | `ui.ts` | selalu ikon + teks, tidak hanya warna |
| Kartu data (nilai, satuan, status, sumber, waktu) | `ui.ts` | angka tabular monospace |
| Tab | `ui.ts` | pola ARIA tabs, roving tabindex, panah/Home/End |
| Modal fokus penuh | `modal.ts` | `<dialog>` bawaan, Esc menutup, fokus kembali ke pembuka, scene 3D diredupkan |
| Konfirmasi siaran | `modal.ts` | ringkasan jaringan/penerima/jumlah/fee/total; aktif hanya setelah centang **dan** ketik kata; tidak pernah menyiarkan sendiri (memanggil `onConfirm` pemanggil) |
| Kolom rahasia (seed/kunci uji) | `secretField.ts` | isi **tidak ada di DOM** sampai "Tampilkan"; tertutup lagi saat tab disembunyikan atau batas waktu; tanpa tombol salin; peringatan HANYA UNTUK TESTNET selalu terlihat |
| Command palette (Ctrl+K) | `commandPalette.ts` | pola ARIA combobox + listbox; halaman, modul, level (gembok bila terkunci), istilah glosarium |
| Loader "kubus yang sedang ditambang" | `feedback.ts` | nonce + SHA-256 ganda sungguhan; progres dari langkah nyata (di landing: modul 3D → data peta → menyusun scene) |
| Umpan balik galat/sukses | `feedback.ts` | galat: getaran + sebab + cara memperbaiki; sukses: satu kilatan oranye; keduanya ikon + teks |
| Pengaturan visual | `settingsDialog.ts` | (dari tahap 2) |

Logika murni (`logic.ts`) diuji unit: navigasi tab, skor pencarian palette (tidak peka huruf besar/aksen, semua kata wajib), placeholder rahasia, hash loader, progres langkah.

## Halaman katalog (`#/katalog`, dimuat malas, 6,9 KB gzip)
Warna (rasio kontras dihitung langsung dari token), permukaan, tipografi, gerak (token + contoh), tombol, panel HUD, status & kartu data, tab, modal, konfirmasi siaran (DEMO), kolom rahasia (vektor uji publik BIP39), loader & umpan balik, glif hash (ketik teks → glif + jumlah jari-jari yang berubah), ikon. Semua contoh yang bukan data nyata berlabel DEMO.

## Hasil uji (build produksi, CSP aktif)
- **Unit:** 458 tes frontend lulus (termasuk penjaga keamanan baru: komponen rahasia/modal tidak memakai jaringan, penyimpanan, log, atau `location`; modal siaran memeriksa kesiapan sebelum `onConfirm`; kolom rahasia tanpa clipboard). Backend 97 tes (tidak berubah).
- **UI end-to-end** (`tools/check-ui.mjs`, Playwright): **21/21 lulus**: axe tanpa pelanggaran di 8 rute; tab (panah, Home/End, satu tab dalam urutan Tab); modal (fokus di dalam, Esc, fokus kembali); konfirmasi siaran (nonaktif sampai centang + `SIARKAN` persis); kolom rahasia (tidak di DOM sebelum Tampilkan, hilang saat Sembunyikan, tidak di judul/URL); command palette (Ctrl+K → cari → Enter → glosarium terisi); badge TESTNET di tiap halaman; tanpa galat konsol/pelanggaran CSP; tanpa permintaan ke host luar; tanpa permintaan penyiaran.
- **Lighthouse 13.6** (Chromium Playwright, GPU asli; mobile = emulasi + CPU diperlambat 4×):

| Halaman | Performa | Aksesibilitas | Best practices | LCP | CLS | TBT |
|---|---|---|---|---|---|---|
| Landing, desktop | 73 | 100 | 100 | 0,21 s | 0,001 | 737 ms |
| Landing, mobile | 71 | 100 | 100 | 0,76 s | 0,006 | 1.960 ms |
| Katalog, desktop | 98 | 100 | 100 | 0,21 s | 0 | 133 ms |
| Katalog, mobile | 93 | 100 | 100 | 2,18 s | 0,001 | 198 ms |

- **Layout:** tanpa luapan horizontal di 375/768/1440 px untuk katalog, glosarium, modul, level, keamanan, dan landing (diuji otomatis). Screenshot: `docs/screenshots/tahap3/` dan `docs/screenshots/tahap3-landing/`.
- **Bundle:** JS awal 158,8 KB gzip (anggaran 250 KB); katalog 6,9 KB dan three.js 156,9 KB dimuat malas.

## Perbaikan selama tahap ini
1. **TBT landing** (Lighthouse desktop 1.490 → ±700 ms): scene dibangun saat browser senggang (`requestIdleCallback`), pembangunan dipecah dengan jeda ke thread utama, shader dikompilasi asinkron (`compileAsync`), posisi partikel transaksi dipindah ke vertex shader (tidak lagi dihitung CPU tiap frame).
2. **404 favicon** (best practices 96 → 100): favicon SVG buatan sendiri (kubus geometris), tanpa aset pihak ketiga.
3. **axe `label-content-name-mismatch`:** tombol cari kini memakai teks terlihat "Cari" sebagai nama.
4. **Luapan di 375 px** dari baris hex panjang di katalog; dipenggal.
5. **Garis fokus** mengelilingi seluruh `<main>` setelah navigasi; fokus tetap dipindah (untuk pembaca layar) tanpa garis.
6. Header ponsel kini satu baris navigasi: tombol Cari dan Pengaturan menjadi ikon (teks tetap tersedia untuk pembaca layar).

## Belum diverifikasi / keterbatasan
- **TBT landing di mobile (1,96 s)** masih di atas angka "baik" Lighthouse, sebagian besar dari inisialisasi WebGL (kompilasi shader di GPU process) dan parsing JS awal. LCP dan CLS sudah dalam target. INP nyata belum diukur (Lighthouse navigasi hanya memberi TBT sebagai proksi). Langkah lanjutan yang mungkin: memecah konten level per rute (JS awal), dan menunda scene di perangkat sentuh sampai interaksi pertama.
- **Modal konfirmasi siaran belum dipasang** ke widget transaksi Modul 3 (yang masih memakai gerbang lama: centang + kata, tetap aman). Pemasangan dijadwalkan bersama visual Modul 3 agar tidak mengubah alur yang sudah teruji di tengah tahap ini.
- **Kolom rahasia belum dipasang** ke widget Modul 2 (yang menampilkan seed/kunci uji di DOM sejak awal, sesuai perilaku lama). Dijadwalkan bersama visual Modul 2.
- Uji hanya di Chromium; pembaca layar nyata (NVDA/JAWS) belum diuji, hanya axe dan pola ARIA.
- Lighthouse membawa dependensi `@sentry/node`; pelaporan galat Lighthouse **dimatikan** (`--no-enable-error-reporting`), dan ini hanya alat pengembangan, tidak masuk aplikasi.
