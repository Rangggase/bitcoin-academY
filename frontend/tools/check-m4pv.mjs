// Uji visual Modul 4 Pemula (pengembangan saja): grafik harga 2D utama (gradasi cyan, sumbu, satuan, sumber, waktu
// pembaruan), hasil DCA sebagai kartu angka (sama dengan kalkulator Materi dan hitungan ulang di sini), lapisan 3D koin
// per periode (kolom kalender, pemutaran, satu kolom, ke akhir), data ILUSTRASI/BASI berlabel, gerakan dikurangi,
// mode 2D, ponsel, axe, tanpa permintaan ke luar origin. Backend DI-MOCK dengan data SINTETIS (bukan harga nyata).
// Pakai: `npx.cmd vite preview` lalu `$env:PLAYWRIGHT_BROWSERS_PATH="0"; node tools/check-m4pv.mjs [folder]`
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";

const BASE = process.env.ACADEMY_URL ?? "http://127.0.0.1:4173/";
const ORIGIN = new URL(BASE).origin;
const HASH = "#/modul/m4/pemula";
const shots = process.argv[2];
if (shots) mkdirSync(shots, { recursive: true });
const axeSrc = readFileSync(new URL("../node_modules/axe-core/axe.min.js", import.meta.url), "utf8");
const results = [];
const ok = (name, pass, detail = "") => { results.push(pass); console.log(`${pass ? "✔" : "✘"} ${name}${detail ? ` — ${detail}` : ""}`); };
const browser = await chromium.launch({ args: ["--enable-gpu", "--use-angle=d3d11", "--ignore-gpu-blocklist"] });
const axe = async (page) => { await page.evaluate(axeSrc); return page.evaluate(async () => (await window.axe.run(document, { resultTypes: ["violations"] })).violations.map((v) => `${v.id}(${v.impact})×${v.nodes.length}`)); };
const init = (quality = "medium", motion = "normal") => `localStorage.setItem("bitcoin-academy:visual:v1", JSON.stringify({ quality: "${quality}", motion: "${motion}", bloom: true, grain: false, parallax: false }));`;

// Data SINTETIS harian 1 Jan 2022 – 3 Des 2026 (gelombang + tren, selalu positif). BUKAN harga Bitcoin.
const DAY = 86400, T0 = Date.UTC(2022, 0, 1) / 1000, TEND = Date.UTC(2026, 11, 3) / 1000;
const POINTS = [];
for (let t = T0, i = 0; t <= TEND; t += DAY, i++) POINTS.push([t, Math.round((30000 + 15000 * Math.sin(i / 90) + 25 * i) * 100) / 100]);
const meta = (extra = {}) => ({
  range: "max", currency: "USD", source: "mempool", source_label: "mempool.space", source_web: "https://mempool.space/",
  fallback_used: false, truncated: false, stale: false, fetched_at: "2026-12-03T08:00:00Z",
  attempts: [{ source: "mempool", ok: true, error: null }], resolution_note: "DATA UJI SINTETIS.", points: POINTS, ...extra,
});
const mock = (page, mode = "ok") => page.route("**/api/**", (r) => {
  const u = r.request().url();
  if (u.includes("/api/price/history")) {
    if (mode === "fail") return r.fulfill({ status: 502, contentType: "application/json", body: JSON.stringify({ detail: "Semua sumber harga gagal (uji)." }) });
    return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(mode === "stale" ? meta({ stale: true, stale_reason: "uji", stored_at: "2026-12-01T00:00:00Z" }) : meta()) });
  }
  return r.fulfill({ status: 404, body: "{}" });
});
const ready = (page) => page.waitForFunction(() => document.querySelector("canvas.scene:not([hidden])")?.dataset.room === "lv-m4-pemula", null, { timeout: 30000 });
const tags = (page) => page.locator(".lr-tag:not([hidden])").allTextContents();
const num = (s) => Number(s.replace(/[^\d,−-]/g, "").replace(/\./g, "").replace(",", ".").replace("−", "-"));
const btcNum = (s) => Number(s.replace(/\./g, "").replace(",", ".").replace(/[^\d.]/g, ""));

// Hitung ulang DCA mingguan 100 USD, 3 tahun terakhir (start = akhir − 3×365 hari), harga harian persis.
const expect3y = (() => {
  const s = TEND - 3 * 365 * DAY;
  let btc = 0, n = 0;
  const price = new Map(POINTS);
  for (let t = s; t <= TEND; t += 7 * DAY) { btc += 100 / price.get(t); n++; }
  return { btc, n, value: btc * price.get(TEND), invested: 100 * n };
})();

