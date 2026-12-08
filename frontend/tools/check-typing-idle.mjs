// Mode hemat saat mengetik (bagian 21–21c tahap 5). Build produksi (CSP aktif); semua /api/* DI-MOCK 404, jadi tidak ada
// permintaan jaringan sungguhan.
// 1. Perilaku `data-idle` di M2 Mahir (kolom pesan ECDSA): klik → aktif; satu ketikan → langsung hemat; tombol di luar
//    kolom teks → aktif; berhenti mengetik → diam; mengetik saat diam tidak membangunkan; gerak pointer → aktif.
// 2. Kualitas Otomatis, CPU 4×: mengetik 40 karakter (pointer digeser tiap 5 ketikan) tidak membuat pengatur kualitas
//    menurunkan kualitas dan membangun ulang scene (konteks WebGL baru). Build bagian 21 membangun ulang 2–3 dari 3 putaran.
// 3. Emulasi ponsel (Pixel 7, sentuh, tab Materi; bagian 21d): tap kolom → aktif; ketikan → hemat; berhenti → diam;
//    tap layar → aktif; tanpa bangun ulang scene. Papan ketik layar sungguhan TIDAK diemulasikan.
// 4. Lencana FPS mode pengembang (#dev-fps, bagian 22): tersembunyi bila "Tampilkan FPS" mati dan di landing (punya
//    #hud-fps); di level menampilkan FPS + aktif/hemat/diam mengikuti data-idle; lolos axe; di ponsel tanpa luapan.
// Pakai: `vite preview` (4173), lalu `$env:PLAYWRIGHT_BROWSERS_PATH="0"; node tools/check-typing-idle.mjs`
import { readFileSync } from "node:fs";
const axeSrc = readFileSync(new URL("../node_modules/axe-core/axe.min.js", import.meta.url), "utf8");
import { chromium, devices } from "playwright";

const BASE = process.env.ACADEMY_URL ?? "http://127.0.0.1:4173/";
const results = [];
const ok = (name, pass, detail = "") => { results.push(pass); console.log(`${pass ? "✔" : "✘"} ${name}${detail ? ` — ${detail}` : ""}`); };
const META = JSON.parse(readFileSync(new URL("../src/content/meta.ts", import.meta.url), "utf8").replace(/^[\s\S]*?= \[/, "[").replace(/;\s*$/, ""));
const progress = JSON.stringify(Object.fromEntries(META.map((x) => [`${x.module}/${x.level}`, { quizBest: 1, checklist: Object.fromEntries(x.checklistIds.map((i) => [i, true])), exercises: Object.fromEntries(x.exerciseIds.map((i) => [i, true])) }])));

const b = await chromium.launch({ args: ["--enable-gpu", "--use-angle=d3d11", "--ignore-gpu-blocklist"] });
async function open(hash, device = { viewport: { width: 1440, height: 900 } }, visual = { quality: "auto" }) {
  const ctx = await b.newContext(device);
  await ctx.route("**/api/**", (r) => r.fulfill({ status: 404, contentType: "application/json", body: "{}" }));
  await ctx.addInitScript(([st, vis]) => {
    localStorage.setItem("bitcoin-academy:progress:v1", st);
    localStorage.setItem("bitcoin-academy:visual:v1", vis);
    window.__ctx = 0; window.__ctxAt = [];
    const g = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (t, ...a) { if (/webgl/.test(t) && this.classList.contains("scene")) { window.__ctx++; window.__ctxAt.push(`${Math.round(performance.now())} idle=${this.dataset.idle}`); } return g.call(this, t, ...a); };
  }, [progress, JSON.stringify(visual)]);
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(String(e)));
  await page.goto(BASE + hash);
  // Tunggu gerbang shader DAN penerbangan kamera masuk level selesai: selama terbang scene selalu aktif.
  await page.waitForFunction(() => { const c = document.querySelector("canvas.scene:not([hidden])"); return !document.querySelector(".widget-slot") && c?.dataset.warmMs && c.dataset.flying !== "true"; }, null, { timeout: 60000 });
  const idle = () => page.evaluate(() => { const c = document.querySelector("canvas.scene"); return c.dataset.flying === "true" ? `${c.dataset.idle} (kamera terbang)` : c.dataset.idle; });
  // data-idle ditulis di frame berikutnya, dan frame ditahan selama kompilasi shader: tunggu sampai `want` (maks. ms).
  const idleIs = async (want, ms = 1000) => { const t0 = Date.now(); let v = await idle(); while (v !== want && Date.now() - t0 < ms) { await page.waitForTimeout(50); v = await idle(); } return v; };
  return { ctx, page, errs, idle, idleIs };
}

