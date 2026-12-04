// Audit lintas level (pengembangan saja): aturan yang SAMA untuk ke-16 ruang level.
// - FPS diam (rata-rata 4 dtk + frame terburuk) di Tinggi/Sedang/Rendah, draw call (renderer.info lewat canvas.dataset.calls)
// - ponsel tiruan (375×812, sentuh, CPU diperlambat 4× lewat CDP, kualitas Rendah): FPS diam ≥ 30, tanpa luapan
//   (GPU TIDAK diperlambat: ini bukan pengganti ponsel sungguhan)
// - gerak dikurangi: tidak ada draw call WebGL saat diam (render sesuai permintaan)
// - hemat daya (gerak normal): draw call/dtk saat aktif, hemat (4–15 dtk tanpa aktivitas, ±30 FPS), dan diam (> 15 dtk: 0);
//   gerak pointer membangunkan lagi
// - mode 2D (Mati): canvas tersembunyi, ilustrasi SVG di zona Visual
// - deskripsi teks untuk pembaca layar, tabel di zona Data, kendali punya nama, label SIMULASI/ILUSTRASI
// - Modul 4: sumber, waktu pembaruan, dan "Simulasi edukatif, bukan saran investasi."
// Harga di-mock dengan data SINTETIS (bukan harga nyata); permintaan /api lain diteruskan ke server preview.
// Pakai: `npx.cmd vite` (5173, untuk registry konten) + `npx.cmd vite preview` (4173), lalu
// `$env:PLAYWRIGHT_BROWSERS_PATH="0"; node tools/audit-levels.mjs [json-keluaran]`
// Variabel: ONLY=m1/pemula,m4/expert  PARTS=fps,mobile,checks
import { writeFileSync } from "node:fs";
import { chromium } from "playwright";

const BASE = process.env.ACADEMY_URL ?? "http://127.0.0.1:4173/";
const DEV = process.env.ACADEMY_DEV ?? "http://127.0.0.1:5173/";
const PARTS = (process.env.PARTS ?? "fps,mobile,idle,checks").split(",");
const out = process.argv[2];
const browser = await chromium.launch({ args: ["--enable-gpu", "--use-angle=d3d11", "--ignore-gpu-blocklist"] });

// Registry konten dari server dev → progres "selesai" untuk semua level agar semuanya terbuka.
const { levels, done } = await (async () => {
  const p = await (await browser.newContext()).newPage();
  await p.goto(DEV + "#/glosarium");
  await p.waitForTimeout(1500);
  return p.evaluate(async () => {
    const reg = { ...(await import("/src/content/registry.ts")), ...(await import("/src/content/levels.ts")) };
    const done = {};
    const levels = [];
    for (const m of reg.MODULES) for (const l of ["pemula", "menengah", "mahir", "expert"]) {
      const c = reg.getLevel(m.id, l);
      if (!c) continue;
      done[`${m.id}/${l}`] = { quizBest: 1, checklist: Object.fromEntries(c.checklist.map((x) => [x.id, true])), exercises: Object.fromEntries(c.exercises.map((x) => [x.id, true])) };
      levels.push(`${m.id}/${l}`);
    }
    return { levels, done };
  });
})();
const only = process.env.ONLY?.split(",");
const LEVELS = only ? levels.filter((l) => only.includes(l)) : levels;

// Data harga SINTETIS (jalan acak deterministik), sama polanya dengan uji Modul 4.
const DAY = 86400, T0 = Date.UTC(2013, 0, 1) / 1000, TEND = Date.UTC(2026, 11, 3) / 1000;
let seed = 11;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const POINTS = [];
let pr = 100;
for (let x = T0; x <= TEND; x += DAY) { const z = Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd()); pr *= Math.exp(0.0012 + 0.035 * z); POINTS.push([x, Math.round(pr * 100) / 100]); }
const PRICE = JSON.stringify({
  range: "max", currency: "USD", source: "mempool", source_label: "mempool.space", source_web: "https://mempool.space/",
  fallback_used: false, truncated: false, stale: false, fetched_at: "2026-12-03T08:00:00Z",
  attempts: [{ source: "mempool", ok: true, error: null }], resolution_note: "DATA UJI SINTETIS.", points: POINTS,
});

