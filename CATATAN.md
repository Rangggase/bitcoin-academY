# CATATAN

1. **Jaringan uji diputuskan (19 Nov 2026): signet default, testnet4 alternatif.** Lihat `docs\jaringan-uji.md`. Status explorer diuji nyata lewat API; status faucet hanya dibaca dari halaman publik dan **belum dibuktikan benar-benar mengirim koin** (saya tidak meminta koin). Informasi ini cepat basi; periksa ulang. Dari lingkungan pengembangan, explorer kini terjangkau (sebelumnya timeout); jika di mesin Anda gagal, periksa koneksi atau ganti jaringan di `backend\config\networks.json`.
2. **`bitcoin-lab\stage3-pemantau\app.py`** punya perubahan belum di-commit (bukan dari saya). Menunjukkan tautan explorer `.../testnet/...` yang masih mengasumsikan testnet3. Perlu ditinjau sebelum dipakai ulang. Tidak diubah.
3. **Versi dependensi frontend** sangat baru (TypeScript 7, Vite 8, Vitest 5). Dikunci oleh `package-lock.json`.
4. **Dev server** `npm run dev` hanya mendengarkan di `127.0.0.1`. Preview Browser pane memerlukan `.claude\launch.json` di `D:\new another projecte` (di luar proyek), jadi saya menjalankan Vite dan uvicorn langsung.
5. Belum dibuat: Mahir/Expert Modul 1; Menengah/Mahir/Expert Modul 3; Modul 4 seluruhnya. Level tanpa konten tampil "Belum tersedia" dan tetap terkunci.
6. **Fixture vektor BIP** di `frontend\src\core\fixtures\` diambil dari teks resmi BIP (github.com/bitcoin/bips) dan dikonversi ke JSON; bila BIP diperbarui, periksa ulang. Alamat/hrp mainnet hanya ada di fixture dan tes vektor, tidak di UI.
7. **Privasi pemeriksa alamat (Modul 3):** explorer pihak ketiga (mempool.space) melihat alamat yang diperiksa dan IP backend. Dijelaskan di UI dan materi. Log yang memuat alamat dimatikan di backend.
