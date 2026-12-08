// Regresi penuh antarmuka: menjalankan semua `tools/check-*.mjs` satu per satu, lalu audit axe semua level
// (`check-all-levels.mjs`, memakai server dev). Bagian 22 tahap 5: sebelumnya urutan ini hanya ada di skrip bash
// sementara milik asisten, sehingga pemilik proyek tidak bisa menjalankannya sendiri.
//
// Butuh tiga server yang sudah berjalan (lihat docs\status-proyek.md):
//   - backend di 127.0.0.1:8010
//   - build produksi: `npm.cmd run build`, lalu `vite preview` di 4173 dengan ACADEMY_API=http://127.0.0.1:8010
//   - server dev: `vite` di 5173 dengan ACADEMY_API=http://127.0.0.1:8010
// Pakai (PowerShell, dari folder frontend):
//   $env:PLAYWRIGHT_BROWSERS_PATH="0"; node tools/run-checks.mjs
//   ONLY=check-ui,check-rooms  → hanya skrip itu;  SKIP=check-interact-leak → lewati skrip itu
// Tidak ada permintaan ke luar 127.0.0.1 dari skrip ini; skrip check-* sendiri me-mock /api bila perlu.
import { spawn } from "node:child_process";
import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const PREVIEW = process.env.ACADEMY_URL ?? "http://127.0.0.1:4173/";
const DEV = process.env.ACADEMY_DEV_URL ?? "http://127.0.0.1:5173/";
const list = (v) => (v ? v.split(",").map((x) => x.trim()).filter(Boolean) : []);
const ONLY = list(process.env.ONLY), SKIP = list(process.env.SKIP);
const LONG = { "check-interact-leak": 1200, "check-all-levels": 600 }; // detik
const want = (n) => (!ONLY.length || ONLY.includes(n)) && !SKIP.includes(n);

async function up(url) {
  try { const r = await fetch(new URL("api/config", url), { signal: AbortSignal.timeout(5000) }); return r.status; } catch { return 0; }
}

function run(file, env, seconds) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const p = spawn(process.execPath, [file], { env: { ...process.env, PLAYWRIGHT_BROWSERS_PATH: process.env.PLAYWRIGHT_BROWSERS_PATH ?? "0", ...env }, stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    p.stdout.on("data", (d) => { out += d; });
    p.stderr.on("data", (d) => { out += d; });
    const timer = setTimeout(() => { out += `\n(waktu habis setelah ${seconds} dtk)`; p.kill(); }, seconds * 1000);
    p.on("close", (code) => {
      clearTimeout(timer);
      const lines = out.trim().split(/\r?\n/);
      resolve({ code, last: lines.at(-1) ?? "", fails: lines.filter((l) => l.startsWith("✘")).slice(0, 5), sec: Math.round((Date.now() - t0) / 1000) });
    });
  });
}

const files = readdirSync(new URL(".", import.meta.url)).filter((f) => /^check-.*\.mjs$/.test(f)).sort();
const main = files.filter((f) => f !== "check-all-levels.mjs").map((f) => f.replace(/\.mjs$/, "")).filter(want);
const withLevels = want("check-all-levels");

const sPrev = await up(PREVIEW), sDev = withLevels ? await up(DEV) : 200;
if (sPrev !== 200 || sDev !== 200) {
  console.log(`Server belum siap: ${PREVIEW}api/config → ${sPrev || "tidak terjangkau"}${withLevels ? `, ${DEV}api/config → ${sDev || "tidak terjangkau"}` : ""}.`);
  console.log("Jalankan backend (8010), vite preview (4173) dan vite dev (5173) dengan ACADEMY_API=http://127.0.0.1:8010. Lihat docs\\status-proyek.md.");
  process.exit(2);
}

const results = [];
for (const n of main) {
  const r = await run(fileURLToPath(new URL(`${n}.mjs`, import.meta.url)), { ACADEMY_URL: PREVIEW }, LONG[n] ?? 400);
  const frac = r.last.match(/(\d+)\/(\d+)/); // baris terakhir "N/M lulus": N harus sama dengan M
  const ok = r.code === 0 && !r.fails.length && (!frac || frac[1] === frac[2]);
  results.push({ n, ok });
  console.log(`${ok ? "✔" : "✘"} ${n.padEnd(22)} ${String(r.sec).padStart(4)} dtk  ${r.last}`);
  for (const f of r.fails) console.log(`      ${f}`);
}
if (withLevels) {
  const r = await run(fileURLToPath(new URL("check-all-levels.mjs", import.meta.url)), { ACADEMY_URL: DEV }, LONG["check-all-levels"]);
  const ok = r.code === 0 && /^16\/16 level lulus/.test(r.last);
  results.push({ n: "check-all-levels", ok });
  console.log(`${ok ? "✔" : "✘"} ${"check-all-levels".padEnd(22)} ${String(r.sec).padStart(4)} dtk  ${r.last}`);
}
const pass = results.filter((x) => x.ok).length;
console.log(`\n${pass}/${results.length} skrip lulus`);
process.exit(pass === results.length ? 0 : 1);