async function open(lv, { quality = "medium", motion = "normal", mobile = false } = {}) {
  const ctx = await browser.newContext(mobile
    ? { viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: motion === "reduced" ? "reduce" : "no-preference" }
    : { viewport: { width: 1440, height: 900 }, reducedMotion: motion === "reduced" ? "reduce" : "no-preference" });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 160)));
  await page.route("**/api/price/history**", (r) => r.fulfill({ status: 200, contentType: "application/json", body: PRICE }));
  await page.addInitScript(([q, m, d]) => {
    localStorage.setItem("bitcoin-academy:visual:v1", JSON.stringify({ quality: q, motion: m, bloom: true, grain: true, parallax: true }));
    localStorage.setItem("bitcoin-academy:progress:v1", d);
    // Hitung draw call WebGL (untuk memeriksa render sesuai permintaan).
    window.__draws = 0;
    for (const P of [window.WebGL2RenderingContext?.prototype, window.WebGLRenderingContext?.prototype]) {
      if (!P) continue;
      for (const k of ["drawElements", "drawArrays", "drawElementsInstanced", "drawArraysInstanced"]) {
        const f = P[k];
        if (f) P[k] = function (...a) { window.__draws++; return f.apply(this, a); };
      }
    }
  }, [quality, motion, JSON.stringify(done)]);
  let cdp = null;
  if (mobile) { cdp = await ctx.newCDPSession(page); await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 }); }
  const t0 = Date.now();
  await page.goto(`${BASE}#/modul/${lv}`);
  if (quality !== "off") {
    await page.waitForFunction(() => /^lv-/.test(document.querySelector("canvas.scene:not([hidden])")?.dataset.room ?? ""), null, { timeout: 60000 });
  } else await page.waitForSelector("#lr-visual");
  const readyMs = Date.now() - t0;
  return { ctx, page, errors, readyMs };
}

// Hemat daya saat diam: selama pengukuran FPS, kirim gerak pointer tiap 1 dtk agar loop tetap AKTIF (render penuh).
const fpsOf = (page, ms = 4000) => page.evaluate((dur) => new Promise((res) => {
  const poke = () => dispatchEvent(new PointerEvent("pointermove", { clientX: innerWidth / 2, clientY: innerHeight / 2 }));
  poke();
  const iv = setInterval(poke, 1000);
  setTimeout(() => clearInterval(iv), dur);
  let n = 0; const t0 = performance.now(); let worst = 0; let last = t0;
  const f = (t) => { n++; worst = Math.max(worst, t - last); last = t; if (t - t0 < dur) requestAnimationFrame(f); else res({ fps: Math.round(n * 1000 / (t - t0)), worst: Math.round(worst) }); };
  requestAnimationFrame(f);
}), ms);
const calls = (page) => page.evaluate(() => +(document.querySelector("canvas.scene")?.dataset.calls ?? NaN));

const report = { when: new Date().toISOString(), levels: {} };
const R = (lv) => (report.levels[lv] ??= {});
const problems = [];
const flag = (lv, msg) => { problems.push(`${lv}: ${msg}`); console.log(`  ✘ ${msg}`); };

