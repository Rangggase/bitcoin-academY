// Alat dokumentasi: screenshot untuk README (docs/screenshots/readme). Build produksi + backend lokal (data harga Modul 4
// adalah data publik baca-saja lewat backend). Semua level dibuka lewat progres lokal tiruan; tidak ada kunci, seed, atau
// siaran yang dipakai.
// Pakai: backend 8010 + `vite preview` 4173 (ACADEMY_API=http://127.0.0.1:8010), lalu
//   $env:PLAYWRIGHT_BROWSERS_PATH="0"; node tools/screenshots-readme.mjs
import { mkdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium, devices } from "playwright";

const BASE = process.env.ACADEMY_URL ?? "http://127.0.0.1:4173/";
const OUT = fileURLToPath(new URL("../../docs/screenshots/readme/", import.meta.url));
mkdirSync(OUT, { recursive: true });
const META = JSON.parse(readFileSync(new URL("../src/content/meta.ts", import.meta.url), "utf8").replace(/^[\s\S]*?= \[/, "[").replace(/;\s*$/, ""));
const progress = JSON.stringify(Object.fromEntries(META.map((x) => [`${x.module}/${x.level}`, { quizBest: 1, checklist: Object.fromEntries(x.checklistIds.map((i) => [i, true])), exercises: Object.fromEntries(x.exerciseIds.map((i) => [i, true])) }])));
const VISUAL = JSON.stringify({ quality: "high", motion: "normal", bloom: true, grain: true, parallax: true, reading: false, devFps: false });

const SHOTS = [
  ["landing", "#/", null],
  ["peta-modul", "#/peta", null],
  ["m1-pemula-rantai-blok", "#/modul/m1/pemula", null],
  ["m2-mahir-kurva-eliptik", "#/modul/m2/mahir", null],
  ["m3-mahir-mempool", "#/modul/m3/mahir", null],
  ["m4-expert-monte-carlo", "#/modul/m4/expert", null],
  ["ponsel-m2-pemula", "#/modul/m2/pemula", "phone"],
];

// Panaskan cache harga backend dulu: tarikan pertama dari sumber publik bisa lebih lama dari batas waktu halaman.
const warm = await fetch(`${BASE}api/price/history?range=max`, { signal: AbortSignal.timeout(120000) }).then((r) => r.status, (e) => String(e));
console.log(`data harga (Modul 4): ${warm}`);

const b = await chromium.launch({ args: ["--enable-gpu", "--use-angle=d3d11", "--ignore-gpu-blocklist"] });
for (const [name, hash, kind] of SHOTS) {
  const ctx = await b.newContext(kind === "phone" ? { ...devices["Pixel 7"] } : { viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(([st, vis]) => { localStorage.setItem("bitcoin-academy:progress:v1", st); localStorage.setItem("bitcoin-academy:visual:v1", vis); }, [progress, VISUAL]);
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(String(e)));
  await page.goto(BASE + hash);
  await page.waitForFunction(() => { const c = document.querySelector("canvas.scene:not([hidden])"); return !document.querySelector(".widget-slot") && c?.dataset.warmMs && c.dataset.flying !== "true"; }, null, { timeout: 60000 });
  await page.waitForLoadState("networkidle", { timeout: 30000 }).catch(() => {});
  if (kind === "phone") await page.locator("#lr-tab-visual").tap().catch(() => {});
  await page.mouse.move(720, 450);
  await page.waitForTimeout(2500); // animasi masuk dan data selesai digambar
  await page.screenshot({ path: `${OUT}${name}.jpg`, type: "jpeg", quality: 82 });
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  console.log(`${name}: galat ${errs.length}, luapan horizontal ${over}px`);
  await ctx.close();
}
await b.close();
