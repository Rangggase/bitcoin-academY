// Uji ruang 3D dan transisi (pengembangan saja) terhadap build produksi: satu canvas bersama, penerbangan kamera,
// fade saat gerakan dikurangi, klik/keyboard ke stasiun, tooltip level terkunci, kebocoran 20 siklus, axe, screenshot.
// Pakai: `npx.cmd vite preview` lalu `$env:PLAYWRIGHT_BROWSERS_PATH="0"; node tools/check-rooms.mjs [folder-screenshot]`
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";

const BASE = process.env.ACADEMY_URL ?? "http://127.0.0.1:4173/";
const shots = process.argv[2];
if (shots) mkdirSync(shots, { recursive: true });
const axeSrc = readFileSync(new URL("../node_modules/axe-core/axe.min.js", import.meta.url), "utf8");
const results = [];
const ok = (name, pass, detail = "") => { results.push(pass); console.log(`${pass ? "✔" : "✘"} ${name}${detail ? ` — ${detail}` : ""}`); };
const browser = await chromium.launch({ args: ["--enable-gpu", "--use-angle=d3d11", "--ignore-gpu-blocklist"] });

async function session(opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...opts });
  const page = await ctx.newPage();
  const errors = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.addInitScript(() => localStorage.setItem("bitcoin-academy:visual:v1", JSON.stringify({ quality: "medium", motion: "normal", bloom: true, grain: false, parallax: true, reading: false, devFps: true })));
  return { ctx, page, errors };
}
const canvasState = (page) => page.evaluate(() => {
  const c = [...document.querySelectorAll("canvas.scene")];
  const v = c.find((x) => !x.hidden);
  return { n: c.length, room: v?.dataset.room ?? "", flying: v?.dataset.flying ?? "", geo: Number(v?.dataset.geometries ?? 0), hidden: !v };
});
/** Navigasi lalu ukur: apakah terbang, berapa lama, dan ruang akhirnya. */
async function flyTo(page, hash) {
  const t0 = Date.now();
  await page.evaluate((h) => { location.hash = h; }, hash);
  let flew = false, start = 0, end = 0;
  for (let i = 0; i < 80; i++) {
    const s = await canvasState(page);
    if (s.flying === "true" && !flew) { flew = true; start = Date.now(); }
    if (flew && s.flying === "false") { end = Date.now(); break; }
    await page.waitForTimeout(30);
  }
  void t0;
  return { flew, ms: end ? end - start : null, state: await canvasState(page) };
}

