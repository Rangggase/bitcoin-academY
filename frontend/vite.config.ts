import { defineConfig, type Plugin } from "vite";

// Dev server hanya di localhost. Permintaan /api diteruskan ke FastAPI.
// Alamat backend bisa diganti lewat variabel lingkungan ACADEMY_API (bawaan http://127.0.0.1:8000),
// berguna bila port 8000 dipakai proyek lain. Kunci privat dan seed TIDAK pernah lewat /api.
const api = process.env.ACADEMY_API ?? "http://127.0.0.1:8000";

// Content Security Policy ketat untuk hasil BUILD: tanpa unsafe-eval/unsafe-inline, tanpa skrip pihak ketiga,
// koneksi hanya ke asal sendiri (backend lewat /api). Mode dev tidak memakai ini karena Vite menyisipkan <style> untuk HMR.
// frame-ancestors tidak berlaku di meta tag; bila backend menyajikan frontend, kirim juga sebagai header HTTP.
export const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join("; ");

const cspPlugin = (): Plugin => ({
  name: "academy-csp",
  apply: "build",
  transformIndexHtml: (html) => html.replace("<head>", `<head>\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`),
});

export default defineConfig({
  plugins: [cspPlugin()],
  server: { host: "127.0.0.1", port: 5173, proxy: { "/api": api } },
  preview: { host: "127.0.0.1", port: 4173, proxy: { "/api": api } },
  test: { environment: "node", include: ["src/**/*.test.ts"] },
  build: { reportCompressedSize: true, chunkSizeWarningLimit: 900 },
});
