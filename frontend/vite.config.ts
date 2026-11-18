import { defineConfig } from "vite";

// Dev server hanya di localhost. Permintaan /api diteruskan ke FastAPI.
// Alamat backend bisa diganti lewat variabel lingkungan ACADEMY_API (bawaan http://127.0.0.1:8000),
// berguna bila port 8000 dipakai proyek lain. Kunci privat dan seed TIDAK pernah lewat /api.
const api = process.env.ACADEMY_API ?? "http://127.0.0.1:8000";

export default defineConfig({
  server: { host: "127.0.0.1", port: 5173, proxy: { "/api": api } },
  test: { environment: "node", include: ["src/**/*.test.ts"] },
});