for (const lv of LEVELS) {
  console.log(lv);
  if (PARTS.includes("fps")) {
    for (const q of ["high", "medium", "low"]) {
      const { ctx, page, errors, readyMs } = await open(lv, { quality: q });
      await page.waitForTimeout(2500);
      const d0 = await page.evaluate(() => window.__draws);
      const f = await fpsOf(page);
      const d1 = await page.evaluate(() => window.__draws);
      const c = await calls(page);
      R(lv)[q] = { ...f, calls: c, drawsPerSec: Math.round((d1 - d0) / 4), readyMs, errors: errors.length };
      console.log(`  ${q}: ${f.fps} FPS (terburuk ${f.worst} ms) · ${c} draw call · siap ${readyMs} ms`);
      const min = q === "low" ? 55 : 45;
      if (f.fps < min) flag(lv, `FPS ${q} ${f.fps} < ${min}`);
      if (!(c < 150)) flag(lv, `draw call ${q} = ${c}`);
      if (errors.length) flag(lv, `galat halaman (${q}): ${errors[0]}`);
      await ctx.close();
    }
  }
  if (PARTS.includes("mobile")) {
    const { ctx, page, errors, readyMs } = await open(lv, { quality: "low", mobile: true });
    await page.waitForTimeout(3000);
    const f = await fpsOf(page);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    const gap = await page.evaluate(() => {
      const tabs = document.querySelector(".lr-tabs")?.getBoundingClientRect();
      const head = document.querySelector(".lr-head")?.getBoundingClientRect();
      const ctl = document.querySelector("#lr-visual .lr-controls")?.getBoundingClientRect();
      const top = Math.max(tabs?.bottom ?? 0, head ? head.bottom : 0);
      return ctl ? Math.round(Math.min(ctl.top, innerHeight) - top) : null;
    });
    R(lv).mobile = { ...f, readyMs, overflow: over, sceneGap: gap, calls: await calls(page) };
    console.log(`  ponsel (CPU 4×, Rendah): ${f.fps} FPS (terburuk ${f.worst} ms) · siap ${readyMs} ms · luapan ${over} · ruang scene ${gap} px`);
    if (f.fps < 30) flag(lv, `ponsel FPS ${f.fps} < 30`);
    if (over > 0) flag(lv, `ponsel luapan ${over}px`);
    if (errors.length) flag(lv, `galat halaman (ponsel): ${errors[0]}`);
    await ctx.close();
  }
  if (PARTS.includes("idle")) {
    const { ctx, page } = await open(lv, { quality: "medium" });
    await page.waitForTimeout(2000);
    // Frame yang DIGAMBAR per detik: tick rAF di mana jumlah draw call WebGL bertambah.
    const rate = (ms) => page.evaluate((dur) => new Promise((res) => {
      let fr = 0, last = window.__draws; const t0 = performance.now();
      const f = (t) => { if (window.__draws !== last) { fr++; last = window.__draws; } if (t - t0 < dur) requestAnimationFrame(f); else res(Math.round(fr * 1000 / (t - t0))); };
      requestAnimationFrame(f);
    }), ms);
    const st = () => page.evaluate(() => document.querySelector("canvas.scene")?.dataset.idle ?? "?");
    await page.mouse.move(720, 420);
    await page.waitForTimeout(300);
    const active = await rate(1500);
    const sA = await st();
    await page.waitForTimeout(4500); // ±6,3 dtk sejak aktivitas
    const slow = await rate(2000);
    const sH = await st();
    await page.waitForTimeout(8000); // > 16 dtk sejak aktivitas
    const stop = await rate(2000);
    const sD = await st();
    await page.mouse.move(600, 380);
    await page.waitForTimeout(300);
    const woke = await rate(1000);
    const sW = await st();
    R(lv).idle = { active, slow, stop, woke, states: [sA, sH, sD, sW] };
    console.log(`  hemat daya (frame digambar/dtk): aktif ${active} [${sA}] · hemat ${slow} [${sH}] · diam ${stop} [${sD}] · setelah pointer ${woke} [${sW}]`);
    if (sA !== "aktif" || sH !== "hemat" || sD !== "diam" || sW !== "aktif") flag(lv, `keadaan hemat daya tidak sesuai: ${[sA, sH, sD, sW].join("→")}`);
    if (stop !== 0) flag(lv, `masih menggambar saat diam (${stop} frame/dtk)`);
    if (!(slow <= 33 && slow < active * 0.7)) flag(lv, `mode hemat tidak mengurangi render (${slow} vs ${active})`);
    if (!(woke > slow)) flag(lv, "gerak pointer tidak membangunkan render");
    await ctx.close();
  }
  if (PARTS.includes("checks")) {
    // Gerak dikurangi: setelah tenang, tidak ada draw call baru selama 2 dtk.
    {
      const { ctx, page } = await open(lv, { quality: "medium", motion: "reduced" });
      await page.waitForTimeout(3000);
      const d0 = await page.evaluate(() => window.__draws);
      await page.waitForTimeout(2000);
      const d1 = await page.evaluate(() => window.__draws);
      R(lv).reducedIdleDraws = d1 - d0;
      console.log(`  gerak dikurangi: ${d1 - d0} draw call saat diam 2 dtk`);
      if (d1 - d0 > 0) flag(lv, `gerak dikurangi tetap menggambar saat diam (${d1 - d0} draw call / 2 dtk)`);
      await ctx.close();
    }
    // Mode 2D + struktur aksesibilitas/data.
    {
      const { ctx, page, errors } = await open(lv, { quality: "off" });
      await page.waitForTimeout(2500);
      const s = await page.evaluate(() => {
        const vis = document.getElementById("lr-visual");
        const data = document.getElementById("lr-data");
        const ctl = vis?.querySelector(".lr-controls") ?? vis;
        const controls = [...(ctl?.querySelectorAll("button, input, select, textarea, [tabindex='0']") ?? [])];
        const unnamed = controls.filter((el) => {
          const n = (el.getAttribute("aria-label") ?? "") + (el.textContent ?? "") + (el.id ? [...document.querySelectorAll(`label[for='${el.id}']`)].map((l) => l.textContent).join("") : "") + (el.closest("label")?.textContent ?? "") + (el.getAttribute("title") ?? "");
          return !n.trim();
        }).map((el) => el.outerHTML.slice(0, 80));
        const text = document.body.innerText;
        return {
          canvasHidden: document.querySelector("canvas.scene")?.hidden ?? true,
          scene: document.body.dataset.scene,
          svg: vis?.querySelectorAll("svg").length ?? 0,
          desc: vis?.querySelector(".visually-hidden")?.textContent?.trim().length ?? 0,
          tables: data?.querySelectorAll("table").length ?? 0,
          emptyState: /[Bb]elum (ada|membuat|tersusun)/.test(data?.textContent ?? ""),
          dataText: (data?.textContent ?? "").replace(/\s+/g, " ").slice(0, 140),
          controls: controls.length,
          unnamed,
          sim: /SIMULASI/.test(text), illus: /ILUSTRASI/.test(text),
          source: /Sumber:/.test(vis?.innerText + data?.innerText),
          edu: /Simulasi edukatif, bukan saran investasi\./.test(text),
          fetched: /diambil \d/.test(text),
        };
      });
      R(lv).checks = s;
      console.log(`  2D: canvas tersembunyi ${s.canvasHidden} · svg ${s.svg} · deskripsi ${s.desc} huruf · tabel Data ${s.tables} · kendali ${s.controls} (tanpa nama ${s.unnamed.length}) · SIMULASI ${s.sim} · ILUSTRASI ${s.illus}${lv.startsWith("m4") ? ` · sumber ${s.source} · diambil ${s.fetched} · catatan edukatif ${s.edu}` : ""}`);
      if (!s.canvasHidden || s.scene !== "2d") flag(lv, "mode 2D: canvas masih tampil");
      if (!s.svg) flag(lv, "mode 2D: tidak ada ilustrasi SVG");
      if (s.desc < 40) flag(lv, "deskripsi teks terlalu pendek/hilang");
      if (!s.tables && !s.emptyState) flag(lv, `zona Data tanpa tabel: ${s.dataText}`);
      else if (!s.tables) console.log("  (zona Data belum bertabel pada keadaan awal: tabel muncul setelah data dibuat di Materi)");
      if (s.unnamed.length) flag(lv, `kendali tanpa nama: ${s.unnamed[0]}`);
      if (lv.startsWith("m4") && !(s.source && s.edu && s.fetched)) flag(lv, "Modul 4: sumber/waktu/catatan edukatif tidak lengkap");
      if (errors.length) flag(lv, `galat halaman (2D): ${errors[0]}`);
      await ctx.close();
    }
  }
}
await browser.close();
report.problems = problems;
if (out) writeFileSync(out, JSON.stringify(report, null, 2));
console.log(`\n${problems.length ? `${problems.length} temuan:\n- ${problems.join("\n- ")}` : "tanpa temuan"}`);
console.log(`audit-levels: ${LEVELS.length} level`);
