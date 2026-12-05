// Uji browser Modul 4 Menengah (pengembangan saja): kunci level, banner, panel pipeline, harga terkini dengan penyegaran
// otomatis (jam tiruan: interval 60 dtk, cache, backoff, jeda saat tab tersembunyi, mati), kurs USD/IDR, DCA vs lump sum
// (USD dan Rupiah, dihitung tangan), data ILUSTRASI, axe, ponsel, tanpa permintaan ke luar origin.
// Backend DI-MOCK lewat page.route dengan data SINTETIS (bukan harga nyata).
// Pakai: `npx.cmd vite preview` lalu `$env:PLAYWRIGHT_BROWSERS_PATH="0"; node tools/check-m4m.mjs [folder]`
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";

const BASE = process.env.ACADEMY_URL ?? "http://127.0.0.1:4173/";
const ORIGIN = new URL(BASE).origin;
const shots = process.argv[2];
if (shots) mkdirSync(shots, { recursive: true });
const axeSrc = readFileSync(new URL("../node_modules/axe-core/axe.min.js", import.meta.url), "utf8");
const results = [];
const ok = (name, pass, detail = "") => { results.push(pass); console.log(`${pass ? "✔" : "✘"} ${name}${detail ? ` — ${detail}` : ""}`); };
const browser = await chromium.launch();
const t = (a) => Object.fromEntries(a.map((x) => [x, true]));
const PEMULA_DONE = { "m4/pemula": { quizBest: 1, checklist: t(["c-sumber", "c-pipeline", "c-persen", "c-dca", "c-batas"]), exercises: t(["e-log", "e-baca", "e-dca", "e-geser", "e-tangan"]) } };
const init = (progress) => {
  localStorage.setItem("bitcoin-academy:progress:v1", JSON.stringify(progress));
  localStorage.setItem("bitcoin-academy:visual:v1", JSON.stringify({ quality: "low", motion: "reduced", bloom: false, grain: false, parallax: false }));
};
const axe = async (page) => { await page.evaluate(axeSrc); return page.evaluate(async () => (await window.axe.run(document, { resultTypes: ["violations"] })).violations.map((v) => `${v.id}(${v.impact})×${v.nodes.length}`)); };
const text = async (page, sel) => (await page.locator(sel).first().textContent()) ?? "";

// ---------- Data SINTETIS ----------
const DAY = 86400, T0 = Date.UTC(2024, 0, 1) / 1000, TEND = Date.UTC(2026, 11, 2) / 1000, T2025 = Date.UTC(2025, 0, 1) / 1000;
const PAT = [10000, 5000, 20000, 10000];
const priceOf = (x) => PAT[Math.floor((x - T0) / (7 * DAY)) % 4];
const prices = [];
for (let x = T0; x <= TEND; x += x < T2025 ? 7 * DAY : DAY) prices.push([x, priceOf(x)]);
// Kurs: Rp15.000 pada minggu pertama 2024, lalu Rp16.000 (Rupiah melemah), hanya hari kerja (Senin–Jumat).
const fx = [];
for (let x = T0; x <= TEND; x += DAY) { const wd = new Date(x * 1000).getUTCDay(); if (wd !== 0 && wd !== 6) fx.push([x, x < T0 + 7 * DAY ? 15000 : 16000]); }
const env = (extra) => ({ source: "mempool", source_label: "mempool.space", source_web: "https://mempool.space/", fallback_used: false, truncated: false, stale: false,
  fetched_at: "2026-12-02T12:00:00Z", attempts: [], resolution_note: "DATA UJI SINTETIS.", cached: false, age_s: 0, ttl_s: 3600, ...extra });
const PRICE = env({ range: "max", currency: "USD", points: prices });
const FX = env({ range: "max", pair: "USD/IDR", source: "ecb", source_label: "Kurs referensi ECB (lewat Frankfurter)", source_web: "https://frankfurter.dev/", points: fx });
const NOW_MS = Date.UTC(2026, 11, 3, 1, 0, 0);
const latest = (over) => ({ source: "coingecko", source_label: "CoinGecko", source_web: "https://www.coingecko.com/", usd: 59748, idr: 1099898407, idr_source: "coingecko",
  idr_note: "Harga Rupiah langsung dari CoinGecko.", source_time: NOW_MS / 1000 - 30, fetched_at: new Date(NOW_MS - 5000).toISOString(), fallback_used: false, attempts: [],
  stale: false, cached: false, age_s: 0, ttl_s: 60, ...over });
