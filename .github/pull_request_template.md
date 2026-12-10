## Ringkasan
<!-- Apa yang berubah dan kenapa. -->

## Cara menguji
<!-- Perintah atau langkah manual; sertakan screenshot desktop dan ponsel untuk perubahan tampilan. -->

## Daftar periksa
- [ ] `npm.cmd test` dan `npm.cmd run build` lulus (folder `frontend`)
- [ ] `python -m pytest -q` lulus (folder `backend`), bila backend berubah
- [ ] Skrip `frontend/tools/check-*.mjs` yang relevan lulus, bila antarmuka atau 3D berubah
- [ ] Hanya jaringan uji; kunci dan seed tidak keluar dari memori tab
- [ ] Data yang bukan data sungguhan berlabel SIMULASI atau ILUSTRASI
- [ ] `npm.cmd run content-meta` dijalankan, bila judul/latihan/checklist level berubah