{
  const { ctx, page, errors } = await session();
  await page.goto(BASE + "#/");
  await page.waitForFunction(() => document.querySelector("canvas.scene:not([hidden])")?.dataset.room === "core", null, { timeout: 30000 });
  ok("Landing: ruang inti di canvas bersama", true);
  await page.waitForTimeout(1500);
  if (shots) await page.screenshot({ path: `${shots}/1440-landing.jpg`, type: "jpeg", quality: 75 });

  let r = await flyTo(page, "#/peta");
  ok("Landing → Peta: kamera terbang, lalu berhenti di ruang orbit", r.flew && r.state.room === "orbit", `${r.ms} ms`);
  const fd = await page.evaluate(() => { const c = document.querySelector("canvas.scene:not([hidden])"); return { anim: Number(c?.dataset.flightMs), wall: Number(c?.dataset.flightWallMs) }; });
  ok("Durasi animasi penerbangan 1,2–1,8 s", fd.anim >= 1200 && fd.anim <= 1800, `animasi ${fd.anim} ms, waktu dinding ${fd.wall} ms, terukur dari luar ${r.ms} ms`);
  ok("Tetap satu canvas 3D", r.state.n === 1, String(r.state.n));
  await page.waitForTimeout(600);
  const labels = await page.locator(".station-label:not([hidden])").count();
  ok("Peta: 4 label stasiun mengikuti posisi 3D", labels === 4, String(labels));
  if (shots) await page.screenshot({ path: `${shots}/1440-peta.jpg`, type: "jpeg", quality: 75 });

  // Keyboard: Tab ke daftar stasiun = menyorot stasiun 3D; Enter masuk ruang modul.
  await page.locator(".station-item").first().focus();
  await page.keyboard.press("Enter");
  r = { flew: false };
  for (let i = 0; i < 40 && !r.flew; i++) { const s = await canvasState(page); if (s.flying === "true") r.flew = true; await page.waitForTimeout(50); }
  await page.waitForTimeout(1900);
  ok("Peta → Modul 1 lewat keyboard: terbang ke stasiun", r.flew && page.url().endsWith("#/modul/m1"));
  if (shots) await page.screenshot({ path: `${shots}/1440-modul-m1.jpg`, type: "jpeg", quality: 75 });

  // Tooltip level terkunci (fokus keyboard)
  await page.locator(".lv-locked").first().focus();
  await page.waitForTimeout(250);
  const tip = await page.locator(".tip-on .tooltip").first().textContent().catch(() => "");
  const described = await page.evaluate(() => { const el = document.querySelector(".lv-locked"); const id = el?.getAttribute("aria-describedby"); return !!id && !!document.getElementById(id); });
  ok("Level terkunci: tooltip muncul saat fokus dan terhubung lewat aria-describedby", /Terkunci|belum dibuat/.test(tip ?? "") && described, tip ?? "");
  if (shots) await page.screenshot({ path: `${shots}/1440-modul-m1-tooltip.jpg`, type: "jpeg", quality: 75 });

  r = await flyTo(page, "#/modul/m2");
  const fd2 = await page.evaluate(() => { const c = document.querySelector("canvas.scene:not([hidden])"); return `animasi ${c?.dataset.flightMs} ms, waktu dinding ${c?.dataset.flightWallMs} ms`; });
  ok("Modul 1 → Modul 2: terbang antar stasiun di ruang yang sama", r.flew && r.state.room === "orbit", fd2);

  // Klik stasiun di canvas (raycast) → masuk ruang modul
  await flyTo(page, "#/peta");
  await page.waitForTimeout(400);
  const box = await page.locator(".station-label:not([hidden])").first().boundingBox();
  if (box) {
    await page.mouse.click(box.x + box.width / 2, box.y + box.height + 40); // sedikit di bawah label = badan stasiun
    await page.waitForTimeout(500);
  }
  ok("Klik stasiun 3D (raycast) membuka ruang modul", /#\/modul\/m\d$/.test(page.url()), page.url());

  // FPS (informasi, bukan lulus/gagal): kualitas Sedang, 1440×900
  const fpsOf = () => page.evaluate(() => new Promise((res) => { let n = 0; const t0 = performance.now(); const f = (t) => { n++; if (t - t0 < 3000) requestAnimationFrame(f); else res(Math.round((n * 1000) / (t - t0))); }; requestAnimationFrame(f); }));
  await flyTo(page, "#/peta"); await page.waitForTimeout(800);
  const fPeta = await fpsOf();
  await flyTo(page, "#/modul/m3"); await page.waitForTimeout(800);
  const fMod = await fpsOf();
  const calls = await page.evaluate(() => document.querySelector("canvas.scene:not([hidden])")?.dataset.calls);
  console.log(`ℹ FPS kualitas Sedang: peta ${fPeta}, ruang modul ${fMod}; draw call ruang modul ${calls}`);

  // Halaman tanpa scene: canvas disembunyikan dan render berhenti
  await page.evaluate(() => { location.hash = "#/glosarium"; });
  await page.waitForTimeout(500);
  const s = await canvasState(page);
  ok("Halaman tanpa scene: canvas tersembunyi", s.hidden);

  // Kebocoran: 20 siklus melewati semua ruang
  // Pemanasan: renderer hanya menghitung geometri yang pernah digambar, jadi kunjungi semua ruang dulu.
  const cycle = async () => { for (const hsh of ["#/", "#/peta", "#/modul/m1", "#/modul/m3", "#/glosarium"]) { await page.evaluate((h) => { location.hash = h; }, hsh); await page.waitForTimeout(120); } };
  for (let i = 0; i < 5; i++) await cycle();
  await flyTo(page, "#/peta");
  await page.waitForTimeout(2500);
  const g0 = (await canvasState(page)).geo;
  const heap0 = await page.evaluate(() => performance.memory?.usedJSHeapSize ?? 0);
  for (let i = 0; i < 20; i++) await cycle();
  await flyTo(page, "#/peta");
  await page.waitForTimeout(2500);
  const g1 = (await canvasState(page)).geo;
  const heap1 = await page.evaluate(() => performance.memory?.usedJSHeapSize ?? 0);
  ok("20 siklus ruang: jumlah geometri GPU tidak naik", g1 > 0 && g1 <= g0 + 2, `${g0} → ${g1}`);
  ok("20 siklus ruang: heap JS tidak naik > 30%", heap1 <= heap0 * 1.3, `${Math.round(heap0 / 1e6)} → ${Math.round(heap1 / 1e6)} MB`);

  // axe
  for (const hsh of ["#/peta", "#/modul/m1", "#/modul/m4"]) {
    await page.evaluate((h) => { location.hash = h; }, hsh);
    await page.waitForTimeout(800);
    await page.evaluate(axeSrc);
    const v = await page.evaluate(async () => (await window.axe.run(document, { resultTypes: ["violations"] })).violations.map((x) => `${x.id}(${x.impact})×${x.nodes.length}`));
    ok(`axe tanpa pelanggaran: ${hsh}`, v.length === 0, v.join(", "));
  }
  ok("Tanpa galat konsol/CSP", errors.length === 0, errors.slice(0, 3).join(" | "));
  await ctx.close();
}

// Gerakan dikurangi: transisi menjadi fade, tanpa terbang
{
  const { ctx, page, errors } = await session({ reducedMotion: "reduce" });
  await page.goto(BASE + "#/peta");
  await page.waitForFunction(() => document.querySelector("canvas.scene:not([hidden])")?.dataset.room === "orbit", null, { timeout: 30000 });
  await page.waitForTimeout(800);
  let flew = false, faded = false;
  await page.evaluate(() => { location.hash = "#/modul/m2"; });
  for (let i = 0; i < 20; i++) {
    const s = await page.evaluate(() => { const c = document.querySelector("canvas.scene:not([hidden])"); return { f: c?.dataset.flying, fade: c?.classList.contains("scene-fade") }; });
    if (s.f === "true") flew = true;
    if (s.fade) faded = true;
    await page.waitForTimeout(25);
  }
  ok("Gerakan dikurangi: tanpa terbang, transisi fade", !flew && faded, `terbang=${flew}, fade=${faded}`);
  if (shots) { await page.waitForTimeout(500); await page.screenshot({ path: `${shots}/1440-modul-m2-gerakan-dikurangi.jpg`, type: "jpeg", quality: 75 }); }
  ok("Gerakan dikurangi: tanpa galat", errors.length === 0, errors.slice(0, 2).join(" | "));
  await ctx.close();
}

// Ukuran lain + mode 2D
if (shots) {
  for (const [w, hgt] of [[768, 1024], [375, 812]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: hgt }, isMobile: w < 768, hasTouch: w < 768 });
    const page = await ctx.newPage();
    for (const hsh of ["#/peta", "#/modul/m1"]) {
      await page.goto(BASE + hsh);
      await page.waitForTimeout(3500);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      ok(`${w}px ${hsh}: tanpa luapan horizontal`, over === 0, `${over}px`);
      await page.screenshot({ path: `${shots}/${w}-${hsh.replace(/[#/]+/g, "-").replace(/^-|-$/g, "")}.jpg`, type: "jpeg", quality: 75 });
    }
    await ctx.close();
  }
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.addInitScript(() => localStorage.setItem("bitcoin-academy:visual:v1", JSON.stringify({ quality: "off" })));
  await page.goto(BASE + "#/peta");
  await page.waitForTimeout(1200);
  const svg = await page.locator(".scene-fallback svg").count();
  ok("Mode 2D: ilustrasi orbit SVG + daftar tetap ada", svg === 1 && (await page.locator(".station-item").count()) === 4);
  await page.screenshot({ path: `${shots}/1440-peta-mode-2d.jpg`, type: "jpeg", quality: 75 });
  await ctx.close();
}

await browser.close();
const fail = results.filter((x) => !x).length;
console.log(`\n${results.length - fail}/${results.length} lulus`);
process.exit(fail ? 1 : 0);
