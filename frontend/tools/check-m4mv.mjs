// Uji visual Modul 4 Menengah (pengembangan saja): grafik 2D utama DCA vs lump sum (sumbu, satuan, sumber, waktu
// pembaruan), kartu angka (sama dengan hitungan ulang di sini dan widget Materi), lapisan 3D dua jalur cahaya sejajar
// (skala sama, pemutaran, ke akhir), tabel padanan, data ILUSTRASI/BASI berlabel, gerakan dikurangi, mode 2D, ponsel,
// axe, tanpa permintaan ke luar origin. Backend DI-MOCK dengan data SINTETIS (bukan harga nyata).
// Pakai: `npx.cmd vite preview` lalu `$env:PLAYWRIGHT_BROWSERS_PATH="0"; node tools/check-m4mv.mjs [folder]`
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";

const BASE = process.env.ACADEMY_URL ?? "http://127.0.0.1:4173/";
const ORIGIN = new URL(BASE).origin;
const HASH = "#/modul/m4/menengah";
const shots = process.argv[2];
if (shots) mkdirSync(shots, { recursive: true });
const axeSrc = readFileSync(new URL("../node_modules/axe-core/axe.min.js", import.meta.url), "utf8");
const results = [];
const ok = (name, pass, detail = "") => { results.push(pass); console.log(`${pass ? "✔" : "✘"} ${name}${detail ? ` — ${detail}` : ""}`); };
const browser = await chromium.launch({ args: ["--enable-gpu", "--use-angle=d3d11", "--ignore-gpu-blocklist"] });
const axe = async (page) => { await page.evaluate(axeSrc); return page.evaluate(async () => (await window.axe.run(document, { resultTypes: ["violations"] })).violations.map((v) => `${v.id}(${v.impact})×${v.nodes.length}`)); };
const t = (a) => Object.fromEntries(a.map((x) => [x, true]));
const PEMULA_DONE = { "m4/pemula": { quizBest: 1, checklist: t(["c-sumber", "c-pipeline", "c-persen", "c-dca", "c-batas"]), exercises: t(["e-log", "e-baca", "e-dca", "e-geser", "e-tangan"]) } };
const init = (quality = "medium", motion = "normal") => `localStorage.setItem("bitcoin-academy:visual:v1", JSON.stringify({ quality: "${quality}", motion: "${motion}", bloom: true, grain: false, parallax: false }));
  localStorage.setItem("bitcoin-academy:progress:v1", ${JSON.stringify(JSON.stringify(PEMULA_DONE))});`;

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
const ready = (page) => page.waitForFunction(() => document.querySelector("canvas.scene:not([hidden])")?.dataset.room === "lv-m4-menengah", null, { timeout: 30000 });
const tags = (page) => page.locator(".lr-tag:not([hidden])").allTextContents();
const num = (s) => Number(s.replace(/[^\d,−-]/g, "").replace(/\./g, "").replace(",", ".").replace("−", "-"));

