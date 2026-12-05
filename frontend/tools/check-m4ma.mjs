// Uji browser Modul 4 Mahir (pengembangan saja): kunci level, banner, catatan SIMULASI EDUKATIF di setiap widget, log return
// (dihitung tangan), risiko BTC vs emas (max drawdown), korelasi (r = ±1 dari data yang dibuat sejajar), backtest dengan penjaga
// look-ahead, skenario fee, data ILUSTRASI, galat emas, axe, ponsel, tanpa bahasa sinyal, tanpa permintaan ke luar origin.
// Backend DI-MOCK lewat page.route dengan data SINTETIS (bukan harga nyata).
// Pakai: `npx.cmd vite preview` lalu `$env:PLAYWRIGHT_BROWSERS_PATH="0"; node tools/check-m4ma.mjs [folder]`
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
const PEMULA = { "m4/pemula": { quizBest: 1, checklist: t(["c-sumber", "c-pipeline", "c-persen", "c-dca", "c-batas"]), exercises: t(["e-log", "e-baca", "e-dca", "e-geser", "e-tangan"]) } };
const DONE = { ...PEMULA, "m4/menengah": { quizBest: 1, checklist: t(["c-pipeline", "c-ratelimit", "c-sqlite", "c-refresh", "c-rupiah", "c-lumpsum"]), exercises: t(["e-jejak", "e-ttl", "e-sqlite", "e-kurs", "e-banding", "e-rupiah"]) } };
const init = (progress) => {
  localStorage.setItem("bitcoin-academy:progress:v1", JSON.stringify(progress));
  localStorage.setItem("bitcoin-academy:visual:v1", JSON.stringify({ quality: "low", motion: "reduced", bloom: false, grain: false, parallax: false }));
};
const axe = async (page) => { await page.evaluate(axeSrc); return page.evaluate(async () => (await window.axe.run(document, { resultTypes: ["violations"] })).violations.map((v) => `${v.id}(${v.impact})×${v.nodes.length}`)); };
const text = async (page, sel) => (await page.locator(sel).first().textContent()) ?? "";
const nf = (v, d) => new Intl.NumberFormat("id-ID", { minimumFractionDigits: d, maximumFractionDigits: d }).format(Math.abs(v));
const iso = (x) => new Date(x * 1000).toISOString().slice(0, 10);

// ---------- Data SINTETIS ----------
// BTC: mingguan (Senin) 2013–21 Feb 2022 dengan pola 100/150/75/100, lalu harian: pola mingguan 100/120/90/100 sampai D1,
// 50 sampai D2, 80 sampai TEND. Emas = 10·√BTC dan kurs = 15.000·(BTC/100)^−0,25 pada hari kerja, sehingga log return
// mingguan keduanya tepat sebanding dengan BTC (korelasi +1 dan −1).
const DAY = 86400, W0 = Date.UTC(2013, 0, 7) / 1000, DAILY0 = Date.UTC(2022, 1, 21) / 1000, TEND = Date.UTC(2026, 11, 2) / 1000;
const D1 = TEND - 200 * DAY, D2 = TEND - 100 * DAY;
const PAT = [100, 150, 75, 100], PATD = [100, 120, 90, 100];
const btcAt = (x) => (x < DAILY0 ? PAT[Math.floor((x - W0) / (7 * DAY)) % 4] : x < D1 ? PATD[Math.floor((x - DAILY0) / (7 * DAY)) % 4] : x < D2 ? 50 : 80);
const btc = [];
for (let x = W0; x <= TEND; x += x < DAILY0 ? 7 * DAY : DAY) btc.push([x, btcAt(x)]);
const lastBtc = (x) => { let p = null; for (const [tt, v] of btc) { if (tt > x) break; p = v; } return p; };
const gold = [], fx = [];
for (let x = W0; x <= TEND; x += DAY) {
  const wd = new Date(x * 1000).getUTCDay();
  if (wd === 0 || wd === 6) continue;
  const b = lastBtc(x);
  gold.push([x, 10 * Math.sqrt(b)]);
  fx.push([x, 15000 * (b / 100) ** -0.25]);
}
const env = (extra) => ({ source: "mempool", source_label: "mempool.space", source_web: "https://mempool.space/", fallback_used: false, truncated: false, stale: false,
  fetched_at: "2026-12-02T12:00:00Z", attempts: [], resolution_note: "DATA UJI SINTETIS.", cached: false, age_s: 0, ttl_s: 3600, ...extra });
