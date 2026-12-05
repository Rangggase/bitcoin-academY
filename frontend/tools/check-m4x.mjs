// Uji browser Modul 4 Expert (pengembangan saja): kunci level, banner, catatan SIMULASI EDUKATIF di setiap widget, Monte Carlo
// (return tetap → hasil dihitung tangan; benih sama → hasil sama), sensitivitas tanggal mulai × interval, overfitting (hari beli
// murah yang dibuat nyata harus ditemukan dan bertahan; uji acak ≈ 1/7), data on-chain (hashrate tersirat dari difficulty, porsi fee
// dengan subsidi setelah halving, korelasi), ILUSTRASI, galat, data basi, axe, ponsel, tanpa bahasa sinyal, tanpa permintaan keluar.
// Backend DI-MOCK lewat page.route dengan data SINTETIS (bukan harga atau statistik jaringan nyata).
// Pakai: `npx.cmd vite preview` lalu `$env:PLAYWRIGHT_BROWSERS_PATH="0"; node tools/check-m4x.mjs [folder]`
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";

const BASE = process.env.ACADEMY_URL ?? "http://127.0.0.1:4173/";
const ORIGIN = new URL(BASE).origin;
const shots = process.argv[2];
if (shots) mkdirSync(shots, { recursive: true });
const axeSrc = readFileSync(new URL("../node_modules/axe-core/axe.min.js", import.meta.url), "utf8");
const results = [];
const ok = (name, pass, detail = "") => { results.push(pass); console.log(`${pass ? "✔" : "✘"} ${name}${detail ? ` — ${detail}` : ""}`); };
// Simulasi Monte Carlo berjalan di Web Worker: setelah jeda, tunggu sampai tidak ada elemen aria-busy (hasil baru sudah tiba).
const pause = async (page, ms) => { await page.waitForTimeout(ms); await page.waitForFunction(() => !document.querySelector('[aria-busy="true"]'), null, { timeout: 30000 }); };
const browser = await chromium.launch();
const t = (a) => Object.fromEntries(a.map((x) => [x, true]));
const UPTO_MENENGAH = {
  "m4/pemula": { quizBest: 1, checklist: t(["c-sumber", "c-pipeline", "c-persen", "c-dca", "c-batas"]), exercises: t(["e-log", "e-baca", "e-dca", "e-geser", "e-tangan"]) },
  "m4/menengah": { quizBest: 1, checklist: t(["c-pipeline", "c-ratelimit", "c-sqlite", "c-refresh", "c-rupiah", "c-lumpsum"]), exercises: t(["e-jejak", "e-ttl", "e-sqlite", "e-kurs", "e-banding", "e-rupiah"]) },
};
const DONE = { ...UPTO_MENENGAH, "m4/mahir": { quizBest: 1, checklist: t(["c-log", "c-vol", "c-mdd", "c-sharpe", "c-korelasi", "c-backtest"]), exercises: t(["e-log", "e-mdd", "e-ekor", "e-sharpe", "e-lookahead", "e-fee"]) } };
const init = (progress) => {
  localStorage.setItem("bitcoin-academy:progress:v1", JSON.stringify(progress));
  localStorage.setItem("bitcoin-academy:visual:v1", JSON.stringify({ quality: "low", motion: "reduced", bloom: false, grain: false, parallax: false }));
};
const axe = async (page) => { await page.evaluate(axeSrc); return page.evaluate(async () => (await window.axe.run(document, { resultTypes: ["violations"] })).violations.map((v) => `${v.id}(${v.impact})×${v.nodes.length}`)); };
const text = async (page, sel) => (await page.locator(sel).first().textContent()) ?? "";
const nf = (v, d) => new Intl.NumberFormat("id-ID", { minimumFractionDigits: d, maximumFractionDigits: d }).format(Math.abs(v));
const pct = (f, d = 1) => `${f < 0 ? "−" : f > 0 ? "+" : ""}${nf(f * 100, d)}%`;
const UNITS = ["H/s", "kH/s", "MH/s", "GH/s", "TH/s", "PH/s", "EH/s", "ZH/s"];
const hashFmt = (v, d = 0) => { let i = 0; while (v >= 1000 && i < UNITS.length - 1) { v /= 1000; i++; } return `${new Intl.NumberFormat("id-ID", { maximumFractionDigits: d }).format(v)} ${UNITS[i]}`; };