// Hitung ulang: DCA mingguan 100 USD, 3 tahun terakhir; lump sum = total yang sama pada harga pembelian DCA pertama.
const X = (() => {
  const s = TEND - 3 * 365 * DAY;
  const price = new Map(POINTS);
  let btc = 0, n = 0;
  for (let t = s; t <= TEND; t += 7 * DAY) { btc += 100 / price.get(t); n++; }
  const invested = 100 * n, lumpBtc = invested / price.get(s);
  // Porsi titik harian di mana nilai lump sum > nilai DCA (pembelian dihitung pada hari yang sama).
  let inv = 0, coins = 0, ahead = 0, pts = 0, next = s;
  for (let t = s; t <= TEND; t += DAY) {
    while (next <= t && next <= TEND) { coins += 100 / price.get(next); inv += 100; next += 7 * DAY; }
    pts++;
    if (lumpBtc * price.get(t) > coins * price.get(t)) ahead++;
  }
  return { n, invested, dca: btc * price.get(TEND), lump: lumpBtc * price.get(TEND), ahead: ahead / pts };
})();
const pct1 = (f) => `${new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 }).format(f * 100)}%`;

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
  const head = page.locator("#m4mv-head");
  const card = (id) => page.locator(`#${id}`).innerText();
  const status = () => page.locator("#m4mv-status").innerText();

  const src = await page.locator("#m4mv-src").innerText();
  ok("Grafik 2D utama: garis DCA, lump sum, dan setoran (putus-putus); sumbu Y dalam USD", (await head.locator("path.ln-value").count()) === 1 && (await head.locator("path.ln-lump").count()) === 1 && (await head.locator("path.ln-invested").count()) === 1 && /\$\d/.test(await head.locator(".pchart-axis").first().textContent()));
  ok("Sumber, waktu pembaruan, sumbu, dan satuan tertulis", /Sumber: mempool\.space · diambil 3 Des 2026/.test(src) && /08\.00 UTC/.test(src) && /X: tanggal UTC · Y: USD, linear/.test(src), src);
  ok("Catatan 'Simulasi edukatif, bukan saran investasi.' di zona Visual dan label SIMULASI", (await page.locator("#m4mv-edu").innerText()) === "Simulasi edukatif, bukan saran investasi." && /SIMULASI atas harga historis/i.test(await head.innerText()));

  ok(`Kartu: setoran ${X.n} × 100 = hitung ulang`, num(await card("m4mv-inv")) === X.invested, await card("m4mv-inv"));
  ok("Kartu nilai DCA dan lump sum = hitung ulang (±1 USD)", Math.abs(num(await card("m4mv-dca")) - X.dca) <= 1 && Math.abs(num(await card("m4mv-lump")) - X.lump) <= 1, `${await card("m4mv-dca")} vs ${X.dca.toFixed(0)} · ${await card("m4mv-lump")} vs ${X.lump.toFixed(0)}`);
  ok("Kartu selisih = lump − DCA, porsi 'lump sum di depan' = hitung ulang", Math.abs(num(await card("m4mv-diff")) - (X.lump - X.dca)) <= 2 && (await card("m4mv-diff-s")).includes(pct1(X.ahead)), `${await card("m4mv-diff")} · ${await card("m4mv-diff-s")} vs ${pct1(X.ahead)}`);
  // Sama dengan widget perbandingan di Materi (fungsi yang sama, masukan bawaan yang sama: 100 USD mingguan, 3 tahun).
  // Bagian Materi di luar layar memakai content-visibility: auto (bagian 16): innerText kosong sampai bagian itu tampil.
  await page.locator("#cmp-table tbody").scrollIntoViewIfNeeded();
  await page.waitForFunction((s) => document.querySelector(s)?.innerText.trim() !== "", "#cmp-table tbody");
  const mat = (await page.locator("#cmp-table tbody").innerText()).split("\n");
  const vis = (await D.locator("#m4mv-table tbody").innerText()).split("\n");
  ok("Tabel zona Data = widget Materi (cara beli, setoran, BTC, biaya rata-rata, nilai, perubahan, rugi terdalam)", mat.length >= 7 && mat.join("|") === vis.join("|"), `${mat.find((l) => /^Nilai pada/.test(l))} | ${vis.find((l) => /^Nilai pada/.test(l))}`);
  const rows = await D.locator("#m4mv-rows tbody tr").allInnerTexts();
  ok("Tabel padanan dua jalur: 13 titik, dari tanggal beli pertama sampai akhir", rows.length === 13 && /^4 Des 2023/.test(rows[0]) && /^3 Des 2026/.test(rows.at(-1)), `${rows.length}: ${rows[0]?.split("\t")[0]} … ${rows.at(-1)?.split("\t")[0]}`);
  const lastRow = rows.at(-1)?.split("\t") ?? [];
  ok("Baris terakhir tabel = kartu", num(lastRow[2] ?? "") === num(await card("m4mv-dca")) && num(lastRow[3] ?? "") === num(await card("m4mv-lump")));
  const t0 = await tags(page);
  ok("Label 3D: nama lajur, nilai di ujung cahaya, skala sama, tanggal awal/akhir", t0.includes("DCA (dicicil)") && t0.includes("Lump sum (sekaligus)") && t0.includes("4 Des 2023") && t0.includes("3 Des 2026") && t0.filter((x) => / · setor \$/.test(x)).length === 2, t0.join(" | "));
  ok("Catatan skala: tinggi lajur linear, skala sama untuk kedua lajur", /skala sama untuk kedua lajur/.test(await D.innerText()));
  if (shots) await page.screenshot({ path: `${shots}/m4mv-desktop.png` });

  // Pemutaran
  await page.locator("#m4mv-play").click();
  await page.waitForTimeout(2500);
  const sMid = await status();
  const invMid = num(await card("m4mv-inv"));
  const tMid = await tags(page);
  ok("Putar: cahaya merambat, setoran DCA bertambah, kursor di grafik, label skala tampil", invMid > 0 && invMid < X.invested && /^\d+ \w{3} 20\d\d: (lump sum|DCA) di depan US\$/.test(sMid) && (await head.locator("line.pchart-cursor").count()) === 1 && (await page.locator("#m4mv-play").innerText()) === "Jeda" && tMid.some((x) => /^skala sama · penuh = \$/.test(x)), `${invMid} · ${sMid}`);
  if (shots) await page.screenshot({ path: `${shots}/m4mv-play.png` });
  await page.locator("#m4mv-play").click();
  const iP = await card("m4mv-inv");
  await page.waitForTimeout(400);
  ok("Jeda menahan pemutaran", (await card("m4mv-inv")) === iP && (await page.locator("#m4mv-play").innerText()) === "Lanjutkan");
  await page.locator("#m4mv-play").click();
  await page.waitForTimeout(7000);
  ok("Pemutaran selesai ±8 detik: kartu = hasil akhir, kursor hilang", num(await card("m4mv-inv")) === X.invested && /^Akhir 3 Des 2026/.test(await status()) && (await head.locator("line.pchart-cursor").count()) === 0 && (await page.locator("#m4mv-play").innerText()) === "Putar", await status());
  await page.locator("#m4mv-play").click();
  await page.waitForTimeout(300);
  await page.locator("#m4mv-end").click();
  ok("Ke akhir: kembali ke hasil akhir", num(await card("m4mv-inv")) === X.invested && /^Akhir/.test(await status()));

  // Interval, rentang, skala log, nominal
  await V.locator("#m4mv-interval").selectOption("bulanan");
  await page.waitForTimeout(200);
  ok("Bulanan: 36 pembelian (setoran 3.600)", num(await card("m4mv-inv")) === 3600, await card("m4mv-inv"));
  await V.locator("#m4mv-interval").selectOption("mingguan");
  await V.locator("#m4mv-span").selectOption("1y");
  await page.waitForTimeout(200);
  const r1 = await D.locator("#m4mv-rows tbody tr").allInnerTexts();
  ok("1 tahun: tabel mulai Des 2025", /^\d+ Des 2025/.test(r1[0]), r1[0]?.split("\t")[0]);
  await V.locator("#m4mv-span").selectOption("3y");
  await page.locator("#m4mv-log").check();
  await page.waitForTimeout(150);
  ok("Skala log tertulis di catatan sumbu (hanya grafik 2D; lajur 3D tetap linear)", /Y: USD, log/.test(await page.locator("#m4mv-src").innerText()));
  await page.locator("#m4mv-log").uncheck();
  await V.locator("#m4mv-amount").fill("0");
  await page.waitForTimeout(150);
  ok("Nominal 0 ditolak, kartu kosong, tombol nonaktif", /Nominal per pembelian harus lebih dari 0/.test(await status()) && (await card("m4mv-dca")) === "–" && (await page.locator("#m4mv-play").isDisabled()));
  await V.locator("#m4mv-amount").fill("100");
  await page.waitForTimeout(150);

  // Klik lajur 3D → status lajur
  const lane = t0.length ? await page.locator(".lr-tag:not([hidden])", { hasText: "DCA (dicicil)" }).boundingBox() : null;
  if (lane) {
    const canvas = await page.locator("canvas.scene").boundingBox();
    const box = await page.evaluate(() => { const h = document.querySelector("#m4mv-head").getBoundingClientRect(); const c = document.querySelector("#lr-visual .lr-controls").getBoundingClientRect(); return { top: h.bottom, bottom: c.top }; });
    // Titik di tengah lajur bawah (lump sum): 75% tinggi celah, tengah zona.
    await page.mouse.click(lane.x + 160, box.top + (box.bottom - box.top) * 0.78);
    await page.waitForTimeout(300);
    const st = await status();
    ok("Klik lajur 3D menjelaskan lajur itu", /^Lajur (lump sum|DCA):/.test(st), st);
    void canvas;
  } else ok("Klik lajur 3D menjelaskan lajur itu", false, "label lajur tidak ditemukan");

  // Keyboard
  await page.locator("#m4mv-end").focus();
  await page.keyboard.press("Shift+Tab");
  const focused = await page.evaluate(() => document.activeElement?.id);
  await page.keyboard.press("Enter");
  await page.waitForTimeout(300);
  ok("Keyboard: tombol Putar bisa difokus dan ditekan", focused === "m4mv-play" && (await page.locator("#m4mv-play").innerText()) === "Jeda", focused);
  await page.locator("#m4mv-end").click();

  const ax = await axe(page);
  ok("axe desktop tanpa pelanggaran", ax.length === 0, ax.join(", "));
  ok("Tidak ada permintaan ke luar origin", reqs.every((u) => u.startsWith(ORIGIN) || u.startsWith("data:") || u.startsWith("blob:")), reqs.filter((u) => !u.startsWith(ORIGIN)).slice(0, 3).join(", "));
  ok("Tanpa galat konsol", errors.length === 0, errors.slice(0, 3).join(" | "));
  await ctx.close();
}

