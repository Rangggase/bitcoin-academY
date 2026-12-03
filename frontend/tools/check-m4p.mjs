// Uji browser Modul 4 Pemula (pengembangan saja): banner simulasi edukatif, grafik harga (rentang, skala log, pembaca,
// atribusi sumber, sumber cadangan, galat + data ILUSTRASI), kalkulator DCA (dihitung tangan, validasi, catatan jarak data),
// axe, ponsel, tanpa permintaan ke luar origin. Backend DI-MOCK lewat page.route dengan data SINTETIS (bukan harga nyata).
// Pakai: `npx.cmd vite preview` lalu `$env:PLAYWRIGHT_BROWSERS_PATH="0"; node tools/check-m4p.mjs [folder]`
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
const init = () => {
  localStorage.setItem("bitcoin-academy:visual:v1", JSON.stringify({ quality: "low", motion: "reduced", bloom: false, grain: false, parallax: false }));
};
const axe = async (page) => { await page.evaluate(axeSrc); return page.evaluate(async () => (await window.axe.run(document, { resultTypes: ["violations"] })).violations.map((v) => `${v.id}(${v.impact})×${v.nodes.length}`)); };
const text = async (page, sel) => (await page.locator(sel).first().textContent()) ?? "";

// Data SINTETIS: harga per minggu berpola 10.000, 5.000, 20.000, 10.000 USD (berulang). 2024 hanya mingguan
// (meniru data lama mempool.space), sesudahnya harian sampai 2 Des 2026.
const DAY = 86400, T0 = Date.UTC(2024, 0, 1) / 1000, TEND = Date.UTC(2026, 11, 2) / 1000, T2025 = Date.UTC(2025, 0, 1) / 1000;
const PAT = [10000, 5000, 20000, 10000];
const priceOf = (t) => PAT[Math.floor((t - T0) / (7 * DAY)) % 4];
const synth = (from) => {
  const out = [];
  for (let t = from; t <= TEND; t += t < T2025 ? 7 * DAY : DAY) out.push([t, priceOf(t)]);
  return out;
};
const meta = (range, extra) => ({
  range, currency: "USD", source: "mempool", source_label: "mempool.space", source_web: "https://mempool.space/",
  fallback_used: false, truncated: false, stale: false, fetched_at: "2026-12-02T12:00:00Z",
  attempts: [{ source: "mempool", ok: true, error: null }], resolution_note: "DATA UJI SINTETIS.", ...extra,
});
const RESP = {
  "1y": meta("1y", { source: "coingecko", source_label: "CoinGecko", source_web: "https://www.coingecko.com/", attempts: [{ source: "coingecko", ok: true, error: null }], points: synth(TEND - 364 * DAY) }),
  "3y": meta("3y", { fallback_used: true, attempts: [{ source: "mempool", ok: false, error: "HTTP 503" }, { source: "coingecko", ok: true, error: null }], source: "coingecko", source_label: "CoinGecko", source_web: "https://www.coingecko.com/", truncated: true, points: synth(TEND - 364 * DAY) }),
  max: meta("max", { points: synth(T0) }),
};
const mock = async (page) => {
  const seen = [];
  await page.route("**/api/price/history**", (route) => {
    const r = new URL(route.request().url()).searchParams.get("range");
    seen.push(r);
    if (r === "5y") return route.fulfill({ status: 502, contentType: "application/json", body: JSON.stringify({ detail: "Semua sumber harga gagal (uji)." }) });
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(RESP[r]) });
  });
  return seen;
};
const setDca = async (page, { amount, interval, start, end }) => {
  if (amount !== undefined) await page.locator("#dca-amount").fill(String(amount));
  if (interval) await page.locator("#dca-interval").selectOption(interval);
  if (start) await page.locator("#dca-start").fill(start);
  if (end) await page.locator("#dca-end").fill(end);
  await page.waitForTimeout(150);
};