const PRICE = env({ range: "max", currency: "USD", points: btc });
const GOLD = env({ range: "max", pair: "XAU/USD", unit: "USD per troy ounce", source: "nbp", source_label: "Harga emas NBP (lewat Frankfurter)", source_web: "https://api.nbp.pl/en.html", points: gold });
const FX = env({ range: "max", pair: "USD/IDR", source: "ecb", source_label: "Kurs referensi ECB (lewat Frankfurter)", source_web: "https://frankfurter.dev/", points: fx });

const mock = async (page, opts = {}) => {
  await page.route("**/api/**", (route) => {
    const u = new URL(route.request().url());
    const json = (body, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    if (u.pathname === "/api/price/history") return opts.priceDown ? json({ detail: "Semua sumber harga gagal (uji)." }, 502) : json(PRICE);
    if (u.pathname === "/api/market/gold") return opts.goldDown ? json({ detail: "Semua sumber harga emas gagal (uji)." }, 502) : json(GOLD);
    if (u.pathname === "/api/fx/history") return json(FX);
    return json({ detail: "tidak dikenal" }, 404);
  });
};
const setVal = async (page, sel, v) => { await page.locator(sel).fill(String(v)); };

{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.addInitScript(init, PEMULA);
  await page.goto(BASE + "#/modul/m4/mahir");
  await page.waitForTimeout(1200);
  ok("Tanpa M4 Menengah selesai, level Mahir terkunci", (await page.getByRole("heading", { name: "Level terkunci" }).count()) === 1);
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
  await page.goto(BASE + "#/modul/m4/mahir");
  await page.waitForSelector("#log-return", { timeout: 20000 });
  const ids = ["log-return", "volatilitas-drawdown", "sharpe", "rata-rata-biaya", "korelasi", "backtest-lookahead", "fee-slippage", "batasan"];
  const secs = await page.locator(ids.map((i) => `section#${i}`).join(", ")).count();
  ok("Level Mahir terbuka setelah Menengah selesai: 8 bagian + banner", secs === 8 && /Simulasi edukatif/.test(await text(page, "#m4-edu")), `${secs} bagian`);
  await page.waitForSelector("#ret-result", { timeout: 10000 });
  await page.waitForSelector("#bt-result", { timeout: 10000 });
  // Widget dibangun bertahap setelah frame pertama (bagian 15); tunggu sebelum menghitung (lihat check-m4m).
  await page.waitForFunction((k) => document.querySelectorAll(".widget .edu-note").length >= k, 5, { timeout: 15000 }).catch(() => {});
  ok("Setiap widget (5) memuat catatan SIMULASI EDUKATIF", (await page.locator(".widget .edu-note").count()) === 5);
  ok("Sumbu dan satuan dijelaskan untuk setiap grafik (5 catatan sumbu)", (await page.locator(".axis-note").count()) === 5);

  // 1. Log return, 1 tahun harian: Σ log = ln(80 / harga awal)
  const p0 = btcAt(TEND - 365 * DAY), tot = Math.log(80 / p0);
  const ret = await text(page, "#ret-out");
  const want = `${tot < 0 ? "−" : "+"}${nf(tot, 4)}`, wantPct = `${80 / p0 - 1 >= 0 ? "+" : "−"}${nf((80 / p0 - 1) * 100, 2)}%`;
  ok("Log return: Σ log return = ln(akhir/awal), e^Σ − 1 = perubahan harga sebenarnya", ret.includes(`Jumlah log return${want} → e^(jumlah) − 1 = ${wantPct}`) && ret.includes(`= ${wantPct}Jumlah return SEDERHANA`), `${want} ${wantPct}`);
  ok("Histogram tergambar dengan kurva normal", (await page.locator("#log-return rect.hist-bar").count()) > 3 && (await page.locator("#log-return path.hist-normal").count()) === 1);
  await page.locator("#ret-p-2014").click();
  await page.waitForTimeout(200);
  ok("Periode sejak 2014 memakai return MINGGUAN", /return per minggu/.test(await text(page, "#ret-result")), (await text(page, "#ret-result")).slice(0, 80));

  // 2. Risiko: max drawdown 1 tahun = 50 / puncak − 1, emas √ dari itu
  await page.waitForFunction(() => /emas/.test(document.querySelector("#risk-result")?.textContent ?? ""), null, { timeout: 10000, polling: 100 });
  let peak = 0;
  for (let x = TEND - 365 * DAY; x < D1; x += DAY) peak = Math.max(peak, btcAt(x));
  const mddB = 50 / peak - 1, mddG = Math.sqrt(50 / peak) - 1;
  const risk = await text(page, "#risk-result");
  ok("Risiko: max drawdown BTC dan emas dihitung tangan", risk.includes(`Max drawdown BTC −${nf(mddB * 100, 1)}%, emas −${nf(mddG * 100, 1)}%`), risk);
  ok("Risiko: belum pulih ditandai", /belum kembali ke puncak/.test(await text(page, "#risk-table")));
  const sh0 = await text(page, "#risk-table tbody tr:last-child td");
  await setVal(page, "#risk-rf", 5);
  await page.waitForTimeout(150);
  const sh5 = await text(page, "#risk-table tbody tr:last-child td");
  const num = (s) => Number(s.replace("−", "-").replace(",", "."));
  ok("Sharpe turun saat suku bunga bebas risiko naik", num(sh5) < num(sh0) && /bebas risiko 5,0%/.test(await text(page, "#risk-table")), `${sh0} → ${sh5}`);
  ok("Grafik drawdown: dua deret dan garis acuan 0", (await page.locator("#volatilitas-drawdown path[data-series]").count()) === 2 && (await page.locator("#volatilitas-drawdown line.pchart-ref").count()) === 1);
  ok("Dua catatan sumber (BTC dan emas NBP) dengan waktu pengambilan", (await page.locator("#volatilitas-drawdown .src-note").count()) === 2 && /Harga emas NBP/.test(await text(page, "#volatilitas-drawdown")));

  // 5. Korelasi
  await page.waitForFunction(() => /r = /.test(document.querySelector("#cor-result")?.textContent ?? ""), null, { timeout: 10000, polling: 100 });
  ok("Korelasi BTC–emas: r = +1,00 (return dibuat sebanding)", /r = \+1,00 \(sangat kuat\)/.test(await text(page, "#cor-result")), (await text(page, "#cor-result")).slice(0, 90));
  const yTicks = await page.locator("#korelasi .pchart:not(:last-of-type) text.pchart-axis").allTextContents();
  ok("Grafik korelasi berskala tetap −1 sampai +1", yTicks.includes("−1,0") || yTicks.includes("-1,0") ? yTicks.includes("1,0") : false, yTicks.slice(0, 8).join(" "));
  ok("Diagram pencar tergambar", (await page.locator("#korelasi circle.sc-dot").count()) > 100);
  await page.locator("#cor-pair").selectOption("fx");
  await page.waitForFunction(() => /USD\/IDR: r = /.test(document.querySelector("#cor-result")?.textContent ?? ""), null, { timeout: 10000, polling: 100 });
  ok("Korelasi BTC–kurs USD/IDR: r = −1,00 dan penjelasan arah kurs", /r = −1,00/.test(await text(page, "#cor-result")) && /Rupiah melemah/.test(await text(page, "#cor-out")));

  // 6. Backtest
  for (const [sel, v] of [["#bt-fee", 0], ["#bt-fixed", 0], ["#bt-slip", 0], ["#bt-start", iso(D1)], ["#bt-end", iso(D1 + 9 * DAY)]]) await setVal(page, sel, v);
  await page.locator("#bt-interval").selectOption("harian");
  await page.waitForTimeout(200);
  let ma = 0;
  for (let i = 1; i <= 200; i++) ma += btcAt(D1 - i * DAY);
  ma /= 200;
  const first = btcAt(D1 - DAY) < ma ? 200 : 50;
  const bt = await text(page, "#bt-result");
  ok("Backtest jujur (dihitung tangan): DCA 10×100 = 1.000, aturan contoh hari 1 lalu 9×200", bt.includes("DCA tetap menyetor US$1.000") && bt.includes(`aturan contoh US$${(first + 1800).toLocaleString("id-ID")}`), bt.slice(0, 120));
  ok("Rata-rata biaya DCA = 50 (semua di harga 50)", /Rata-ratabiayaperBTC\(termasukbiaya\)US\$50,00US\$50,00/.test((await text(page, "#bt-table")).replace(/\s/g, "")));
  await page.locator("#bt-rule").selectOption("ma-bocor");
  await page.waitForSelector("[data-lookahead]", { timeout: 5000 });
  ok("Aturan bocor DIHENTIKAN penjaga dengan tanggal yang tepat", (await text(page, "#bt-result")).includes(`keputusan untuk ${iso(D1)} mencoba membaca harga ${iso(D1)}, padahal saat itu hanya data sampai ${iso(D1 - DAY)}`));
  await page.locator("#bt-guard").uncheck();
  await page.waitForSelector("[data-impossible]", { timeout: 5000 });
  ok("Penjaga mati: hasil berlabel MUSTAHIL + jumlah intipan", /MUSTAHIL: aturan ini membaca \d+ kali data masa depan/.test(await text(page, "#bt-result")) && /MUSTAHIL/.test(await text(page, "#bt-table thead")));
  await page.locator("#bt-rule").selectOption("terendah");
  await setVal(page, "#bt-start", iso(D1 - 3 * DAY));
  await setVal(page, "#bt-end", iso(D1 + 3 * DAY));
  await page.locator("#bt-interval").selectOption("mingguan");
  await page.waitForTimeout(200);
  const tb = (await text(page, "#bt-table")).replace(/\s/g, "");
  ok("“Terendah 7 hari ke depan”: rata-rata biaya palsu 50 vs DCA harga hari itu, 14 intipan",
    tb.includes(`Rata-ratabiayaperBTC(termasukbiaya)US$${btcAt(D1 - 3 * DAY)}US$50`) && /membaca 14 kali/.test(await text(page, "#bt-result")), tb.slice(0, 200));
  const lbl = (await page.locator("#backtest-lookahead svg.pchart-svg").getAttribute("aria-label")) ?? "";
  ok("Grafik backtest: deskripsi menyebut MUSTAHIL", /MUSTAHIL/.test(lbl), lbl.slice(0, 120));
  await page.locator("#bt-guard").check();

  // 7. Fee dan slippage: anggaran 300/bulan, fee tetap 1 → hilang 1 / ukuran order
  for (const [sel, v] of [["#cost-fee", 0], ["#cost-fixed", 1], ["#cost-slip", 0], ["#cost-start", iso(TEND - 364 * DAY)], ["#cost-end", iso(TEND)]]) await setVal(page, sel, v);
  await page.waitForTimeout(200);
  const cr = await text(page, "#cost-result");
  ok("Skenario fee (dihitung tangan): harian 10,14%, mingguan 1,45%, bulanan 0,33%", cr.includes(`harian ${nf(365 / 3600 * 100, 2)}%, mingguan ${nf(365 / (3600 * 7) * 100, 2)}%, bulanan ${nf(100 / 300, 2)}%`), cr);
  ok("Jumlah order harian 365", (await text(page, "#cost-table tbody tr:first-child")).includes("365"));

  // Aturan keras: tanpa bahasa sinyal
  const body = await page.locator("main").innerText();
  ok("Tanpa bahasa sinyal/rekomendasi", !/(beli|jual) sekarang|sinyal beli:|sinyal jual:|rekomendasi:|saatnya (beli|jual)/i.test(body));
  const v = await axe(page);
  ok("Desktop: axe tanpa pelanggaran", v.length === 0, v.join(", "));
  if (shots) await page.screenshot({ path: `${shots}/1440-m4ma.jpg`, type: "jpeg", quality: 70, fullPage: false });
  ok("Tanpa galat konsol/CSP", errors.length === 0, errors.join(" | ").slice(0, 200));
  ok("Tanpa permintaan ke luar origin", foreign.length === 0, foreign.slice(0, 3).join(" | "));
  await ctx.close();
}

{
  // Backend harga mati: ILUSTRASI untuk metrik BTC; korelasi tidak punya versi ilustrasi.
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.addInitScript(init, DONE);
  await mock(page, { priceDown: true });
  await page.goto(BASE + "#/modul/m4/mahir");
  await page.waitForSelector("#ret-illus", { state: "visible", timeout: 20000 });
  await page.locator("#ret-illus").click();
  await page.waitForTimeout(300);
  const lbl = (await page.locator("#log-return svg.pchart-svg").getAttribute("aria-label")) ?? "";
  ok("Backend mati: log return dengan data ILUSTRASI berlabel", /^ILUSTRASI/.test(lbl) && (await page.locator("#log-return [data-illustration]").count()) === 1);
  await page.waitForFunction(() => /tidak ada versi ilustrasi/.test(document.querySelector("#cor-status")?.textContent ?? ""), null, { timeout: 10000, polling: 100 });
  ok("Backend mati: korelasi menampilkan galat, tanpa data karangan", (await page.locator("#cor-retry").isVisible()) && (await page.locator("#korelasi circle.sc-dot").count()) === 0);
  await ctx.close();
}

{
  // Hanya sumber emas yang gagal
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.addInitScript(init, DONE);
  await mock(page, { goldDown: true });
  await page.goto(BASE + "#/modul/m4/mahir");
  await page.waitForFunction(() => /Data emas tidak tersedia/.test(document.querySelector("#risk-out")?.textContent ?? ""), null, { timeout: 15000, polling: 100 });
  ok("Emas gagal: kolom BTC tetap, galat emas ditampilkan", /Semua sumber harga emas gagal \(uji\)/.test(await text(page, "#risk-out")) && /Volatilitas tahunan BTC/.test(await text(page, "#risk-result")));
  await ctx.close();
}

{
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.addInitScript(init, DONE);
  await mock(page);
  await page.goto(BASE + "#/modul/m4/mahir");
  // Level ini kini ruang level tiga zona: di ponsel tab Visual terbuka lebih dulu, jadi buka tab Materi.
  await page.locator("#lr-tab-materi").click();
  await page.waitForSelector("#bt-table", { timeout: 20000 });
  await page.waitForFunction(() => /r = /.test(document.querySelector("#cor-result")?.textContent ?? ""), null, { timeout: 10000, polling: 100 });
  await page.locator("#backtest-lookahead").scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok("Ponsel 375 px: tanpa luapan horizontal", over === 0, `${over}px`);
  if (shots) await page.screenshot({ path: `${shots}/375-m4ma-backtest.jpg`, type: "jpeg", quality: 75 });
  const v = await axe(page);
  ok("Ponsel: axe tanpa pelanggaran", v.length === 0, v.join(", "));
  await ctx.close();
}
await browser.close();
const fail = results.filter((x) => !x).length;
console.log(`\n${results.length - fail}/${results.length} lulus`);
process.exit(fail ? 1 : 0);
