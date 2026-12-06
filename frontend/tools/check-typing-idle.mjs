// Mode hemat saat mengetik (bagian 21–21c tahap 5). Build produksi (CSP aktif); semua /api/* DI-MOCK 404, jadi tidak ada
// permintaan jaringan sungguhan.
// 1. Perilaku `data-idle` di M2 Mahir (kolom pesan ECDSA): klik → aktif; satu ketikan → langsung hemat; tombol di luar
//    kolom teks → aktif; berhenti mengetik → diam; mengetik saat diam tidak membangunkan; gerak pointer → aktif.
// 2. Kualitas Otomatis, CPU 4×: mengetik 40 karakter (pointer digeser tiap 5 ketikan) tidak membuat pengatur kualitas
//    menurunkan kualitas dan membangun ulang scene (konteks WebGL baru). Build bagian 21 membangun ulang 2–3 dari 3 putaran.
// Pakai: `vite preview` (4173), lalu `$env:PLAYWRIGHT_BROWSERS_PATH="0"; node tools/check-typing-idle.mjs`
import { readFileSync } from "node:fs";
import { chromium } from "playwright";

const BASE = process.env.ACADEMY_URL ?? "http://127.0.0.1:4173/";
const results = [];
const ok = (name, pass, detail = "") => { results.push(pass); console.log(`${pass ? "✔" : "✘"} ${name}${detail ? ` — ${detail}` : ""}`); };
const META = JSON.parse(readFileSync(new URL("../src/content/meta.ts", import.meta.url), "utf8").replace(/^[\s\S]*?= \[/, "[").replace(/;\s*$/, ""));
const progress = JSON.stringify(Object.fromEntries(META.map((x) => [`${x.module}/${x.level}`, { quizBest: 1, checklist: Object.fromEntries(x.checklistIds.map((i) => [i, true])), exercises: Object.fromEntries(x.exerciseIds.map((i) => [i, true])) }])));

const b = await chromium.launch({ args: ["--enable-gpu", "--use-angle=d3d11", "--ignore-gpu-blocklist"] });
async function open(hash) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.route("**/api/**", (r) => r.fulfill({ status: 404, contentType: "application/json", body: "{}" }));
  await ctx.addInitScript((st) => {
    localStorage.setItem("bitcoin-academy:progress:v1", st);
    localStorage.setItem("bitcoin-academy:visual:v1", JSON.stringify({ quality: "auto" }));
    window.__ctx = 0;
    const g = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (t, ...a) { if (/webgl/.test(t) && this.classList.contains("scene")) window.__ctx++; return g.call(this, t, ...a); };
  }, progress);
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(String(e)));
  await page.goto(BASE + hash);
  await page.waitForFunction(() => !document.querySelector(".widget-slot") && document.querySelector("canvas.scene:not([hidden])")?.dataset.warmMs, null, { timeout: 60000 });
  const idle = () => page.evaluate(() => document.querySelector("canvas.scene").dataset.idle);
  return { ctx, page, errs, idle };
}

// 1. Perilaku
{
  const { ctx, page, errs, idle } = await open("#/modul/m2/mahir");
  const input = page.locator("#dsa-msg");
  await input.scrollIntoViewIfNeeded();
  await input.click();
  ok("klik kolom teks (pointer) → aktif", (await idle()) === "aktif", await idle());
  await page.keyboard.type("a"); await page.waitForTimeout(200);
  ok("satu ketikan di kolom teks → langsung hemat", (await idle()) === "hemat", await idle());
  await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
  await page.keyboard.press("Shift"); await page.waitForTimeout(200);
  ok("tombol di luar kolom teks → aktif lagi", (await idle()) === "aktif", await idle());
  await input.focus(); await page.keyboard.type("b"); await page.waitForTimeout(200);
  ok("mengetik lagi (fokus lewat keyboard) → hemat", (await idle()) === "hemat", await idle());
  // Animasi kurva yang diputar ulang oleh ketikan (±1,4 dtk, 30 FPS), lalu IDLE_STOP_MS − IDLE_FULL_MS = 11 dtk.
  await page.waitForTimeout(13000);
  ok("berhenti mengetik ±13 dtk → diam (render berhenti)", (await idle()) === "diam", await idle());
  await page.keyboard.type("c"); await page.waitForTimeout(300);
  ok("mengetik saat diam tidak kembali aktif", (await idle()) !== "aktif", await idle());
  await page.mouse.move(700, 400); await page.waitForTimeout(200);
  ok("gerak pointer → aktif", (await idle()) === "aktif", await idle());
  ok("tanpa galat halaman (perilaku)", errs.length === 0, errs.slice(0, 2).join(" | "));
  await ctx.close();
}

// 2. Kualitas Otomatis, CPU 4×
for (const [name, hash, sel] of [["ECDSA (M2 Mahir)", "#/modul/m2/mahir", "#dsa-msg"], ["Schnorr (M2 Expert)", "#/modul/m2/expert", "#sc-msg"]]) {
  const { ctx, page, errs, idle } = await open(hash);
  await page.waitForTimeout(1500);
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  const input = page.locator(sel);
  await input.scrollIntoViewIfNeeded();
  await input.click();
  await page.keyboard.press("End");
  const c0 = await page.evaluate(() => window.__ctx);
  const seen = new Set();
  for (let i = 0; i < 40; i++) {
    if (i % 5 === 0) await page.mouse.move(600 + (i % 10) * 20, 450);
    await page.keyboard.type(String.fromCharCode(97 + (i % 26)));
    await page.waitForTimeout(150);
    if (i % 5 === 3) seen.add(await idle());
  }
  await page.waitForTimeout(1000);
  const rebuilt = (await page.evaluate(() => window.__ctx)) - c0;
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
  ok(`${name}: mengetik 40 karakter (CPU 4×, kualitas Otomatis) tanpa bangun ulang scene`, rebuilt === 0, `konteks WebGL baru ${rebuilt}`);
  ok(`${name}: scene hemat selama mengetik`, seen.size === 1 && seen.has("hemat"), [...seen].join("/"));
  ok(`${name}: tanpa galat halaman`, errs.length === 0, errs.slice(0, 2).join(" | "));
  await ctx.close();
}

await b.close();
console.log(`${results.filter(Boolean).length}/${results.length} lulus`);
process.exit(results.every(Boolean) ? 0 : 1);