{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [], foreign = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("request", (r) => { if (!r.url().startsWith(ORIGIN) && !r.url().startsWith("data:")) foreign.push(r.url()); });
  await page.addInitScript(init);
  const seen = await mock(page);

  await page.goto(BASE + "#/modul/m4");
  await page.waitForTimeout(1200);
  ok("Halaman Modul 4 memuat catatan simulasi edukatif", /Simulasi edukatif/.test(await text(page, "#m4-edu")) && /bukan saran investasi/i.test(await text(page, "#m4-edu")));

  await page.goto(BASE + "#/modul/m4/pemula");
  await page.waitForSelector("#harga-pasar", { timeout: 20000 });
  const secs = await page.locator("section#harga-pasar, section#pipeline, section#fluktuasi, section#dca, section#batasan").count();
  ok("Level Pemula terbuka tanpa prasyarat: 5 bagian + banner", secs === 5 && (await page.locator("#m4-edu").count()) === 1, `${secs} bagian`);

  // Grafik harga
  await page.waitForFunction(() => /titik harga/.test(document.querySelector("#pc-status")?.textContent ?? ""), null, { timeout: 10000 });
  const d1 = (await page.locator("#harga-pasar path[data-series='harga']").getAttribute("d")) ?? "";
  ok("Grafik 1 tahun tergambar (365 titik)", d1.length > 200 && /365 titik/.test(await text(page, "#pc-status")), await text(page, "#pc-status"));
  const src1 = await text(page, "#pc-src");
  const link = await page.locator("#pc-src a").getAttribute("href");
  ok("Atribusi sumber: CoinGecko dengan tautan", /CoinGecko/.test(src1) && link === "https://www.coingecko.com/", link ?? "");
  const lbl = (await page.locator("#harga-pasar svg.pchart-svg").getAttribute("aria-label")) ?? "";
  ok("Teks alternatif grafik merangkum rentang, terendah, tertinggi", /terendah US\$\s?5\.000/.test(lbl) && /tertinggi US\$\s?20\.000/.test(lbl), lbl.slice(0, 140));
  await page.locator("#pc-reader").evaluate((el) => { el.value = "0"; el.dispatchEvent(new Event("input", { bubbles: true })); });
  const rd = await text(page, "#pc-read");
  ok("Pembaca harga: titik pertama 3 Des 2025", /3 Des 2025/.test(rd) && (await page.locator("#harga-pasar line.pchart-cursor").count()) === 1, rd);
  await page.locator("#pc-log").check();
  await page.waitForTimeout(150);
  const d2 = (await page.locator("#harga-pasar path[data-series='harga']").getAttribute("d")) ?? "";
  ok("Skala logaritmik mengubah gambar", d2 !== d1 && d2.length > 200);
  if (shots) { await page.locator("#harga-pasar").scrollIntoViewIfNeeded(); await page.screenshot({ path: `${shots}/1440-m4p-grafik.jpg`, type: "jpeg", quality: 75 }); }

  await page.locator("#pc-r-3y").click();
  await page.waitForTimeout(300);
  ok("Rentang 3 tahun: sumber cadangan + data dipotong diumumkan", /sumber cadangan/.test(await text(page, "#pc-src")) && /dipotong/.test(await text(page, "#pc-src")) && (await page.locator("#pc-r-3y").getAttribute("aria-pressed")) === "true");
  await page.locator("#pc-r-5y").click();
  await page.waitForSelector("#pc-error:not([hidden])", { timeout: 5000 });
  ok("Rentang 5 tahun gagal (502): pesan galat + tombol coba lagi", /Semua sumber harga gagal \(uji\)/.test(await text(page, "#pc-status")));
  await page.locator("#pc-illus").click();
  await page.waitForTimeout(200);
  const lbl2 = (await page.locator("#harga-pasar svg.pchart-svg").getAttribute("aria-label")) ?? "";
  ok("Data ILUSTRASI diberi label jelas (bukan harga nyata)", (await page.locator("#pc-src [data-illustration]").count()) === 1 && /^ILUSTRASI/.test(lbl2));

  // Kalkulator DCA
  await page.waitForFunction(() => /Data harga tersedia/.test(document.querySelector("#dca-status")?.textContent ?? ""), null, { timeout: 10000 });
  ok("DCA: nilai awal terisi (100 USD mingguan, rentang sesuai data)", (await page.locator("#dca-amount").inputValue()) === "100" && (await page.locator("#dca-start").inputValue()) === "2024-01-01" && (await page.locator("#dca-end").inputValue()) === "2026-12-02");
  await setDca(page, { amount: 100, interval: "mingguan", start: "2024-01-01", end: "2024-01-22" });
  const res = await text(page, "#dca-result");
  const kvt = await text(page, "#dca-out table.kv");
  ok("DCA dihitung tangan: 4 × 100 = 400 USD, 0,045 BTC, nilai 450 USD, +12,50%",
    /^4 pembelian/.test(res) && /US\$\s?400,00/.test(kvt) && /0,04500000 BTC/.test(kvt) && /US\$\s?450,00/.test(kvt) && /\+12,50%/.test(kvt), res);
  const rows = await page.locator("#dca-table tbody tr").count();
  ok("DCA: tabel pembelian berisi 4 baris", rows === 4, `${rows}`);
  ok("DCA: data mingguan tidak memunculkan catatan jarak untuk pembelian mingguan", (await page.locator("#dca-gap").count()) === 0);
  await setDca(page, { interval: "harian", start: "2024-01-01", end: "2024-01-10" });
  ok("DCA harian di atas data mingguan: catatan jarak 6 hari", /jarak terjauh 6 hari/.test(await text(page, "#dca-gap")));
  await setDca(page, { interval: "bulanan", start: "2025-01-31", end: "2025-04-30" });
  const t3 = await page.locator("#dca-table tbody td:first-child").allTextContents();
  ok("DCA bulanan: tanggal 31 dipotong ke akhir bulan", t3.join("|") === "31 Jan 2025|28 Feb 2025|31 Mar 2025|30 Apr 2025", t3.join("|"));
  await setDca(page, { start: "2025-03-01", end: "2025-02-01" });
  ok("Validasi: tanggal akhir sebelum mulai", /Tanggal akhir harus setelah/.test(await text(page, "#dca-result")) && (await page.locator("#dca-result.bad").count()) === 1);
  await setDca(page, { amount: 0, start: "2025-01-01", end: "2025-02-01" });
  ok("Validasi: nominal 0 ditolak", /Nominal per pembelian/.test(await text(page, "#dca-result")));
  await setDca(page, { amount: 100, interval: "mingguan", start: "2024-01-01", end: "2026-12-02" });
  const dv = (await page.locator("#dca path[data-series='nilai']").getAttribute("d")) ?? "";
  const ds = (await page.locator("#dca path[data-series='setor']").getAttribute("d")) ?? "";
  ok("DCA: grafik nilai dan total disetor tergambar", dv.length > 200 && ds.length > 200);
  ok("DCA: catatan simulasi edukatif di widget", /SIMULASI EDUKATIF/.test(await text(page, "#dca .edu-note")));
  if (shots) { await page.locator("#dca").scrollIntoViewIfNeeded(); await page.screenshot({ path: `${shots}/1440-m4p-dca.jpg`, type: "jpeg", quality: 75 }); }

  ok("Harga \"max\" diambil sekali untuk DCA (cache klien)", seen.filter((r) => r === "max").length === 1, seen.join(","));
  const v = await axe(page);
  ok("axe tanpa pelanggaran", v.length === 0, v.join(", "));
  await page.goto(BASE + "#/glosarium");
  await page.waitForTimeout(800);
  ok("Glosarium memuat istilah baru (DCA, Rate limit)", (await page.locator("dt", { hasText: "DCA (dollar-cost averaging)" }).count()) === 1 && (await page.locator("dt", { hasText: "Rate limit (HTTP 429)" }).count()) === 1);
  ok("Tanpa galat konsol/CSP selain 502 yang disengaja", errors.filter((e) => !/502/.test(e)).length === 0, errors.join(" | ").slice(0, 200));
  ok("Tanpa permintaan ke luar origin (browser tidak memanggil API pihak ketiga)", foreign.length === 0, foreign.slice(0, 3).join(" | "));
  await ctx.close();
}

