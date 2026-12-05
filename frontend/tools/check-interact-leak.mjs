// Uji kebocoran DENGAN INTERAKSI (lanjutan bagian 14j; bagian 17 tahap 5): setiap kunjungan level tidak hanya membuka
// halaman, tetapi juga memakai kontrolnya seperti pengguna: menggulir ke tiap bagian Materi, mengubah select/range/teks,
// menekan tombol widget dan kontrol visual, menjawab kuis, mencentang lalu membatalkan latihan (halaman digambar ulang),
// lalu menyeret dan mengeklik kanvas 3D. Setelah pemanasan, N siklus × 16 level dibandingkan: heap JS setelah gc,
// geometri/tekstur GPU, elemen DOM, pendengar di window/document, interval & timer hidup, Worker, dan galat.
// Fase terakhir: dua simulasi yang berjalan otomatis (M1 Mahir, M1 Expert) dibiarkan berjalan; jumlah objek
// MediaQuerySet Blink (dari snapshot heap) tidak boleh naik. Chromium menahan satu objek per <thead> yang dimasukkan ke
// dokumen; sebelum bagian 17 setiap langkah simulasi menambah 1–2 (±190 per menit).
// Build produksi (CSP aktif). Semua /api/* DI-MOCK: harga Modul 4 dengan data SINTETIS, endpoint lain 404, sehingga
// tidak ada permintaan jaringan sungguhan. Tombol bertuliskan "Siarkan" TIDAK pernah ditekan.
// Pakai: `vite preview` (4173), lalu `$env:PLAYWRIGHT_BROWSERS_PATH="0"; node tools/check-interact-leak.mjs`
//   CYCLES=n (bawaan 8), WARM=n siklus pemanasan (bawaan 3), CENSUS=1 hanya mencetak sensus aksi per level.
import { readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";

const BASE = process.env.ACADEMY_URL ?? "http://127.0.0.1:4173/";
const CYCLES = Number(process.env.CYCLES ?? 8);
const WARM = Number(process.env.WARM ?? 3);
const CENSUS = !!process.env.CENSUS;
const results = [];
const ok = (name, pass, detail = "") => { results.push(pass); console.log(`${pass ? "✔" : "✘"} ${name}${detail ? ` — ${detail}` : ""}`); };

// Progres "selesai" untuk semua level dari src/content/meta.ts (dihasilkan dari konten), agar semua level terbuka.
const META = JSON.parse(readFileSync(new URL("../src/content/meta.ts", import.meta.url), "utf8").replace(/^[\s\S]*?= \[/, "[").replace(/;\s*$/, ""));
const levels = META.map((x) => `${x.module}/${x.level}`);
const progress = JSON.stringify(Object.fromEntries(META.map((x) => [`${x.module}/${x.level}`, { quizBest: 1, checklist: Object.fromEntries(x.checklistIds.map((i) => [i, true])), exercises: Object.fromEntries(x.exerciseIds.map((i) => [i, true])) }])));

// Data SINTETIS harian (gelombang + tren). BUKAN harga Bitcoin.
const DAY = 86400, T0 = Date.UTC(2022, 0, 1) / 1000, TEND = Date.UTC(2026, 11, 3) / 1000;
const POINTS = [];
for (let t = T0, i = 0; t <= TEND; t += DAY, i++) POINTS.push([t, Math.round((30000 + 15000 * Math.sin(i / 90) + 25 * i) * 100) / 100]);
const PRICE = {
  range: "max", currency: "USD", source: "mempool", source_label: "mempool.space", source_web: "https://mempool.space/",
  fallback_used: false, truncated: false, stale: false, fetched_at: "2026-12-03T08:00:00Z",
  attempts: [{ source: "mempool", ok: true, error: null }], resolution_note: "DATA UJI SINTETIS.", points: POINTS,
};

const browser = await chromium.launch({ args: ["--enable-gpu", "--use-angle=d3d11", "--ignore-gpu-blocklist"] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addInitScript(([d]) => {
  localStorage.setItem("bitcoin-academy:progress:v1", d);
  localStorage.setItem("bitcoin-academy:visual:v1", JSON.stringify({ quality: "medium", motion: "normal", bloom: true, grain: false, parallax: false }));
  // Penghitung interval/timer hidup (hanya alat ukur; tidak mengubah perilaku).
  const live = new Set(), liveT = new Set();
  const si = window.setInterval.bind(window), ci = window.clearInterval.bind(window);
  const st = window.setTimeout.bind(window), ct = window.clearTimeout.bind(window);
  window.setInterval = (f, ms, ...a) => { const id = si(f, ms, ...a); live.add(id); return id; };
  window.clearInterval = (id) => { live.delete(id); ci(id); };
  window.setTimeout = (f, ms, ...a) => { const id = st((...x) => { liveT.delete(id); if (typeof f === "function") f(...x); }, ms, ...a); liveT.add(id); return id; };
  window.clearTimeout = (id) => { liveT.delete(id); ct(id); };
  Object.defineProperty(window, "__liveTimers", { value: () => ({ intervals: live.size, timeouts: liveT.size }) });
}, [progress]);
const apiHits = [];
await ctx.route("**/api/**", (r) => {
  const u = r.request().url();
  apiHits.push(new URL(u).pathname);
  if (u.includes("/api/broadcast")) return r.fulfill({ status: 403, body: "{}" }); // dicatat di apiHits dan menggagalkan uji
  return u.includes("/api/price/history")
    ? r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(PRICE) })
    : r.fulfill({ status: 404, body: "{}" });
});
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("dialog", (d) => void d.dismiss());
// 404 dari mock API (endpoint selain harga) bukan galat aplikasi.
page.on("console", (m) => { if (m.type() === "error" && !/status of 404/.test(m.text())) errors.push(m.text()); });

const roomOf = (lv) => `lv-${lv.replace("/", "-")}`;
const visit = async (lv) => {
  await page.evaluate((h) => { location.hash = h; }, `#/modul/${lv}`);
  await page.waitForFunction((rm) => document.querySelector("canvas.scene:not([hidden])")?.dataset.room === rm, roomOf(lv), { timeout: 15000 });
};

// Aksi di dalam halaman, deterministik: daftar kontrol diambil sekali lalu dipakai berurutan; kontrol yang sudah lepas
// dari DOM (karena widget menggambar ulang) dilewati. Mengembalikan sensus aksi.
const interactInPage = () => page.evaluate(async () => {
  const frame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const fire = (el, ...types) => { for (const t of types) el.dispatchEvent(new Event(t, { bubbles: true })); };
  const n = { sections: 0, select: 0, range: 0, text: 0, check: 0, button: 0, quiz: 0, rerender: 0 };
  const materi = document.getElementById("lr-materi");
  if (!materi) return n;
  // 1. Gulir ke setiap bagian agar widget tertunda dibangun dan bagian content-visibility ditata.
  for (const s of materi.querySelectorAll("section[id]")) { s.scrollIntoView({ block: "start" }); n.sections++; await frame(); }
  await sleep(300);
  const skipSec = (el) => !!el.closest('section[aria-labelledby="latihan"], section[aria-labelledby="cek"], section[aria-labelledby="kuis"], dialog, [role="dialog"]');
  const usable = (el) => el.isConnected && !el.disabled && !el.closest("[hidden]") && !skipSec(el);
  const scope = [materi, document.getElementById("lr-visual"), document.getElementById("lr-data")].filter(Boolean);
  const all = (sel) => scope.flatMap((z) => [...z.querySelectorAll(sel)]);
  // 2. Select: opsi berikutnya, lalu kembali ke semula (agar keadaan akhir tiap siklus sama; tanpa ini keadaan ruang
  //    berputar mengikuti jumlah opsi dan hitungan geometri naik-turun berkala).
  for (const el of all("select")) {
    if (!usable(el) || el.options.length < 2) continue;
    const i0 = el.selectedIndex;
    el.selectedIndex = (i0 + 1) % el.options.length; fire(el, "input", "change"); await frame();
    if (el.isConnected) { el.selectedIndex = i0; fire(el, "input", "change"); }
    n.select++; await frame();
  }
  // 3. Range: ke tengah lalu ke ujung atas.
  for (const el of all('input[type="range"]')) {
    if (!usable(el)) continue;
    const lo = +el.min || 0, hi = +el.max || 100;
    el.value = String((lo + hi) / 2); fire(el, "input", "change"); await frame();
    el.value = String(hi); fire(el, "input", "change"); n.range++; await frame();
  }
  // 4. Teks/angka: tambah satu karakter (jalur galat), lalu pulihkan (jalur normal).
  for (const el of all('input:not([type]), input[type="text"], input[type="number"], input[type="search"], textarea')) {
    if (!usable(el) || el.readOnly) continue;
    const v = el.value;
    el.value = el.type === "number" ? String((+v || 0) + 1) : v + "x"; fire(el, "input", "change"); await frame();
    el.value = v; fire(el, "input", "change"); n.text++; await frame();
  }
  // 5. Checkbox widget (bukan latihan/cek): dua kali.
  for (const el of all('input[type="checkbox"]')) { if (!usable(el)) continue; el.click(); await frame(); if (el.isConnected) el.click(); n.check++; await frame(); }
  // 6. Tombol widget dan kontrol visual (bukan "Siarkan").
  for (const el of all("button")) {
    if (!usable(el) || /siarkan|broadcast/i.test(el.textContent ?? "")) continue;
    el.click(); n.button++; await frame();
  }
  await sleep(250);
  // 7. Kuis: pilih opsi pertama tiap soal, kirim.
  const quiz = materi.querySelector('section[aria-labelledby="kuis"] form');
  if (quiz) {
    for (const fs of quiz.querySelectorAll("fieldset")) { const r = fs.querySelector('input[type="radio"]'); if (r) { r.click(); n.quiz++; } }
    quiz.requestSubmit(); await frame();
  }
  // 8. Latihan pertama: batal lalu centang lagi (tiap perubahan menggambar ulang halaman level yang sama).
  for (let i = 0; i < 2; i++) {
    const cb = document.querySelector('#lr-materi section[aria-labelledby="latihan"] input[type="checkbox"]');
    if (!cb) break;
    cb.click(); n.rerender++; await frame(); await frame();
  }
  document.getElementById("lr-materi")?.scrollTo?.(0, 0);
  window.scrollTo(0, 0);
  return n;
});

const interact = async () => {
  const n = await interactInPage();
  // 9. Kanvas: seret (putar kamera) lalu klik di tengah area visual (pilih objek).
  const r = await page.evaluate(() => { const b = document.getElementById("lr-visual")?.getBoundingClientRect(); return b && b.width > 50 ? { x: b.x + b.width / 2, y: b.y + b.height / 2 } : null; });
  if (r) {
    await page.mouse.move(r.x, r.y); await page.mouse.down(); await page.mouse.move(r.x + 120, r.y + 30, { steps: 6 }); await page.mouse.up();
    await page.mouse.click(r.x, r.y); await page.mouse.click(r.x - 60, r.y + 20);
  }
  await page.waitForTimeout(200);
  return n;
};

const cycle = async (log) => {
  for (const lv of levels) {
    const t = Date.now();
    await visit(lv);
    await page.waitForTimeout(400);
    const n = await interact();
    if (log) console.log(`  ${lv.padEnd(12)} ${String(Date.now() - t).padStart(5)} ms`, JSON.stringify(n));
  }
};

// Jumlah objek blink::MediaQuerySet di heap (snapshot penuh; ±2 dtk).
const countMQS = async () => {
  await cdp.send("HeapProfiler.collectGarbage");
  const parts = [];
  const on = (c) => parts.push(c.chunk);
  cdp.on("HeapProfiler.addHeapSnapshotChunk", on);
  await cdp.send("HeapProfiler.takeHeapSnapshot", { reportProgress: false, captureNumericValue: false });
  cdp.off("HeapProfiler.addHeapSnapshotChunk", on);
  const j = JSON.parse(parts.join(""));
  const F = j.snapshot.meta.node_fields, N = F.length, iN = F.indexOf("name");
  const id = j.strings.indexOf("blink::MediaQuerySet");
  let c = 0;
  if (id >= 0) for (let i = 0; i < j.nodes.length; i += N) if (j.nodes[i + iN] === id) c++;
  return c;
};

const snapshot = async (label) => {
  await page.evaluate(() => { location.hash = "#/glosarium"; });
  await page.waitForTimeout(1500);
  // Geometri/tekstur dihitung renderer untuk SEMUA ruang yang masih hidup, jadi cukup dibaca di satu ruang. Dibaca di peta
  // modul (tanpa keadaan interaksi), bukan di ruang level: isi ruang M1 Pemula ikut keadaan widget yang diklik tiap
  // siklus, sehingga hitungannya naik-turun berkala (±50) walau tidak bocor.
  await page.evaluate(() => { location.hash = "#/peta"; });
  await page.waitForFunction(() => { const c = document.querySelector("canvas.scene:not([hidden])"); return c && c.dataset.room && !c.dataset.room.startsWith("lv-") && c.dataset.flying === "false"; }, null, { timeout: 15000 });
  await page.waitForTimeout(2500); // stats kanvas diperbarui ±1×/dtk selama render
  await page.mouse.move(700, 450); await page.mouse.move(720, 460);
  await page.waitForTimeout(1500);
  await cdp.send("HeapProfiler.collectGarbage");
  await cdp.send("HeapProfiler.collectGarbage");
  const heap = (await cdp.send("Runtime.getHeapUsage")).usedSize;
  if (process.env.SNAP && label) { // SNAP=awalan: simpan snapshot heap untuk dibandingkan (tools/heap-diff.mjs)
    const parts = [];
    const onChunk = (c) => parts.push(c.chunk);
    cdp.on("HeapProfiler.addHeapSnapshotChunk", onChunk);
    await cdp.send("HeapProfiler.takeHeapSnapshot", { reportProgress: false, captureNumericValue: false });
    cdp.off("HeapProfiler.addHeapSnapshotChunk", onChunk);
    writeFileSync(`${process.env.SNAP}-${label}.heapsnapshot`, parts.join(""));
  }
  const listeners = {};
  for (const [k, expr] of [["window", "window"], ["document", "document"]]) {
    const { result } = await cdp.send("Runtime.evaluate", { expression: expr });
    const { listeners: ls } = await cdp.send("DOMDebugger.getEventListeners", { objectId: result.objectId });
    listeners[k] = ls.length;
    await cdp.send("Runtime.releaseObject", { objectId: result.objectId });
  }
  const s = await page.evaluate(() => {
    const c = document.querySelector("canvas.scene:not([hidden])");
    return { room: c?.dataset.room, geo: +(c?.dataset.geometries ?? 0), tex: +(c?.dataset.textures ?? 0), dom: document.getElementsByTagName("*").length, canvases: document.querySelectorAll("canvas.scene").length, ...window.__liveTimers() };
  });
  return { ...s, heap, workers: page.workers().length, listeners };
};

await page.goto(BASE + "#/glosarium");
await page.waitForTimeout(1500);
const mb = (x) => Math.round(x / 1e5) / 10;
const show = (s) => `[${s.room}] heap ${mb(s.heap)} MB · geo ${s.geo} · tex ${s.tex} · DOM ${s.dom} · window ${s.listeners.window} / document ${s.listeners.document} pendengar · interval ${s.intervals} · timeout ${s.timeouts} · worker ${s.workers}`;

if (CENSUS) {
  await cycle(true);
  console.log("sesudah 1 siklus:", show(await snapshot()));
  console.log("galat:", errors.slice(0, 10));
  console.log("API dipanggil:", [...new Set(apiHits)].join(", "));
  await browser.close();
  process.exit(0);
}

const t0 = Date.now();
for (let i = 0; i < WARM; i++) await cycle(false);
const s0 = await snapshot("awal");
console.log(`ℹ pemanasan ${WARM} siklus (${Math.round((Date.now() - t0) / 1000)} dtk): ${show(s0)}`);
const t1 = Date.now();
const mid = [];
for (let i = 0; i < CYCLES; i++) {
  await cycle(false);
  if (process.env.TRACE) { const s = await snapshot(i === CYCLES - 1 ? "akhir" : ""); mid.push(s); console.log(`ℹ siklus ${i + 1}: ${show(s)}`); }
}
const s1 = mid.at(-1) ?? await snapshot("akhir");
console.log(`ℹ ${CYCLES} siklus × ${levels.length} level dengan interaksi dalam ${Math.round((Date.now() - t1) / 1000)} dtk: ${show(s1)}`);
// Simulasi yang dibiarkan berjalan otomatis.
const RUN_S = Number(process.env.RUN_S ?? 20);
const running = [];
for (const [lv, run] of [["m1/mahir", "#m1ma-run"], ["m1/expert", "#m1xv-run"]]) {
  await visit(lv);
  await page.waitForTimeout(800);
  const btn = page.locator(run);
  await btn.click();
  await page.waitForTimeout(300);
  if (await btn.getAttribute("aria-pressed") !== "true") await btn.click(); // sisa siklus sudah berjalan: klik pertama menghentikannya
  await page.waitForTimeout(1500);
  const m0 = await countMQS(), h0 = await page.evaluate(() => document.getElementsByTagName("*").length);
  await page.waitForTimeout(RUN_S * 1000);
  const m1 = await countMQS(), h1 = await page.evaluate(() => document.getElementsByTagName("*").length);
  const pressed = await btn.getAttribute("aria-pressed");
  await btn.click();
  running.push({ lv, m0, m1, h0, h1, pressed });
}
// Director menyimpan SEMUA ruang yang pernah dibangun (16 ruang level), dan isi tiap ruang mengikuti tampilan terakhirnya
// (mis. blok simulasi "8 tinggi terakhir"), jadi total geometri naik-turun dalam batas (terukur 360–412 antarsiklus) walau
// tidak bocor. Toleransi 10%: kebocoran satu geometri saja per kunjungan sudah menambah ±128 dalam 8 siklus.
ok(`${CYCLES} siklus interaksi: geometri GPU tidak naik (toleransi 10%)`, s1.geo > 0 && s1.geo <= s0.geo * 1.1 + 2, `${s0.geo} → ${s1.geo}`);
ok(`${CYCLES} siklus interaksi: tekstur GPU tidak naik`, s1.tex <= s0.tex + 2, `${s0.tex} → ${s1.tex}`);
ok(`${CYCLES} siklus interaksi: heap JS (setelah gc) tidak naik > 15%`, s1.heap <= s0.heap * 1.15, `${mb(s0.heap)} → ${mb(s1.heap)} MB`);
ok(`${CYCLES} siklus interaksi: jumlah elemen DOM tidak naik > 5%`, s1.dom <= s0.dom * 1.05, `${s0.dom} → ${s1.dom}`);
ok(`${CYCLES} siklus interaksi: pendengar window/document tidak bertambah`, s1.listeners.window <= s0.listeners.window && s1.listeners.document <= s0.listeners.document, `${s0.listeners.window}/${s0.listeners.document} → ${s1.listeners.window}/${s1.listeners.document}`);
ok(`${CYCLES} siklus interaksi: interval hidup tidak bertambah`, s1.intervals <= s0.intervals, `${s0.intervals} → ${s1.intervals}`);
ok(`${CYCLES} siklus interaksi: Worker hidup tidak bertambah`, s1.workers <= s0.workers, `${s0.workers} → ${s1.workers}`);
for (const r of running) ok(`Simulasi ${r.lv} berjalan ${RUN_S} dtk: objek MediaQuerySet tidak bertambah`, r.pressed === "true" && r.m1 <= r.m0 + 1, `${r.m0} → ${r.m1}, DOM ${r.h0} → ${r.h1}`);
ok("Tetap satu canvas scene", s1.canvases === 1, `${s1.canvases}`);
ok("Tidak ada permintaan /api/broadcast", !apiHits.some((p) => p.includes("broadcast")), [...new Set(apiHits)].join(", "));
ok("Tanpa galat halaman/konsol", errors.length === 0, errors.slice(0, 3).join(" | "));
await browser.close();
console.log(`\n${results.filter(Boolean).length}/${results.length} lulus`);