const PIPE = { cache: [{ key: "latest", age_s: 5, ttl_s: 60 }, { key: "fx:max", age_s: 100, ttl_s: 21600 }],
  db: { file: "prices.sqlite", bytes: 442368, series: [{ kind: "btc_usd", source: "mempool", rows: 2349, first_day: 1279497600, last_day: TEND, updated_at: NOW_MS / 1000 }, { kind: "usd_idr", source: "ecb", rows: 4196, first_day: 1279238400, last_day: TEND, updated_at: NOW_MS / 1000 }], ticks: { rows: 2, first_at: NOW_MS / 1000 - 60, last_at: NOW_MS / 1000 }, log_rows: 3 },
  log: [{ at: NOW_MS / 1000, endpoint: "price/latest", outcome: "cache", source: null, detail: "umur 5 dtk dari TTL 60 dtk", ms: 0 }, { at: NOW_MS / 1000 - 60, endpoint: "price/latest", outcome: "upstream", source: "coingecko", detail: null, ms: 725 }, { at: NOW_MS / 1000 - 90, endpoint: "fx/history", outcome: "fallback", source: "coingecko-implied", detail: "ECB: HTTP 503", ms: 4609 }],
  ticks: [{ at: NOW_MS / 1000 - 60, source: "coingecko", usd: 59700, idr: null, idr_source: null, source_time: null }, { at: NOW_MS / 1000, source: "coingecko", usd: 59748, idr: null, idr_source: null, source_time: null }], ttl: {} };