// 1. Perilaku
{
  const { ctx, page, errs, idle, idleIs } = await open("#/modul/m2/mahir");
  await page.evaluate(() => { window.__ev = []; for (const t of ["scroll", "wheel", "pointermove", "pointerdown", "touchstart", "keydown", "visibilitychange", "resize"]) addEventListener(t, (e) => window.__ev.push(`${Math.round(performance.now())} ${t} ${e.target?.id || e.target?.nodeName || "window"}`), true); });
  const input = page.locator("#dsa-msg");
  await input.scrollIntoViewIfNeeded();
  await input.click();
  { const v = await idleIs("aktif"); ok("klik kolom teks (pointer) → aktif", v === "aktif", v); }
  await page.keyboard.type("a");
  { const v = await idleIs("hemat"); ok("satu ketikan di kolom teks → langsung hemat (≤ 1 dtk, bukan 4 dtk)", v === "hemat", v); }
  await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
  await page.keyboard.press("Shift");
  { const v = await idleIs("aktif"); ok("tombol di luar kolom teks → aktif lagi", v === "aktif", v); }
  // 600 ms: data-idle hanya ditulis saat frame digambar, dan frame ditahan selama kompilasi shader (bagian 21).
  await input.focus(); await page.keyboard.type("b"); await page.waitForTimeout(600);
  { const st = await idle(); ok("mengetik lagi (fokus lewat keyboard) → hemat", st === "hemat", st === "hemat" ? st : `${st}; event: ${await page.evaluate(() => window.__ev.slice(-8).join(" | "))}`); }
  // Animasi kurva yang diputar ulang oleh ketikan (±1,4 dtk, 30 FPS), lalu IDLE_STOP_MS − IDLE_FULL_MS = 11 dtk.
  await page.waitForTimeout(13000);
  { const v = await idleIs("diam"); ok("berhenti mengetik ±13 dtk → diam (render berhenti)", v === "diam", v); }
  await page.keyboard.type("c"); await page.waitForTimeout(300);
  ok("mengetik saat diam tidak kembali aktif", (await idle()) !== "aktif", await idle());
  await page.mouse.move(700, 400);
  { const v = await idleIs("aktif"); ok("gerak pointer → aktif", v === "aktif", v); }
  ok("lencana FPS tersembunyi bila \"Tampilkan FPS\" mati", await page.locator("#dev-fps").isHidden());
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
  const when = await page.evaluate(() => window.__ctxAt.slice(-2).join(", ") + ` (kini ${Math.round(performance.now())})`);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
  ok(`${name}: mengetik 40 karakter (CPU 4×, kualitas Otomatis) tanpa bangun ulang scene`, rebuilt === 0, `konteks WebGL baru ${rebuilt}${rebuilt ? `; ${when}` : ""}`);
  ok(`${name}: scene hemat selama mengetik`, seen.size === 1 && seen.has("hemat"), [...seen].join("/"));
  ok(`${name}: tanpa galat halaman`, errs.length === 0, errs.slice(0, 2).join(" | "));
  await ctx.close();
}

// 3. Emulasi ponsel
{
  const { ctx, page, errs, idle, idleIs } = await open("#/modul/m2/mahir", devices["Pixel 7"]);
  const c0 = await page.evaluate(() => window.__ctx);
  await page.locator("#lr-tab-materi").tap();
  const input = page.locator("#dsa-msg");
  await input.scrollIntoViewIfNeeded();
  await input.tap();
  { const v = await idleIs("aktif"); ok("ponsel: tap kolom teks → aktif", v === "aktif", v); }
  await page.keyboard.type("a");
  { const v = await idleIs("hemat"); ok("ponsel: satu ketikan → langsung hemat (≤ 1 dtk)", v === "hemat", v); }
  const seen = new Set();
  for (let i = 0; i < 20; i++) { await page.keyboard.type("x"); await page.waitForTimeout(150); if (i % 5 === 4) seen.add(await idle()); }
  ok("ponsel: hemat selama mengetik 20 karakter", seen.size === 1 && seen.has("hemat"), [...seen].join("/"));
  const t0 = Date.now();
  while (Date.now() - t0 < 16000 && (await idle()) !== "diam") await page.waitForTimeout(250);
  ok("ponsel: berhenti mengetik → diam dalam 16 dtk", (await idle()) === "diam", `${await idle()} setelah ${Date.now() - t0} ms`);
  await page.touchscreen.tap(200, 300);
  { const v = await idleIs("aktif"); ok("ponsel: tap layar → aktif", v === "aktif", v); }
  const rebuilt = (await page.evaluate(() => window.__ctx)) - c0;
  ok("ponsel: tanpa bangun ulang scene dan tanpa galat halaman", rebuilt === 0 && errs.length === 0, `konteks baru ${rebuilt}, galat ${errs.length}`);
  await ctx.close();
}

