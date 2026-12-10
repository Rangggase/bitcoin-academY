# Panduan kontribusi

Terima kasih sudah ingin membantu. Bitcoin Academy berbahasa Indonesia: teks antarmuka, materi, dan komentar kode ditulis dalam bahasa Indonesia. Issue dan pull request boleh dalam bahasa Indonesia atau Inggris.

*English: contributions are welcome in Indonesian or English. Please read the safety rules below before opening a pull request; they are enforced by tests.*

## Aturan yang tidak bisa ditawar
Aturan ini melindungi pengguna dan sebagian besar dijaga tes otomatis (`frontend/src/guard.test.ts`, tes backend).

1. **Hanya jaringan uji.** Tidak ada dompet, alamat, atau transaksi jaringan utama. Data jaringan utama hanya statistik publik baca-saja di Modul 4.
2. **Kunci dan seed tidak pernah keluar dari memori tab.** Jangan masukkan ke URL, log, `localStorage`, atribut DOM, atau permintaan jaringan. Berkas kunci (`src/core/`, `*Widgets.ts` yang memegang kunci) tidak boleh mengimpor modul jaringan.
3. **Tidak ada siaran tanpa konfirmasi eksplisit** di UI, dan backend tetap menolak siaran secara bawaan.
4. **Tidak ada skrip pihak ketiga atau inline.** CSP produksi memakai `script-src 'self'` dan `connect-src 'self'`; browser hanya berbicara ke `/api` sendiri.
5. **Jujur soal data.** Apa pun yang bukan data sungguhan diberi label SIMULASI atau ILUSTRASI.
6. **Bukan saran investasi.** Modul 4 tidak boleh berisi rekomendasi beli/jual, sinyal, atau strategi trading.

## Menyiapkan lingkungan
Ikuti [Mulai cepat di README](README.md#mulai-cepat). Ringkasnya: backend FastAPI di port 8010, lalu frontend Vite dengan `ACADEMY_API=http://127.0.0.1:8010`.

## Sebelum membuka pull request
Jalankan yang juga dijalankan CI:
```powershell
cd frontend; npm.cmd test; npm.cmd run build
cd ..\backend; .\.venv\Scripts\python.exe -m pytest -q
```

Untuk perubahan antarmuka atau 3D, jalankan juga skrip Playwright yang relevan di `frontend/tools/check-*.mjs`, atau semuanya sekaligus:
```powershell
$env:PLAYWRIGHT_BROWSERS_PATH = "0"; node frontend/tools/run-checks.mjs
```
Skrip ini butuh backend 8010, `vite preview` 4173, dan `vite` dev 5173. Cara menyiapkannya ada di [`docs/status-proyek.md`](docs/status-proyek.md).

Hal lain yang perlu diingat:
- Setelah mengubah judul, latihan, atau checklist level, jalankan `npm.cmd run content-meta` lalu commit `src/content/meta.ts` yang dihasilkan.
- Commit `frontend/package-lock.json` hanya bila Anda memang mengubah dependensi.
- Akhir baris diatur `.gitattributes` (LF di repositori). Tidak perlu mengubah pengaturan git Anda.
- Perubahan tampilan sebaiknya disertai screenshot desktop dan ponsel di deskripsi PR.

## Gaya commit
Satu baris ringkas dalam bahasa Indonesia, diawali area yang diubah, misalnya:
```text
README: bagian Lisensi (MIT)
Tahap 5 bagian 21b: scene langsung hemat saat mengetik
```
Tambahkan paragraf penjelasan bila alasannya tidak jelas dari diff.

## Melaporkan masalah
- **Bug atau kesalahan materi:** buka issue dengan templat yang tersedia.
- **Celah keamanan:** jangan lewat issue publik; ikuti [`SECURITY.md`](SECURITY.md).

Dengan berkontribusi, Anda setuju kontribusi Anda dilisensikan di bawah [lisensi MIT](LICENSE) proyek ini.