// ---------- Laptop pendek 1366×768: scene tetap punya ruang ----------
{
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const page = await ctx.newPage();
  await mock(page);
  await page.addInitScript(init());
  await page.goto(BASE + HASH);
  await ready(page);
  await page.waitForTimeout(1500);
  const gap = await page.evaluate(() => document.querySelector("#lr-visual .lr-controls").getBoundingClientRect().top - document.querySelector("#m4mv-head").getBoundingClientRect().bottom);
  const tg = await tags(page);
  ok("1366×768: celah scene ≥ 110 px, label lajur terlihat", gap >= 110 && tg.includes("DCA (dicicil)") && tg.includes("Lump sum (sekaligus)"), `celah ${Math.round(gap)} px · ${tg.join(" | ")}`);
  if (shots) await page.screenshot({ path: `${shots}/m4mv-1366.png` });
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
  ok("Backend gagal: pesan galat dan tombol Coba lagi / ILUSTRASI", /Semua sumber harga gagal/.test(await page.locator("#m4mv-status").innerText()) && await page.locator("#m4mv-illus").isVisible());
  await page.locator("#m4mv-illus").click();
  await page.waitForTimeout(300);
  ok("Data ILUSTRASI berlabel di grafik, lencana, dan zona Data", /DATA ILUSTRASI: deret acak buatan, BUKAN harga Bitcoin/.test(await page.locator("#m4mv-src").innerText()) && /ILUSTRASI/.test(await page.locator("#m4mv-head .lr-head-badge").innerText()) && /data ILUSTRASI/.test(await page.locator("#lr-data").innerText()) && /^ILUSTRASI/.test(await page.locator("#m4mv-head svg.pchart-svg").getAttribute("aria-label")));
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
  ok("Data basi ditandai DATA BASI (tidak disajikan sebagai baru)", /DATA BASI \(tersimpan 1 Des 2026/.test(await page.locator("#m4mv-src").innerText()));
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
  await page.locator("#m4mv-play").click();
  await page.waitForTimeout(150);
  const a = num(await page.locator("#m4mv-inv").innerText());
  await page.waitForTimeout(650);
  const b = num(await page.locator("#m4mv-inv").innerText());
  ok("Gerakan dikurangi: Putar melompat per 1/12 rentang (tanpa animasi halus)", a === 100 && b > 1000 && b < 2000, `${a} → ${b}`);
  await page.locator("#m4mv-end").click();
  await ctx.close();
}
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await mock(page);
  await page.addInitScript(init("off"));
  await page.goto(BASE + HASH);
  await page.waitForTimeout(2500);
  const lines = await page.locator(".lr-fallback svg polyline.fb-path").count();
  ok("Mode 2D: ilustrasi dua lajur + grafik 2D tetap ada", lines === 2 && await page.locator(".lr-fallback svg").isVisible() && (await page.locator("#m4mv-head path.ln-lump").count()) === 1, `${lines}`);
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
  const head = await page.locator("#m4mv-head").boundingBox();
  const ctl = await page.locator("#lr-visual .lr-controls").boundingBox();
  ok("Ponsel: tab Visual, grafik di atas, ruang scene ≥ 180 px, tanpa luapan", vis === "true" && over <= 0 && ctl.y - (head.y + head.height) >= 180, `celah ${Math.round(ctl.y - head.y - head.height)} px, luapan ${over}`);
  if (shots) await page.screenshot({ path: `${shots}/m4mv-mobile.png` });
  const tg = await tags(page);
  ok("Ponsel: label lajur dan tanggal terlihat", tg.includes("DCA (dicicil)") && tg.includes("Lump sum (sekaligus)") && tg.includes("3 Des 2026"), tg.join(" | "));
  const ax = await axe(page);
  ok("axe ponsel tanpa pelanggaran", ax.length === 0, ax.join(", "));
  await ctx.close();
}

await browser.close();
const pass = results.filter(Boolean).length;
console.log(`\ncheck-m4mv: ${pass}/${results.length} lulus`);
process.exit(pass === results.length ? 0 : 1);