// ---------- Data SINTETIS ----------
// BTC: mingguan (Senin) 2013 – 21 Feb 2022 dengan pola 100/150/75/100, lalu harian: 100·g^(minggu sejak 21 Feb 2022), dan setiap
// SENIN 10% lebih murah. Grid mingguan sejak 1 Mar 2022 (Selasa) karena itu punya log return tetap ln g → Monte Carlo bisa dihitung tangan.
const DAY = 86400, W0 = Date.UTC(2013, 0, 7) / 1000, DAILY0 = Date.UTC(2022, 1, 21) / 1000, TEND = Date.UTC(2026, 11, 2) / 1000, G = 1.005;
const PAT = [100, 150, 75, 100];
const btcAt = (x) => (x < DAILY0 ? PAT[Math.floor((x - W0) / (7 * DAY)) % 4]
  : 100 * G ** ((x - DAILY0) / (7 * DAY)) * (new Date(x * 1000).getUTCDay() === 1 ? 0.9 : 1));
const btc = [];
for (let x = W0; x <= TEND; x += x < DAILY0 ? 7 * DAY : DAY) btc.push([x, btcAt(x)]);
const lastBtc = (x) => { let p = null; for (const [tt, v] of btc) { if (tt > x) break; p = v; } return p; };
// Hashrate = 10¹⁶ × harga² (sebelum data harga: 10¹⁵ tetap) → korelasi level dan perubahan sama-sama +1.
const G0 = Date.UTC(2009, 0, 3) / 1000;
const hashrate = [];
for (let x = G0; x <= TEND; x += DAY) hashrate.push([x, x < W0 ? 1e15 : 1e16 * lastBtc(x) ** 2]);
const DIFF = 145088938867954.3, CUR = 970349966507037200000;
const difficulty = [[1231006505, 0, 1, 0], [TEND - 18 * DAY, 975744, 134823837323272.7, 0.908733], [TEND - 5 * DAY, 977760, DIFF, 1.07614]];
// Fee: harian sejak 2023, tinggi blok 840.000 tepat pada hari halving 20 Apr 2024, 144 blok per hari.
const HALV = Date.UTC(2024, 3, 20) / 1000;
const fees = [];
for (let x = Date.UTC(2023, 0, 1) / 1000; x <= TEND; x += DAY) fees.push([x, 840000 + Math.round((x - HALV) / DAY) * 144, x === HALV ? 967_500_000 : x === TEND ? 2_205_107 : 2_000_000]);
const env = (extra) => ({ source: "mempool", source_label: "mempool.space", source_web: "https://mempool.space/", fallback_used: false, truncated: false, stale: false,
  fetched_at: "2026-12-02T12:00:00Z", attempts: [], resolution_note: "DATA UJI SINTETIS.", cached: false, age_s: 0, ttl_s: 3600, ...extra });
const PRICE = env({ range: "max", currency: "USD", points: btc });
const OC = env({ range: "max", source_label: "mempool.space (statistik penambangan)", source_web: "https://mempool.space/graphs/mining/hashrate-difficulty",
  network: "mainnet (baca-saja)", hashrate, difficulty, fees, current: { hashrate: CUR, difficulty: DIFF }, units: { hashrate: "H/s", fees: "satoshi per blok (rata-rata harian)" } });
const OC_STALE = { ...OC, stale: true, stale_reason: "uji", stored_at: "2026-12-01T00:00:00Z", fallback_used: true, truncated: true,
  attempts: [{ source: "mempool.space (statistik penambangan)", ok: false, error: "HTTP 429 (uji)" }], current: null };