// ---------- Desktop ----------
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [], reqs = [];
  page.on("console", (m) => { if (m.type() === "error" && !/404/.test(m.text())) errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("request", (r) => reqs.push(r.url()));
  await mock(page);
  await page.addInitScript(init());
  await page.goto(BASE + HASH);
  await ready(page);
  await page.waitForTimeout(2000);
  const V = page.locator("#lr-visual"), D = page.locator("#lr-data");
  const head = page.locator("#m4pv-head");
  const card = (id) => page.locator(`#${id}`).innerText();
  const status = () => page.locator("#m4pv-status").innerText();

  const src = await page.locator("#m4pv-src").innerText();
  ok("Grafik 2D utama: garis + area bergradasi cyan, sumbu Y dalam USD", (await head.locator("path.pchart-area").count()) === 1 && (await head.locator("linearGradient stop.pg-top").count()) === 1 && (await head.locator("path.ln-price").count()) === 1 && /\$\d/.test(await head.locator(".pchart-axis").first().textContent()));
  ok("Sumber, waktu pembaruan, sumbu, dan satuan tertulis", /Sumber: mempool\.space · diambil 3 Des 2026/.test(src) && /08\.00 UTC/.test(src) && /X: tanggal UTC · Y: USD\/BTC, linear/.test(src), src);
  ok("Catatan 'Simulasi edukatif, bukan saran investasi.' di zona Visual dan label SIMULASI", (await page.locator("#m4pv-edu").innerText()) === "Simulasi edukatif, bukan saran investasi." && /SIMULASI DCA/.test(await head.innerText()));
  const dz = await D.innerText();
  const dBtc = btcNum(/BTC terkumpul\s+([\d.,]+) BTC/.exec(dz)?.[1] ?? "0");
  ok(`DCA 3 tahun mingguan 100 USD: ${expect3y.n} pembelian, BTC cocok dengan hitungan ulang`, Math.abs(dBtc - expect3y.btc) < 1e-8 && (await card("m4pv-invested-s")).startsWith(`${expect3y.n}/${expect3y.n}`), `${dBtc} vs ${expect3y.btc.toFixed(8)}`);
  ok("Kartu angka = zona Data (disetor, nilai, perubahan)", num(await card("m4pv-invested")) === expect3y.invested && Math.abs(num(await card("m4pv-value")) - Math.round(expect3y.value)) <= 1 && /^[+−]\d+,\d\d%$/.test(await card("m4pv-change")), `${await card("m4pv-invested")} · ${await card("m4pv-value")} · ${await card("m4pv-change")}`);
  // Sama dengan kalkulator DCA di Materi (fungsi yang sama, masukan bawaan yang sama).
  // Bagian Materi di luar layar memakai content-visibility: auto (bagian 16): innerText kosong sampai bagian itu tampil.
  await page.locator("#dca-out").scrollIntoViewIfNeeded();
  await page.waitForFunction((s) => document.querySelector(s)?.innerText.trim() !== "", "#dca-out");
  const mat = await page.locator("#dca-out").innerText();
  const mBtc = btcNum(/Jumlah BTC terkumpul\s+([\d.,]+) BTC/.exec(mat)?.[1] ?? "0");
  ok("Sama dengan kalkulator DCA Materi", Math.abs(mBtc - dBtc) < 1e-9, `${mBtc} vs ${dBtc}`);

  const rows = await D.locator("#m4pv-cols tbody tr").allInnerTexts();
  const sumBtc = rows.reduce((a, r) => a + btcNum(r.split("\t")[3]), 0);
  const sumBuy = rows.reduce((a, r) => a + Number(r.split("\t")[1]), 0);
  ok("Kolom kuartal kalender: Kuartal 4 2023 … Kuartal 4 2026, jumlah beli dan BTC = total", /^Kuartal 4 2023/.test(rows[0]) && /^Kuartal 4 2026/.test(rows.at(-1)) && rows.length === 13 && sumBuy === expect3y.n && Math.abs(sumBtc - expect3y.btc) / expect3y.btc < 0.002, `${rows.length} kolom, ${sumBuy} beli`);
  const maxRow = Math.max(...rows.map((r) => btcNum(r.split("\t")[3])));
  const t0 = await tags(page);
  const maxTag = t0.find((x) => /BTC per kuartal \(kolom terbesar\)/.test(x)) ?? "";
  ok("Label 3D: skala sumbu = kolom terbesar (BTC per kuartal) + label kolom", Math.abs(btcNum(maxTag) - maxRow) / maxRow < 0.01 && t0.includes("K4 23") && t0.includes("K4 26"), t0.join(" | "));
  ok("Mingguan 3 tahun (157 beli): tanpa titik tanggal beli agar garis harga tetap bersih", (await head.locator("circle.pchart-marker").count()) === 0 && !/titik = tanggal beli/.test(src));
  if (shots) await page.screenshot({ path: `${shots}/m4pv-desktop.png` });

  // Pemutaran
  await page.locator("#m4pv-play").click();
  await page.waitForTimeout(900);
  const sMid = await status();
  const kMid = Number((await card("m4pv-invested-s")).split("/")[0]);
  const tMid = await tags(page);
  ok("Putar: koin jatuh satu per satu, kartu dan status sementara, penanda di grafik", kMid > 0 && kMid < expect3y.n && /^Pembelian ke-\d+ \(/.test(sMid) && tMid.some((x) => /^Beli ke-\d+: \+[\d,]+ BTC @ \$/.test(x)) && (await head.locator("line.pchart-cursor").count()) === 1 && (await page.locator("#m4pv-play").innerText()) === "Jeda", `${kMid} · ${sMid}`);
  if (shots) await page.screenshot({ path: `${shots}/m4pv-play.png` });
  await page.locator("#m4pv-play").click();
  const kP = Number((await card("m4pv-invested-s")).split("/")[0]);
  await page.waitForTimeout(400);
  ok("Jeda menahan pemutaran", Number((await card("m4pv-invested-s")).split("/")[0]) === kP && (await page.locator("#m4pv-play").innerText()) === "Lanjutkan");
  await page.locator("#m4pv-end").click();
  ok("Ke akhir: kartu kembali ke hasil akhir, status Selesai", (await card("m4pv-invested-s")).startsWith(`${expect3y.n}/`) && /^Selesai:/.test(await status()) && (await head.locator("line.pchart-cursor").count()) === 0);
  await page.locator("#m4pv-col").click();
  ok("Satu kolom (dari akhir): hanya kolom pertama terisi", (await card("m4pv-invested-s")).startsWith(`${rows[0].split("\t")[1]}/`), await card("m4pv-invested-s"));
  await page.locator("#m4pv-col").click();
  ok("Satu kolom lagi: dua kolom pertama", (await card("m4pv-invested-s")).startsWith(`${Number(rows[0].split("\t")[1]) + Number(rows[1].split("\t")[1])}/`));
  // Klik kolom 3D → status kolom
  await page.locator("#m4pv-end").click();

  // Interval dan rentang
  await V.locator("#m4pv-interval").selectOption("bulanan");
  await page.waitForTimeout(200);
  ok("Bulanan: 36 pembelian (tanggal 4 tiap bulan, Des 2023 … Nov 2026), titik grafik ikut", (await card("m4pv-invested-s")).startsWith("36/36") && (await head.locator("circle.pchart-marker").count()) === 36, await card("m4pv-invested-s"));
  await V.locator("#m4pv-interval").selectOption("harian");
  await page.waitForTimeout(200);
  ok("Harian: 1.096 pembelian; titik grafik tidak digambar (terlalu banyak)", (await card("m4pv-invested-s")).startsWith("1.096/1.096") && (await head.locator("circle.pchart-marker").count()) === 0 && !/titik = tanggal beli/.test(await page.locator("#m4pv-src").innerText()), await card("m4pv-invested-s"));
  await V.locator("#m4pv-interval").selectOption("mingguan");
  await V.locator("#m4pv-span").selectOption("1y");
  await page.waitForTimeout(200);
  const r1 = await D.locator("#m4pv-cols tbody tr").allInnerTexts();
  ok("1 tahun: kolom bulanan (Des 2025 … Des 2026)", /^Des 2025/.test(r1[0]) && /^Des 2026/.test(r1.at(-1)) && r1.length === 13, `${r1.length}`);
  await V.locator("#m4pv-span").selectOption("max");
  await page.waitForTimeout(200);
  const rm = await D.locator("#m4pv-cols tbody tr").allInnerTexts();
  ok("Semua data (sintetis sejak 2022, 5 tahun): kolom semester S1 2022 … S2 2026", /^Semester 1 2022/.test(rm[0]) && /^Semester 2 2026/.test(rm.at(-1)) && rm.length === 10, `${rm.length}: ${rm[0]?.split("	")[0]}`);
  await page.locator("#m4pv-log").check();
  await page.waitForTimeout(150);
  ok("Skala log tertulis di catatan sumbu", /Y: USD\/BTC, log/.test(await page.locator("#m4pv-src").innerText()));
  await page.locator("#m4pv-log").uncheck();
  await V.locator("#m4pv-amount").fill("0");
  await page.waitForTimeout(150);
  ok("Nominal 0 ditolak, kartu kosong", /Nominal per pembelian harus lebih dari 0/.test(await status()) && (await card("m4pv-invested")) === "–" && (await page.locator("#m4pv-play").isDisabled()));
  await V.locator("#m4pv-amount").fill("100");
  await V.locator("#m4pv-span").selectOption("3y");
  await page.waitForTimeout(200);

  // Keyboard
  await page.locator("#m4pv-end").focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Shift+Tab");
  const focused = await page.evaluate(() => document.activeElement?.id);
  await page.keyboard.press("Enter");
  await page.waitForTimeout(300);
  ok("Keyboard: tombol Putar bisa difokus dan ditekan", focused === "m4pv-play" && (await page.locator("#m4pv-play").innerText()) === "Jeda", focused);
  await page.locator("#m4pv-end").click();

  const ax = await axe(page);
  ok("axe desktop tanpa pelanggaran", ax.length === 0, ax.join(", "));
  ok("Tidak ada permintaan ke luar origin", reqs.every((u) => u.startsWith(ORIGIN) || u.startsWith("data:") || u.startsWith("blob:")), reqs.filter((u) => !u.startsWith(ORIGIN)).slice(0, 3).join(", "));
  ok("Tanpa galat konsol", errors.length === 0, errors.slice(0, 3).join(" | "));
  await ctx.close();
}

// ---------- Backend gagal → ILUSTRASI; data BASI ----------
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await mock(page, "fail");
  await page.addInitScript(init());
  await page.goto(BASE + HASH);
  await ready(page);
  await page.waitForTimeout(1200);
  ok("Backend gagal: pesan galat dan tombol Coba lagi / ILUSTRASI", /Semua sumber harga gagal/.test(await page.locator("#m4pv-status").innerText()) && await page.locator("#m4pv-illus").isVisible());
  await page.locator("#m4pv-illus").click();
  await page.waitForTimeout(300);
  ok("Data ILUSTRASI berlabel di grafik, lencana, dan zona Data", /DATA ILUSTRASI: deret acak buatan, BUKAN harga Bitcoin/.test(await page.locator("#m4pv-src").innerText()) && /ILUSTRASI/.test(await page.locator(".lr-head-badge").innerText()) && /data ILUSTRASI/.test(await page.locator("#lr-data").innerText()) && /^ILUSTRASI/.test(await page.locator("#m4pv-head svg.pchart-svg").getAttribute("aria-label")));
  await ctx.close();
}
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await mock(page, "stale");
  await page.addInitScript(init());
  await page.goto(BASE + HASH);
  await ready(page);
  await page.waitForTimeout(1000);
  ok("Data basi ditandai DATA BASI (tidak disajikan sebagai baru)", /DATA BASI \(tersimpan 1 Des 2026/.test(await page.locator("#m4pv-src").innerText()));
  await ctx.close();
}

// ---------- Gerakan dikurangi; mode 2D ----------
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  await mock(page);
  await page.addInitScript(init("medium", "reduced"));
  await page.goto(BASE + HASH);
  await ready(page);
  await page.waitForTimeout(1200);
  const first = (await page.locator("#m4pv-cols tbody tr").first().innerText()).split("\t")[1];
  await page.locator("#m4pv-play").click();
  await page.waitForTimeout(750);
  const k = (await page.locator("#m4pv-invested-s").innerText()).split("/")[0];
  ok("Gerakan dikurangi: Putar melompat per kolom (tanpa koin jatuh)", k === first, `${k} vs ${first}`);
  await page.locator("#m4pv-end").click();
  await ctx.close();
}
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await mock(page);
  await page.addInitScript(init("off"));
  await page.goto(BASE + HASH);
  await page.waitForTimeout(2500);
  const bars = await page.locator(".lr-fallback svg rect.fb-block").count();
  ok("Mode 2D: ilustrasi kolom BTC + grafik 2D tetap ada", bars === 13 && await page.locator(".lr-fallback svg").isVisible() && (await page.locator("#m4pv-head path.pchart-area").count()) === 1, `${bars}`);
  await ctx.close();
}

