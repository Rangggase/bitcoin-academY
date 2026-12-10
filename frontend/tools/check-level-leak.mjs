// Uji kebocoran ruang level (spesifikasi bagian 10, "uji kebocoran 20×"): 20 siklus melewati ke-16 level lewat navigasi
// di dalam aplikasi, lalu bandingkan geometri dan tekstur GPU, heap JS (setelah gc), jumlah elemen DOM, dan Worker hidup
// dengan keadaan setelah pemanasan. Build produksi (CSP aktif); harga Modul 4 DI-MOCK dengan data SINTETIS.
// Ambang heap 15%: setelah pemanasan heap naik 0,3–1,5 MB (±2–9%) lalu datar; kebocoran halaman lama yang diperbaiki di
// bagian 14j memberi +60–70% dalam 20 siklus.
// Geometri GPU diambil 3 sampel di awal dan 3 di akhir (selang 1 siklus), lalu MIN akhir dibandingkan dengan MAX awal.
// Alasan (bagian 23): ruang level tetap hidup setelah ditinggalkan dan sebagian membangun ulang geometri sesuai animasi,
// sehingga jumlahnya naik-turun ±4 antarsampel (terukur 258–266 dalam 40 siklus, build lama maupun baru, tanpa tren).
// Satu sampel dengan ambang +2 karena itu kadang gagal palsu. Kebocoran 1 geometri per siklus tetap memberi +20.
// Pakai: server dev (5173, untuk membaca registry konten) + `vite preview` (4173), lalu
//   `$env:PLAYWRIGHT_BROWSERS_PATH="0"; node tools/check-level-leak.mjs`
import { chromium } from "playwright";

const BASE = process.env.ACADEMY_URL ?? "http://127.0.0.1:4173/";
const DEV = process.env.ACADEMY_DEV ?? "http://127.0.0.1:5173/";
const CYCLES = Number(process.env.CYCLES ?? 20);
const results = [];
const ok = (name, pass, detail = "") => { results.push(pass); console.log(`${pass ? "✔" : "✘"} ${name}${detail ? ` — ${detail}` : ""}`); };

// Progres "selesai" untuk semua level, dibaca dari registry konten lewat server dev.
const { levels, progress } = await (async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  await p.goto(DEV + "#/glosarium");
  await p.waitForTimeout(1500);
  const r = await p.evaluate(async () => {
    const reg = { ...(await import("/src/content/registry.ts")), ...(await import("/src/content/levels.ts")) };
    const st = {}, out = [];
    for (const m of reg.MODULES) for (const l of ["pemula", "menengah", "mahir", "expert"]) {
      const c = reg.getLevel(m.id, l);
      if (!c) continue;
      st[`${m.id}/${l}`] = { quizBest: 1, checklist: Object.fromEntries(c.checklist.map((x) => [x.id, true])), exercises: Object.fromEntries(c.exercises.map((x) => [x.id, true])) };
      out.push(`${m.id}/${l}`);
    }
    return { levels: out, progress: JSON.stringify(st) };
  });
  await b.close();
  return r;
})();

// Data SINTETIS harian (gelombang + tren). BUKAN harga Bitcoin.
const DAY = 86400, T0 = Date.UTC(2022, 0, 1) / 1000, TEND = Date.UTC(2026, 11, 3) / 1000;
const POINTS = [];
for (let t = T0, i = 0; t <= TEND; t += DAY, i++) POINTS.push([t, Math.round((30000 + 15000 * Math.sin(i / 90) + 25 * i) * 100) / 100]);
const META = {
  range: "max", currency: "USD", source: "mempool", source_label: "mempool.space", source_web: "https://mempool.space/",
  fallback_used: false, truncated: false, stale: false, fetched_at: "2026-12-03T08:00:00Z",
  attempts: [{ source: "mempool", ok: true, error: null }], resolution_note: "DATA UJI SINTETIS.", points: POINTS,
};

const browser = await chromium.launch({ args: ["--enable-gpu", "--use-angle=d3d11", "--ignore-gpu-blocklist"] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addInitScript(([d]) => {
  localStorage.setItem("bitcoin-academy:progress:v1", d);
  localStorage.setItem("bitcoin-academy:visual:v1", JSON.stringify({ quality: "medium", motion: "normal", bloom: true, grain: false, parallax: false }));
}, [progress]);
await ctx.route("**/api/**", (r) => r.request().url().includes("/api/price/history")
  ? r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(META) })
  : r.fulfill({ status: 404, body: "{}" }));
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
// 404 dari mock API di atas (endpoint selain harga) bukan galat aplikasi.
page.on("console", (m) => { if (m.type() === "error" && !/status of 404/.test(m.text())) errors.push(m.text()); });