// 4. Lencana FPS mode pengembang
{
  const DEV = { quality: "auto", devFps: true };
  const { ctx, page, errs, idle } = await open("#/modul/m2/mahir", undefined, DEV);
  const badge = page.locator("#dev-fps");
  const txt = async () => ((await badge.isVisible()) ? (await badge.textContent()) ?? "" : "(tersembunyi)");
  const until = async (re, ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms && !re.test(await txt())) await page.waitForTimeout(200); return txt(); };
  await page.mouse.move(700, 400);
  let t = await until(/^\d+ FPS.* · aktif$/, 3000);
  ok("lencana: level menampilkan FPS · aktif", /^\d+ FPS.* · aktif$/.test(t), t);
  const input = page.locator("#dsa-msg");
  await input.scrollIntoViewIfNeeded(); await input.click(); await page.waitForTimeout(100);
  await page.keyboard.type("abc");
  t = await until(/hemat \(maks\. 30 FPS\)$/, 1500);
  ok("lencana: mengetik → hemat", /hemat \(maks\. 30 FPS\)$/.test(t) && (await idle()) === "hemat", `${t} / data-idle ${await idle()}`);
  t = await until(/^diam · render berhenti$/, 16000);
  ok("lencana: berhenti → diam · render berhenti", t === "diam · render berhenti" && (await idle()) === "diam", `${t} / data-idle ${await idle()}`);
  await page.evaluate(axeSrc);
  const v = await page.evaluate(async () => (await window.axe.run(document, { resultTypes: ["violations"] })).violations.map((x) => `${x.id}×${x.nodes.length}: ${x.nodes[0].target.join(" ")}`));
  ok("lencana: halaman level dengan lencana lolos axe", v.length === 0, v.join(" | "));
  await page.mouse.move(650, 420);
  t = await until(/ · aktif$/, 3000);
  ok("lencana: gerak pointer → aktif lagi", / · aktif$/.test(t), t);
  await page.goto(BASE + "#/");
  await page.waitForTimeout(1500);
  ok("lencana: landing memakai HUD sendiri (#dev-fps tersembunyi, #hud-fps ada)", (await badge.isHidden()) && (await page.locator("#hud-fps").count()) === 1, await txt());
  await page.goto(BASE + "#/peta");
  t = await until(/FPS.* · (aktif|hemat)/, 8000);
  ok("lencana: peta modul menampilkan lencana", /FPS.* · (aktif|hemat)/.test(t), t);
  ok("lencana: tanpa galat halaman", errs.length === 0, errs.slice(0, 2).join(" | "));
  await ctx.close();
}
{
  const { ctx, page, errs } = await open("#/modul/m2/mahir", devices["Pixel 7"], { quality: "auto", devFps: true });
  const badge = page.locator("#dev-fps");
  await page.locator("#lr-tab-materi").tap();
  await page.waitForTimeout(1200);
  const box = await badge.boundingBox();
  const vw = await page.evaluate(() => innerWidth);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok("lencana ponsel: tampil, di dalam layar, tanpa luapan horizontal", !!box && box.x >= 0 && box.x + box.width <= vw && over <= 0, box ? `x ${Math.round(box.x)}–${Math.round(box.x + box.width)} dari ${vw}, luapan ${over}` : "tidak tampil");
  ok("lencana ponsel: tanpa galat halaman", errs.length === 0, errs.slice(0, 2).join(" | "));
  await ctx.close();
}

await b.close();
console.log(`${results.filter(Boolean).length}/${results.length} lulus`);
process.exit(results.every(Boolean) ? 0 : 1);
