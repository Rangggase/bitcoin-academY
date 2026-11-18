# CATATAN

1. **Jaringan uji belum ditetapkan.** Diputuskan di awal Modul 3 setelah memeriksa dokumentasi dan status explorer/faucet signet vs testnet4. Dari lingkungan pengembangan, explorer testnet sebelumnya tidak terjangkau, jadi pemeriksaan itu butuh koneksi yang berfungsi atau pengecekan manual Anda.
2. **`bitcoin-lab\stage3-pemantau\app.py`** punya perubahan belum di-commit (bukan dari saya). Menunjukkan tautan explorer `.../testnet/...` yang masih mengasumsikan testnet3. Perlu ditinjau sebelum dipakai ulang. Tidak diubah.
3. **Versi dependensi frontend** sangat baru (TypeScript 7, Vite 8, Vitest 5). Dikunci oleh `package-lock.json`.
4. **Dev server** `npm run dev` hanya mendengarkan di `127.0.0.1`. Preview Browser pane memerlukan `.claude\launch.json` di `D:\new another projecte` (di luar proyek), jadi saya menjalankan Vite langsung.
5. Belum dibuat: Mahir/Expert Modul 1; Modul 3 dan 4 seluruhnya. Level tanpa konten tampil "Belum tersedia" dan tetap terkunci.
6. **Fixture vektor BIP** di `frontend\src\core\fixtures\` diambil dari teks resmi BIP (github.com/bitcoin/bips) dan dikonversi ke JSON; bila BIP diperbarui, periksa ulang. Alamat/hrp mainnet hanya ada di fixture dan tes vektor, tidak di UI.