const visit = async (lv, wait) => {
  const room = `lv-${lv.replace("/", "-")}`;
  await page.evaluate((h) => { location.hash = h; }, `#/modul/${lv}`);
  await page.waitForFunction((rm) => document.querySelector("canvas.scene:not([hidden])")?.dataset.room === rm, room, { timeout: 15000 });
  await page.waitForTimeout(wait);
};
const cycle = async (wait) => { for (const lv of levels) await visit(lv, wait); };
const snapshot = async () => {
  await visit(levels[0], 2500); // stats kanvas diperbarui ±1×/dtk selama render
  await page.mouse.move(700, 450); await page.mouse.move(720, 460); // pastikan loop aktif agar stats baru tertulis
  await page.waitForTimeout(1500);
  await cdp.send("HeapProfiler.collectGarbage");
  await cdp.send("HeapProfiler.collectGarbage");
  const heap = (await cdp.send("Runtime.getHeapUsage")).usedSize;
  const s = await page.evaluate(() => {
    const c = document.querySelector("canvas.scene:not([hidden])");
    return { geo: +(c?.dataset.geometries ?? 0), tex: +(c?.dataset.textures ?? 0), dom: document.getElementsByTagName("*").length, canvases: document.querySelectorAll("canvas.scene").length };
  });
  return { ...s, heap, workers: page.workers().length };
};

await page.goto(BASE + "#/glosarium");
await page.waitForTimeout(1500);
// Pemanasan: renderer hanya menghitung geometri yang pernah digambar, jadi kunjungi tiap level sampai ruangnya tergambar;
// lalu beberapa siklus cepat agar kode JIT V8 dan cache browser stabil (terukur: heap naik ±2,8 MB di 10 siklus pertama
// lalu datar, sebagian besar kode hasil kompilasi).
await cycle(1500);
for (let i = 0; i < 8; i++) await cycle(350);
const SAMPLES = 3;
const sample = async () => { const out = [await snapshot()]; for (let i = 1; i < SAMPLES; i++) { await cycle(350); out.push(await snapshot()); } return out; };
const a0 = await sample();
const s0 = a0.at(-1);
const t0 = Date.now();
for (let i = 0; i < CYCLES; i++) await cycle(350);
const a1 = await sample();
const s1 = a1.at(-1);
const geo0 = Math.max(...a0.map((x) => x.geo)), geo1 = Math.min(...a1.map((x) => x.geo));
const mb = (x) => Math.round(x / 1e5) / 10;
console.log(`ℹ ${CYCLES} siklus × ${levels.length} level dalam ${Math.round((Date.now() - t0) / 1000)} dtk`);
ok(`${CYCLES} siklus level: geometri GPU tidak naik (min akhir ≤ maks awal + 2)`, geo1 > 0 && geo1 <= geo0 + 2, `awal ${a0.map((x) => x.geo).join("/")} → akhir ${a1.map((x) => x.geo).join("/")}`);
ok(`${CYCLES} siklus level: tekstur GPU tidak naik`, s1.tex <= s0.tex + 2, `${s0.tex} → ${s1.tex}`);
ok(`${CYCLES} siklus level: heap JS (setelah gc) tidak naik > 15%`, s1.heap <= s0.heap * 1.15, `${mb(s0.heap)} → ${mb(s1.heap)} MB`);
ok(`${CYCLES} siklus level: jumlah elemen DOM tidak naik > 5%`, s1.dom <= s0.dom * 1.05, `${s0.dom} → ${s1.dom}`);
ok(`${CYCLES} siklus level: Worker hidup tidak bertambah`, s1.workers <= s0.workers, `${s0.workers} → ${s1.workers}`);
ok("Tetap satu canvas scene", s1.canvases === 1, `${s1.canvases}`);
ok("Tanpa galat halaman/konsol", errors.length === 0, errors.slice(0, 3).join(" | "));
await browser.close();
console.log(`\n${results.filter(Boolean).length}/${results.length} lulus`);