{
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.addInitScript(init);
  await mock(page);
  await page.goto(BASE + "#/modul/m4/pemula");
  // Level ini memakai ruang level tiga zona; di layar sempit tab Visual terbuka lebih dulu.
  await page.locator("#lr-tab-materi").click();
  await page.waitForSelector("#dca", { timeout: 20000 });
  await page.waitForFunction(() => /Data harga tersedia/.test(document.querySelector("#dca-status")?.textContent ?? ""), null, { timeout: 10000 });
  await page.locator("#dca").scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok("Ponsel 375 px: tanpa luapan horizontal", over === 0, `${over}px`);
  const w = await page.locator("#dca svg.pchart-svg").evaluate((el) => el.getBoundingClientRect().width);
  ok("Ponsel: grafik DCA menyesuaikan lebar layar", w > 200 && w <= 375, `${Math.round(w)}px`);
  if (shots) await page.screenshot({ path: `${shots}/375-m4p-dca.jpg`, type: "jpeg", quality: 75 });
  const v = await axe(page);
  ok("Ponsel: axe tanpa pelanggaran", v.length === 0, v.join(", "));
  await ctx.close();
}
await browser.close();
const fail = results.filter((x) => !x).length;
console.log(`\n${results.length - fail}/${results.length} lulus`);
process.exit(fail ? 1 : 0);
