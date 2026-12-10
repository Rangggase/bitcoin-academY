# Menjalankan Bitcoin Academy (laptop dan HP)

Semua perintah di bawah untuk **PowerShell** di Windows. Editor apa pun bisa dipakai (VS Code, WebStorm, PyCharm), karena
aplikasi dijalankan dari terminal. Tidak ada instalasi global oleh proyek ini.

**Prasyarat:** Node.js 22 atau lebih baru, dan Python 3.

> Aplikasi ini hanya untuk belajar di **jaringan uji** (signet/testnet/regtest). Jangan pernah memasukkan kunci, seed,
> atau alamat dompet Bitcoin sungguhan (mainnet). Penyiaran transaksi dimatikan bawaan di backend.

## Persiapan pertama kali

Frontend:

```powershell
cd "D:\new another projecte\bitcoin-academy\frontend"
npm.cmd install
```

Backend. Lewati bagian ini bila folder `backend\.venv` sudah ada:

```powershell
cd "D:\new another projecte\bitcoin-academy\backend"
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt   # versi yang diuji; tanpa pytest: requirements.txt
```

`npm.cmd` dipakai (bukan `npm`) agar tidak terhalang execution policy PowerShell.

## A. Di laptop

Buka **dua terminal**.

**Terminal 1, backend.** Port 8010 dipakai karena port 8000 sering sudah dipakai aplikasi lain:

```powershell
cd "D:\new another projecte\bitcoin-academy"
.\backend\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8010
```

**Terminal 2, frontend:**

```powershell
cd "D:\new another projecte\bitcoin-academy\frontend"
$env:ACADEMY_API = "http://127.0.0.1:8010"; npm.cmd run dev
```

Buka **http://127.0.0.1:5173**. Untuk berhenti, tekan `Ctrl+C` di kedua terminal.

- Tanpa backend, Modul 1 dan 2 tetap berjalan. Modul 3, Modul 4, dan Capstone butuh backend dan internet. Backend hanya
  membaca data publik (explorer jaringan uji, harga) dan tidak pernah mengirim kunci atau seed.

## B. Di HP lewat Wi-Fi yang sama

Pakai build produksi: lebih ringan, dan Content Security Policy aktif seperti saat dirilis. Backend tetap dijalankan
seperti Terminal 1.

**Terminal 2:**

```powershell
cd "D:\new another projecte\bitcoin-academy\frontend"
npm.cmd run build
$env:ACADEMY_API = "http://127.0.0.1:8010"; npx.cmd vite preview --host 0.0.0.0 --port 4173
```

1. Cari alamat laptop dengan `ipconfig`, lalu lihat **IPv4 Address** di adaptor Wi-Fi (misalnya `192.168.1.5`).
2. Di HP, buka `http://192.168.1.5:4173` (ganti dengan alamat Anda).
3. Bila Windows Firewall bertanya, izinkan Node.js untuk **jaringan pribadi** saja. Bila HP tetap tidak bisa terhubung,
   periksa apakah profil Wi-Fi laptop "Publik"; itu pengaturan Windows Anda sendiri.

**Perlu diperhatikan:**
- Semua perangkat di Wi-Fi yang sama bisa membuka halaman ini. Pakai hanya di Wi-Fi rumah, jangan di Wi-Fi publik,
  dan tekan `Ctrl+C` setelah selesai. Backend tetap hanya mendengarkan di laptop (`127.0.0.1`); HP menjangkaunya lewat
  Vite.
- Lewat `http://192.168…` browser tidak mengizinkan clipboard, jadi tombol "Salin" hex transaksi menulis "Tidak bisa
  menyalin". Fitur kunci dan seed tetap berjalan (memakai `crypto.getRandomValues`, yang tersedia juga di HTTP).
- Tampilan 3D sudah dibuka di HP pemilik proyek lewat Wi-Fi (9 Des 2026) dan terasa lancar, tetapi FPS-nya belum
  diukur. Bila terasa berat, buka Pengaturan dan pilih kualitas **Rendah** atau **Mati (2D)**.
- **Mengecek kelancaran di HP:** buka Pengaturan, nyalakan **Tampilkan FPS**. Di halaman peta dan level, pojok kiri
  bawah menampilkan FPS dan keadaan render: `aktif` (hingga 60 FPS saat layar disentuh atau digulir), `hemat` (maks.
  30 FPS, misalnya saat mengetik di kolom teks), atau `diam · render berhenti` (tanpa aktivitas ±15 detik). Di halaman
  depan, FPS tampil di panel status scene.

**Alternatif Android lewat kabel USB.** Cara ini tidak lewat Wi-Fi dan tombol "Salin" ikut berfungsi:
1. Aktifkan USB debugging di HP, lalu sambungkan ke laptop.
2. Di Chrome laptop, buka `chrome://inspect`, klik **Port forwarding**, tambahkan `4173` → `localhost:4173`, lalu
   centang **Enable port forwarding**.
3. Di Chrome HP, buka `http://localhost:4173`.

Untuk iPhone, pakai cara Wi-Fi di atas.

## C. Dari editor

- **VS Code:** buka folder `bitcoin-academy`, lalu buka dua tab lewat **Terminal → New Terminal** dan jalankan
  perintah bagian A di masing-masing tab.
- **WebStorm:** buka folder `frontend`. Di `package.json`, klik ▶ di samping skrip `dev`, lalu tambahkan variabel
  lingkungan `ACADEMY_API=http://127.0.0.1:8010` di Run Configuration.
- **PyCharm:** buka folder `backend` dan pilih interpreter `backend\.venv\Scripts\python.exe`. Buat Run Configuration
  jenis Python dengan **Module name** `uvicorn`, **Parameters** `app.main:app --host 127.0.0.1 --port 8010`, dan
  working directory folder `backend`.

## Masalah umum

| Gejala | Penyebab dan cara memperbaiki |
|---|---|
| `npm : File ... cannot be loaded because running scripts is disabled` | Pakai `npm.cmd` dan `npx.cmd`, bukan `npm`/`npx`. |
| `Port 5173 is already in use` / `4173` | Server lain masih jalan. Tutup terminal lamanya, atau pakai port lain: `npm.cmd run dev -- --port 5174`. |
| Modul 3/4 menulis galat jaringan atau "backend tidak terjangkau" | Backend belum jalan, atau `ACADEMY_API` tidak diisi di terminal frontend. |
| Port 8000/8010 sudah dipakai | Jalankan backend di port lain (mis. 8020) dan isi `ACADEMY_API=http://127.0.0.1:8020`. |
| HP tidak bisa membuka halaman | Pastikan memakai `--host 0.0.0.0`, HP di Wi-Fi yang sama, dan firewall mengizinkan Node.js di jaringan pribadi. |

## Perintah lain

```powershell
npm.cmd test             # tes unit frontend (Vitest)
npm.cmd run build        # cek tipe + build produksi ke folder dist
```

```powershell
cd "D:\new another projecte\bitcoin-academy\backend"
.\.venv\Scripts\python.exe -m pytest -q   # tes backend
```

Pengaturan jaringan uji (signet bawaan, testnet4 alternatif): `backend\config\networks.json`, lihat
`docs\jaringan-uji.md`. Penyiaran transaksi baru aktif bila Anda sendiri menjalankan backend dengan
`$env:ACADEMY_ALLOW_BROADCAST = "1"`; lihat `docs\modul3.md` dan `docs\capstone.md` sebelum melakukannya.
