import { defineConfig } from "vite";

// Dev server hanya di localhost. Permintaan /api diteruskan ke FastAPI (port 8000).
// Kunci privat dan seed TIDAK pernah lewat /api.
export default defineConfig({
  server: { host: "127.0.0.1", port: 5173, proxy: { "/api": "http://127.0.0.1:8000" } },
  test: { environment: "node", include: ["src/**/*.test.ts"] },
});