// ---------- Ponsel ----------
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await mock(page);
  await page.addInitScript(init("low"));
  await page.goto(BASE + HASH);
  await ready(page);
  await page.waitForTimeout(2000);
  const vis = await page.locator("#lr-tab-visual").getAttribute("aria-selected");
  const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  const head = await page.locator("#m4pv-head").boundingBox();
  const ctl = await page.locator("#lr-visual .lr-controls").boundingBox();
  ok("Ponsel: tab Visual, grafik di atas, ruang scene ≥ 180 px, tanpa luapan", vis === "true" && over <= 0 && ctl.y - (head.y + head.height) >= 180, `celah ${Math.round(ctl.y - head.y - head.height)} px, luapan ${over}`);
  if (shots) await page.screenshot({ path: `${shots}/m4pv-mobile.png` });
  const t = await tags(page);
  ok("Ponsel: label skala dan kolom terlihat", t.some((x) => /kolom terbesar/.test(x)) && t.includes("K4 23"), t.join(" | "));
  const ax = await axe(page);
  ok("axe ponsel tanpa pelanggaran", ax.length === 0, ax.join(", "));
  await ctx.close();
}

await browser.close();
const pass = results.filter(Boolean).length;
console.log(`\ncheck-m4pv: ${pass}/${results.length} lulus`);
process.exit(pass === results.length ? 0 : 1);