const mock = async (page, opts = {}) => {
  const st = { latest: 0, latestMode: "ok", priceDown: !!opts.priceDown };
  await page.route("**/api/**", (route) => {
    const u = new URL(route.request().url());
    const json = (body, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    if (u.pathname === "/api/price/history") return st.priceDown ? json({ detail: "Semua sumber harga gagal (uji)." }, 502) : json(PRICE);
    if (u.pathname === "/api/fx/history") return st.priceDown ? json({ detail: "Semua sumber kurs gagal (uji)." }, 502) : json(FX);
    if (u.pathname === "/api/price/pipeline") return json(PIPE);
    if (u.pathname === "/api/price/latest") {
      st.latest++;
      if (st.latestMode === "down") return json({ detail: "Semua sumber harga terkini gagal (uji)." }, 502);
      if (st.latestMode === "stale") return json(latest({ stale: true, stale_reason: "CoinGecko: HTTP 503 (uji)", source_label: "coingecko (tersimpan di SQLite)", cached: true, age_s: null }));
      return json(st.latest === 1 ? latest() : latest({ cached: true, age_s: 12 }));
    }
    return json({ detail: "tidak dikenal" }, 404);
  });
  return st;
};
const setCmp = async (page, o) => {
  if (o.cur) await page.locator("#cmp-cur").selectOption(o.cur);
  if (o.amount !== undefined) await page.locator("#cmp-amount").fill(String(o.amount));
  if (o.interval) await page.locator("#cmp-interval").selectOption(o.interval);
  if (o.start) await page.locator("#cmp-start").fill(o.start);
  if (o.end) await page.locator("#cmp-end").fill(o.end);
  await page.waitForTimeout(150);
};
const cell = async (page, r, c) => text(page, `#cmp-table tbody tr:nth-child(${r}) td:nth-of-type(${c})`);

{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.addInitScript(init, {});
  await page.goto(BASE + "#/modul/m4/menengah");
  await page.waitForTimeout(1200);
  ok("Tanpa M4 Pemula selesai, level Menengah terkunci", (await page.getByRole("heading", { name: "Level terkunci" }).count()) === 1);
  await ctx.close();
}

{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [], foreign = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("request", (r) => { if (!r.url().startsWith(ORIGIN) && !r.url().startsWith("data:")) foreign.push(r.url()); });
  await page.clock.install({ time: new Date(NOW_MS) });
  await page.addInitScript(init, PEMULA_DONE);
  const st = await mock(page);
  await page.goto(BASE + "#/modul/m4/menengah");
  await page.waitForSelector("#pipeline-data", { timeout: 20000 });
  const secs = await page.locator("section#pipeline-data, section#cache-ratelimit, section#sqlite, section#auto-refresh, section#rupiah, section#dca-lumpsum, section#batasan").count();
  ok("Level Menengah terbuka setelah Pemula selesai: 7 bagian + banner", secs === 7 && /Simulasi edukatif/.test(await text(page, "#m4-edu")), `${secs} bagian`);
  // Widget dibangun bertahap setelah frame pertama (bagian 15); tunggu sampai keempatnya ada sebelum menghitung. Tanpa ini
  // hitungannya bisa 3 saat mesin sibuk (terjadi sekali di regresi bagian 17).
  await page.waitForFunction(() => document.querySelectorAll(".widget .edu-note").length >= 4, null, { timeout: 15000 }).catch(() => {});
  ok("Setiap widget memuat catatan SIMULASI EDUKATIF", (await page.locator(".widget .edu-note").count()) === 4);

  // Panel pipeline
  await page.waitForSelector("#pl-log", { timeout: 10000 });
  const outcomes = await page.locator("#pl-log tbody .outcome").allTextContents();
  ok("Pipeline: jejak memuat cache, sumber utama, cadangan", outcomes.join("|") === "cache (tidak ke sumber)|sumber utama|sumber cadangan", outcomes.join("|"));
  const db = await text(page, "#pl-db");
  ok("Pipeline: tabel SQLite (harga 2.349 baris, kurs 4.196 baris) dan cache", /Harga BTC \(USD\)mempool2\.349/.test(db) && /Kurs USD\/IDRecb4\.196/.test(db) && (await page.locator("#pl-cache tbody tr").count()) === 2, db.slice(0, 120));

  // Harga terkini
  await page.waitForFunction(() => /59\.748/.test(document.querySelector("#lp-usd")?.textContent ?? ""), null, { timeout: 10000, polling: 100 });
  const usdT = await text(page, "#lp-usd"), idrT = await text(page, "#lp-idr");
  ok("Harga terkini: USD dan Rupiah", /US\$\s?59\.748/.test(usdT) && /Rp\s?1\.099\.898\.407/.test(idrT), `${usdT} | ${idrT}`);
  const meta1 = await text(page, "#lp-meta");
  ok("Harga terkini: dua waktu (sumber 30 dtk lalu, backend) dan status 'baru diambil'", /3\d dtk lalu/.test(meta1) && /baru diambil dari sumber/.test(meta1), meta1.slice(0, 160));
  await page.clock.pauseAt(new Date((await page.evaluate(() => Date.now())) + 500));
  const n0 = st.latest;
  await page.clock.runFor(50_000);
  await page.waitForTimeout(100);
  ok("Belum 60 dtk: belum ada permintaan baru", st.latest === n0, `${st.latest - n0}`);
  await page.clock.runFor(12_000);
  await page.waitForFunction(() => /dari cache/.test(document.querySelector("#lp-meta")?.textContent ?? ""), null, { timeout: 5000, polling: 100 });
  ok("Penyegaran otomatis setelah 60 dtk; jawaban dari cache backend (umur 12 dtk)", st.latest === n0 + 1 && /umur 12 dtk dari TTL 60 dtk/.test(await text(page, "#lp-meta")));
  ok("Hitung mundur penyegaran berikutnya tampil", /Penyegaran berikutnya dalam \d+ dtk/.test(await text(page, "#lp-next")), await text(page, "#lp-next"));
  // Backoff
  st.latestMode = "down";
  await page.clock.runFor(61_000);
  await page.waitForFunction(() => /Coba lagi otomatis dalam 120 dtk/.test(document.querySelector("#lp-status")?.textContent ?? ""), null, { timeout: 5000, polling: 100 });
  const n1 = st.latest;
  await page.clock.runFor(100_000);
  await page.waitForTimeout(100);
  const noEarly = st.latest === n1;
  await page.clock.runFor(21_000);
  await page.waitForFunction(() => /dalam 240 dtk/.test(document.querySelector("#lp-status")?.textContent ?? ""), null, { timeout: 5000, polling: 100 });
  ok("Galat: backoff eksponensial 120 dtk lalu 240 dtk (tidak mencoba lebih awal)", noEarly && st.latest === n1 + 1, `${await text(page, "#lp-status")}`);
  // Data basi
  st.latestMode = "stale";
  await page.locator("#lp-now").click();
  await page.waitForSelector("#lp-stale", { timeout: 5000 });
  ok("Data basi dari SQLite diberi label BASI + alasan", /DATA BASI: CoinGecko: HTTP 503/.test(await text(page, "#lp-stale")));
  // Jeda saat tab tersembunyi
  st.latestMode = "ok";
  await page.evaluate(() => { Object.defineProperty(document, "hidden", { value: true, configurable: true }); document.dispatchEvent(new Event("visibilitychange")); });
  const n2 = st.latest;
  await page.clock.runFor(300_000);
  await page.waitForTimeout(100);
  ok("Tab tersembunyi: penyegaran dijeda (5 menit tanpa permintaan)", st.latest === n2 && /Dijeda/.test(await text(page, "#lp-next")), await text(page, "#lp-next"));
  await page.evaluate(() => { Object.defineProperty(document, "hidden", { value: false, configurable: true }); document.dispatchEvent(new Event("visibilitychange")); });
  await page.waitForTimeout(300);
  ok("Tab terlihat lagi: langsung mengambil karena jadwal sudah lewat", st.latest === n2 + 1, `${st.latest - n2}`);
  await page.locator("#lp-auto").uncheck();
  const n3 = st.latest;
  await page.clock.runFor(300_000);
  await page.waitForTimeout(100);
  ok("Penyegaran otomatis dimatikan: tidak ada permintaan", st.latest === n3 && /mati/.test(await text(page, "#lp-next")));
  ok("Grafik harga tersimpan (SQLite) tergambar", ((await page.locator("#auto-refresh path[data-series='tick']").getAttribute("d")) ?? "").length > 10);
  if (shots) { await page.locator("#auto-refresh .widget").scrollIntoViewIfNeeded(); await page.screenshot({ path: `${shots}/1440-m4m-live.jpg`, type: "jpeg", quality: 75 }); }

  // Kurs
  await page.waitForSelector("#fx-calc-result", { timeout: 10000 });
  const fxs = await text(page, "#fx-summary");
  ok("Kurs: Rp15.000 → Rp16.000, Rupiah MELEMAH", /Rp15\.000/.test(fxs) && /Rp16\.000/.test(fxs) && /MELEMAH/.test(fxs), fxs.slice(0, 140));
  ok("Kurs: harga BTC dalam Rupiah = USD × kurs hari yang sama", /US\$\s?10\.000 × Rp16\.000/.test(await text(page, "#fx-calc-result")) && /Rp\s?160\.000\.000/.test(await text(page, "#fx-calc-result")), await text(page, "#fx-calc-result"));
  await page.locator("#fx-r-1y").click();
  ok("Kurs: tombol rentang aktif ditandai", (await page.locator("#fx-r-1y").getAttribute("aria-pressed")) === "true");
  ok("Kurs: atribusi ECB lewat Frankfurter", /ECB/.test(await text(page, "#fx-src")) && (await page.locator("#fx-src a").getAttribute("href")) === "https://frankfurter.dev/");

  // DCA vs lump sum (USD, dihitung tangan)
  await page.waitForFunction(() => (document.querySelector("#cmp-cur option[value='IDR']")?.disabled === false), null, { timeout: 10000, polling: 100 });
  await setCmp(page, { cur: "USD", amount: 100, interval: "mingguan", start: "2024-01-01", end: "2024-01-22" });
  const r1 = await text(page, "#cmp-result");
  ok("USD: DCA 450 (+12,50%), lump sum 400 (+0,00%), selisih −50", /DCA US\$\s?450,00 \(\+12,50%\)/.test(r1) && /lump sum US\$\s?400,00 \(\+0,00%\)/.test(r1) && /−US\$\s?50,00/.test(r1), r1);
  ok("USD: BTC 0,045 vs 0,04; rata-rata biaya 8.888,89 vs 10.000", /0,04500000/.test(await cell(page, 3, 1)) && /0,04000000/.test(await cell(page, 3, 2)) && /8\.888,89/.test(await cell(page, 4, 1)) && /10\.000,00/.test(await cell(page, 4, 2)));
  ok("USD: rugi di atas kertas terdalam DCA −25%, lump sum −50% (8 Jan 2024)", /−25,00% \(8 Jan 2024\)/.test(await cell(page, 7, 1)) && /−50,00% \(8 Jan 2024\)/.test(await cell(page, 7, 2)));
  ok("USD: lump sum lebih tinggi pada 75% titik, dengan peringatan bisa berbalik", /75% titik/.test(await text(page, "#cmp-ahead")) && /bisa berbalik/.test(await text(page, "#cmp-ahead")));
  // Rupiah
  await setCmp(page, { cur: "IDR" });
  ok("Ganti ke Rupiah: nominal bawaan Rp1.500.000", (await page.locator("#cmp-amount").inputValue()) === "1500000");
  await setCmp(page, { start: "2024-01-01", end: "2024-01-08" });
  const r2 = await text(page, "#cmp-result");
  ok("Rupiah: DCA Rp2.300.000 (−23,33%), lump sum Rp1.600.000 (−46,67%)", /DCA Rp\s?2\.300\.000 \(−23,33%\)/.test(r2) && /lump sum Rp\s?1\.600\.000 \(−46,67%\)/.test(r2), r2);
  ok("Rupiah: catatan kurs Rp15.000 → Rp16.000, Rupiah melemah", /Rp15\.000 \(1 Jan 2024\) → Rp16\.000 \(8 Jan 2024\), \+6,67%: Rupiah melemah/.test(await text(page, "#cmp-fx")), await text(page, "#cmp-fx"));
  await setCmp(page, { cur: "USD", start: "2025-06-01", end: "2026-12-02" });
  const paths = await Promise.all(["dca", "lump", "setor"].map(async (s) => ((await page.locator(`#dca-lumpsum path[data-series='${s}']`).getAttribute("d")) ?? "").length));
  ok("Grafik: tiga garis (nilai DCA, nilai lump sum, setoran DCA)", paths.every((n) => n > 200), paths.join(","));
  await setCmp(page, { start: "2025-06-01", end: "2025-05-01" });
  ok("Validasi: tanggal akhir sebelum mulai", /Tanggal akhir harus setelah/.test(await text(page, "#cmp-result")));
  if (shots) { await setCmp(page, { start: "2025-06-01", end: "2026-12-02" }); await page.locator("#dca-lumpsum .widget").scrollIntoViewIfNeeded(); await page.screenshot({ path: `${shots}/1440-m4m-banding.jpg`, type: "jpeg", quality: 75 }); }

  await page.locator("#lp-auto").check(); // nyalakan lagi agar uji "meninggalkan halaman" bermakna
  await page.waitForTimeout(300);
  await page.clock.resume();
  const v = await axe(page);
  ok("axe tanpa pelanggaran", v.length === 0, v.join(", "));
  await page.goto(BASE + "#/glosarium");
  await page.waitForTimeout(800);
  ok("Glosarium memuat istilah baru (Lump sum, Single-flight, UPSERT)", (await page.locator("dt", { hasText: "Lump sum" }).count()) === 1 && (await page.locator("dt", { hasText: "Single-flight" }).count()) === 1 && (await page.locator("dt", { hasText: "UPSERT" }).count()) === 1);
  const n4 = st.latest;
  await page.clock.runFor(600_000);
  await page.waitForTimeout(100);
  ok("Meninggalkan halaman menghentikan penyegaran otomatis", st.latest === n4);
  ok("Tanpa galat konsol/CSP selain 502 yang disengaja", errors.filter((e) => !/502/.test(e)).length === 0, errors.filter((e) => !/502/.test(e)).join(" | ").slice(0, 200));
  ok("Tanpa permintaan ke luar origin", foreign.length === 0, foreign.slice(0, 3).join(" | "));
  await ctx.close();
}

{
  // Backend mati: perbandingan dengan data ILUSTRASI (USD saja)
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.addInitScript(init, PEMULA_DONE);
  await mock(page, { priceDown: true });
  await page.goto(BASE + "#/modul/m4/menengah");
  await page.waitForSelector("#cmp-illus", { state: "visible", timeout: 20000 });
  await page.locator("#cmp-illus").click();
  await page.waitForTimeout(300);
  const lbl = (await page.locator("#dca-lumpsum svg.pchart-svg").getAttribute("aria-label")) ?? "";
  ok("Backend mati: data ILUSTRASI berlabel, Rupiah dinonaktifkan", /^ILUSTRASI/.test(lbl) && (await page.locator("#cmp-cur option[value='IDR']").isDisabled()) && (await page.locator("#dca-lumpsum [data-illustration]").count()) === 1);
  ok("Backend mati: grafik kurs menampilkan galat + tombol coba lagi", /Semua sumber kurs gagal \(uji\)/.test(await text(page, "#fx-status")) && (await page.locator("#fx-retry").isVisible()));
  await ctx.close();
}

{
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.addInitScript(init, PEMULA_DONE);
  await mock(page);
  await page.goto(BASE + "#/modul/m4/menengah");
  // Level ini kini ruang level tiga zona: di ponsel tab Visual terbuka lebih dulu, jadi buka tab Materi.
  await page.locator("#lr-tab-materi").click();
  await page.waitForSelector("#cmp-table", { timeout: 20000 });
  await page.waitForSelector("#pl-log", { timeout: 10000 });
  await page.locator("#dca-lumpsum").scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok("Ponsel 375 px: tanpa luapan horizontal", over === 0, `${over}px`);
  if (shots) await page.screenshot({ path: `${shots}/375-m4m-banding.jpg`, type: "jpeg", quality: 75 });
  const v = await axe(page);
  ok("Ponsel: axe tanpa pelanggaran", v.length === 0, v.join(", "));
  await ctx.close();
}
await browser.close();
const fail = results.filter((x) => !x).length;
console.log(`\n${results.length - fail}/${results.length} lulus`);
process.exit(fail ? 1 : 0);