const mock = async (page, opts = {}) => {
  await page.route("**/api/**", (route) => {
    const u = new URL(route.request().url());
    const json = (body, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    if (u.pathname === "/api/price/history") return opts.priceDown ? json({ detail: "Semua sumber harga gagal (uji)." }, 502) : json(PRICE);
    if (u.pathname === "/api/onchain/mining") return opts.ocDown ? json({ detail: "Semua sumber data on-chain gagal (uji)." }, 502) : json(opts.ocStale ? OC_STALE : OC);
    return json({ detail: "tidak dikenal" }, 404);
  });
};
const setSeed = async (page, v) => { await page.locator("#mc-seed").fill(String(v)); await page.locator("#mc-seed").dispatchEvent("change"); };
const URL_X = BASE + "#/modul/m4/expert";

{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.addInitScript(init, UPTO_MENENGAH);
  await page.goto(URL_X);
  await pause(page, 1200);
  ok("Tanpa M4 Mahir selesai, level Expert terkunci", (await page.getByRole("heading", { name: "Level terkunci" }).count()) === 1);
  await ctx.close();
}

{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [], foreign = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("request", (r) => { if (!r.url().startsWith(ORIGIN) && !r.url().startsWith("data:")) foreign.push(r.url()); });
  await page.addInitScript(init, DONE);
  await mock(page);
  await page.goto(URL_X);
  await page.waitForSelector("#monte-carlo", { timeout: 20000 });
  const ids = ["monte-carlo", "asumsi-tren", "sensitivitas", "overfitting", "on-chain", "korelasi-palsu", "batasan"];
  const secs = await page.locator(ids.map((i) => `section#${i}`).join(", ")).count();
  ok("Level Expert terbuka setelah Mahir selesai: 7 bagian + banner", secs === 7 && /Simulasi edukatif/.test(await text(page, "#m4-edu")), `${secs} bagian`);
  await page.waitForSelector("#mc-result", { timeout: 15000 });
  await page.waitForSelector("#sens-result", { timeout: 15000 });
  await page.waitForSelector("#of-result", { timeout: 15000 });
  await page.waitForSelector("#oc-result", { timeout: 15000 });
  // Widget dibangun bertahap setelah frame pertama (bagian 15); tunggu sebelum menghitung (lihat check-m4m).
  await page.waitForFunction((k) => document.querySelectorAll(".widget .edu-note").length >= k, 4, { timeout: 15000 }).catch(() => {});
  ok("Setiap widget (4) memuat catatan SIMULASI EDUKATIF", (await page.locator(".widget .edu-note").count()) === 4);
  ok("Sumbu dan satuan dijelaskan untuk setiap grafik (5 catatan sumbu)", (await page.locator(".axis-note").count()) === 5);

  // 1. Monte Carlo: sampel sejak 2022 = return tetap ln g → semua jalur sama, dihitung tangan.
  await page.locator("#mc-sample").selectOption("2022");
  await page.locator("#mc-drift").selectOption("historis");
  await pause(page, 300);
  const H = 156, dca = (G * (G ** H - 1)) / ((G - 1) * H) - 1, lump = G ** H - 1;
  const mt = (await text(page, "#mc-table")).replace(/\s/g, "");
  ok("Monte Carlo, return tetap (dihitung tangan): DCA (1/H)·Σg^m − 1, lump sum g^H − 1", mt.includes(`Median(50%)${pct(dca)}${pct(lump)}`) && mt.includes(`5%terburuk${pct(dca)}${pct(lump)}`), `${pct(dca)} / ${pct(lump)}`);
  ok("Return tetap: peluang rugi 0% dan asumsi tren = 52·ln g per tahun", mt.includes("Peluangberakhirrugi(dimodel)0,0%0,0%") && (await text(page, "#mc-out")).includes(`${pct(52 * Math.log(G))} per tahun (dari sampel)`));
  await page.locator("#mc-drift").selectOption("nol");
  await pause(page, 300);
  ok("Tren dinolkan: return tetap menjadi 0 → median 0%", /Median hasil DCA 0,0%; 90% jalur di antara 0,0% dan 0,0%/.test(await text(page, "#mc-result")), (await text(page, "#mc-result")).slice(0, 140));
  ok("Grafik kipas: 5 garis persentil + garis impas", (await page.locator("#monte-carlo path[data-series]").count()) === 5 && (await page.locator("#monte-carlo line.pchart-ref").count()) === 1 && (await page.locator("#sensitivitas line.pchart-ref").count()) === 1);
  // Sampel 2014 (return bervariasi): benih menentukan hasil secara deterministik.
  await page.locator("#mc-sample").selectOption("2014");
  await pause(page, 300);
  const a = await text(page, "#mc-table");
  await setSeed(page, 7);
  await pause(page, 300);
  const b = await text(page, "#mc-table");
  await setSeed(page, 2026);
  await pause(page, 300);
  ok("Benih sama → hasil sama persis; benih lain → hasil lain", a === (await text(page, "#mc-table")) && a !== b);
  ok("Histogram hasil akhir tergambar", (await page.locator("#monte-carlo rect.hist-bar").count()) > 3);
  await page.locator("#mc-reseed").click();
  await pause(page, 300);
  ok("Tombol “Benih lain” mengganti benih dan menghitung ulang", (await page.locator("#mc-seed").inputValue()) !== "2026" && (await text(page, "#mc-table")) !== a);
  await setSeed(page, 0);
  await pause(page, 200);
  ok("Benih tidak sah ditolak", /Benih harus bilangan bulat/.test(await text(page, "#mc-result")));
  await setSeed(page, 2026);

  // 2. Sensitivitas: 120 tanggal mulai sejak 2014 (Jan 2014 – Des 2023), 72 sejak 2018, celah data mingguan diberi tahu.
  ok("Sensitivitas 3 tahun sejak 2014: 120 tanggal mulai", /^120 tanggal mulai/.test(await text(page, "#sens-result")), (await text(page, "#sens-result")).slice(0, 60));
  await page.locator("#sens-from").selectOption("2018");
  await pause(page, 300);
  ok("Sejak 2018: 72 tanggal mulai, tabel 3 interval, 3 garis", /^72 tanggal mulai/.test(await text(page, "#sens-result")) && (await page.locator("#sens-table tbody tr").count()) === 3 && (await page.locator("#sensitivitas path[data-series]").count()) === 3);
  ok("Celah data mingguan sebelum 2022 diberitahukan", /basi sampai \d+ hari/.test(await text(page, "#sens-gap")));
  await page.locator("#sens-horizon").selectOption("1826");
  await pause(page, 300);
  ok("Horizon 5 tahun sejak 2018: 48 tanggal mulai", /^48 tanggal mulai/.test(await text(page, "#sens-result")), (await text(page, "#sens-result")).slice(0, 40));

  // 3. Overfitting: Senin dibuat 10% lebih murah → pola nyata ditemukan dan bertahan di paruh kedua.
  const of = await text(page, "#of-result");
  ok("Hari beli termurah in-sample = Senin, peringkat 1 di paruh kedua (pola nyata)", /hari termurah Senin, rata-rata biaya −\d/.test(of) && /peringkat 1 dari 7/.test(of), of.slice(0, 150));
  ok("Baris terpilih disorot di tabel", (await text(page, "#of-table tr.best th")) === "Senin");
  await page.locator("#of-trials").click();
  await page.waitForSelector("#of-trials-result", { timeout: 20000 });
  const tr = await text(page, "#of-trials-result");
  const kept = Number((/pada (\d+)% percobaan/.exec(tr) ?? [])[1]);
  ok("200 uji acak: hari terbaik jarang bertahan (≈ 1/7)", kept >= 0 && kept < 35 && /kebetulan murni ≈ 14%/.test(tr), `${kept}%`);

  // 4. On-chain
  const implied = (DIFF * 2 ** 32) / 600;
  const oc = await text(page, "#oc-out");
  ok("Hashrate tersirat = difficulty × 2³² ÷ 600", oc.includes(`= ${hashFmt(implied, 2)} (bila blok tepat 10 menit)`) && oc.includes(`${hashFmt(CUR, 2)}, selisih ${pct(CUR / implied - 1)}`), hashFmt(implied, 2));
  ok("Data diberi label jaringan utama baca-saja", /mainnet \(baca-saja\)/.test(oc) && /Tidak ada alamat, transaksi, atau dompet/.test(await text(page, "#on-chain .widget")));
  const adj = (await text(page, "#oc-adj-table")).replace(/\s/g, "");
  ok("Tabel penyesuaian: terbaru di atas, +7,61% dan −9,13%", /977\.760145,09\+7,61%/.test(adj) && /975\.744134,82−9,13%/.test(adj), adj.slice(0, 120));
  const feeLbl = (await page.locator("#on-chain .pchart-svg").nth(1).getAttribute("aria-label")) ?? "";
  const share = 0.02205107 / (3.125 + 0.02205107);
  ok("Porsi fee hari terakhir memakai subsidi 3,125 BTC setelah halving", feeLbl.includes(`: ${nf(share * 100, 1)}%.`), feeLbl.slice(-60));
  await page.locator("#oc-fee-view").selectOption("btc");
  await pause(page, 200);
  ok("Ukuran fee BTC: 2.205.107 sat = 0,022 BTC", ((await page.locator("#on-chain .pchart-svg").nth(1).getAttribute("aria-label")) ?? "").includes(": 0,022 BTC."));
  await page.waitForSelector("#oc-corr-note", { timeout: 10000 });
  const cr = (await text(page, "#oc-corr")).replace(/\s/g, "");
  ok("Korelasi level dan perubahan: hashrate = k·harga² → +1,00 dan +1,00", cr.includes("ln(hashrate)+1,00") && cr.includes("(logreturn)+1,00"), cr.slice(0, 120));
  await page.locator("#oc-view").selectOption("all");
  await pause(page, 200);
  ok("Rentang sejak 2009 dimulai pada blok genesis (3 Jan 2009)", /2009/.test(((await page.locator("#on-chain .pchart-svg").first().getAttribute("aria-label")) ?? "")));
  ok("Dua catatan sumber (statistik jaringan + harga) dengan waktu pengambilan", (await page.locator("#on-chain .src-note").count()) === 2 && /statistik jaringan utama/.test(await text(page, "#on-chain .src-note")));

  const body = await page.locator("main").innerText();
  ok("Tanpa bahasa sinyal/rekomendasi", !/(beli|jual) sekarang|sinyal beli:|sinyal jual:|rekomendasi:|saatnya (beli|jual)/i.test(body));
  const v = await axe(page);
  ok("Desktop: axe tanpa pelanggaran", v.length === 0, v.join(", "));
  if (shots) {
    await page.locator("#monte-carlo").scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${shots}/1440-m4x.jpg`, type: "jpeg", quality: 70, fullPage: false });
  }
  ok("Tanpa galat konsol/CSP", errors.length === 0, errors.join(" | ").slice(0, 200));
  ok("Tanpa permintaan ke luar origin", foreign.length === 0, foreign.slice(0, 3).join(" | "));
  await ctx.close();
}

{
  // Backend harga mati: Monte Carlo dan sensitivitas boleh ILUSTRASI berlabel; overfitting tidak punya versi ilustrasi.
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.addInitScript(init, DONE);
  await mock(page, { priceDown: true });
  await page.goto(URL_X);
  await page.waitForSelector("#mc-illus", { state: "visible", timeout: 20000 });
  await page.locator("#mc-illus").click();
  await page.waitForSelector("#mc-result", { timeout: 10000 });
  const lbl = (await page.locator("#monte-carlo svg.pchart-svg").first().getAttribute("aria-label")) ?? "";
  ok("Harga mati: Monte Carlo dengan data ILUSTRASI berlabel", /^ILUSTRASI/.test(lbl) && /^ILUSTRASI/.test(await text(page, "#mc-result")) && (await page.locator("#monte-carlo [data-illustration]").count()) === 1);
  ok("Harga mati: overfitting tanpa data karangan (hanya galat + coba lagi)", (await page.locator("#of-illus").count()) === 0 && (await page.locator("#of-retry").isVisible()) && (await page.locator("#of-table").count()) === 0);
  ok("Harga mati: data on-chain tetap tampil, korelasi dilewati", (await page.locator("#oc-result").count()) === 1 && (await page.locator("#oc-corr-note").count()) === 0);
  await ctx.close();
}

{
  // Data on-chain gagal total, lalu data basi + terpotong
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.addInitScript(init, DONE);
  await mock(page, { ocDown: true });
  await page.goto(URL_X);
  await page.waitForFunction(() => /tidak ada versi ilustrasi/.test(document.querySelector("#oc-status")?.textContent ?? ""), null, { timeout: 15000, polling: 100 });
  ok("On-chain gagal: galat + tombol coba lagi, tanpa grafik karangan", (await page.locator("#oc-retry").isVisible()) && (await page.locator("#on-chain path[data-series]").count()) === 0 && /gagal \(uji\)/.test(await text(page, "#oc-status")));
  await ctx.close();
  const ctx2 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const p2 = await ctx2.newPage();
  await p2.addInitScript(init, DONE);
  await mock(p2, { ocStale: true });
  await p2.goto(URL_X);
  await p2.waitForSelector("#oc-result", { timeout: 15000 });
  const srcTxt = await text(p2, "#on-chain .src-note");
  ok("On-chain basi: label DATA BASI, catatan data dipotong 3 tahun, tanpa angka “terkini”", /DATA BASI/.test(srcTxt) && /sumber cadangan hanya 3 tahun terakhir/.test(srcTxt) && !/Estimasi hashrate terkini/.test(await text(p2, "#oc-out")));
  await ctx2.close();
}

{
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.addInitScript(init, DONE);
  await mock(page);
  await page.goto(URL_X);
  await page.locator("#lr-tab-materi").click(); // ponsel membuka tab Visual lebih dulu sejak level ini punya visual
  await page.waitForSelector("#mc-table", { timeout: 20000 });
  await page.waitForSelector("#oc-corr-note", { timeout: 20000 });
  await page.locator("#on-chain").scrollIntoViewIfNeeded();
  await pause(page, 400);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok("Ponsel 375 px: tanpa luapan horizontal", over === 0, `${over}px`);
  if (shots) await page.screenshot({ path: `${shots}/375-m4x-onchain.jpg`, type: "jpeg", quality: 75 });
  const v = await axe(page);
  ok("Ponsel: axe tanpa pelanggaran", v.length === 0, v.join(", "));
  await ctx.close();
}
await browser.close();
const fail = results.filter((x) => !x).length;
console.log(`\n${results.length - fail}/${results.length} lulus`);
process.exit(fail ? 1 : 0);
