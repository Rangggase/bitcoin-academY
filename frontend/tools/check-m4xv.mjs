// Uji visual Modul 4 Expert (pengembangan saja): grafik kipas 2D utama (persentil 5/25/50/75/95, log, impas; sumbu, satuan,
// sumber, waktu pembaruan), kartu angka dan tabel = widget Materi dengan pengaturan sama (hasil identik), lapisan 3D ratusan
// jalur tipis + pita persentil (label skala, impas, minggu, persentil), pemutaran menyebar minggu demi minggu, gerak dikurangi,
// klik pita, benih lain (rumus sama dengan Materi), ILUSTRASI/BASI berlabel, mode 2D, 1366×768, ponsel, axe, tanpa permintaan keluar.
// Backend DI-MOCK dengan data SINTETIS (bukan harga nyata).
// Pakai: `npx.cmd vite preview` lalu `$env:PLAYWRIGHT_BROWSERS_PATH="0"; node tools/check-m4xv.mjs [folder]`
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";

const BASE = process.env.ACADEMY_URL ?? "http://127.0.0.1:4173/";
const ORIGIN = new URL(BASE).origin;
const HASH = "#/modul/m4/expert";
const shots = process.argv[2];
if (shots) mkdirSync(shots, { recursive: true });
const axeSrc = readFileSync(new URL("../node_modules/axe-core/axe.min.js", import.meta.url), "utf8");
const results = [];
const ok = (name, pass, detail = "") => { results.push(pass); console.log(`${pass ? "✔" : "✘"} ${name}${detail ? ` — ${detail}` : ""}`); };
// Simulasi Monte Carlo berjalan di Web Worker: setelah jeda, tunggu sampai tidak ada elemen aria-busy (hasil baru sudah tiba).
const pause = async (page, ms) => { await page.waitForTimeout(ms); await page.waitForFunction(() => !document.querySelector('[aria-busy="true"]'), null, { timeout: 30000 }); };
const browser = await chromium.launch({ args: ["--enable-gpu", "--use-angle=d3d11", "--ignore-gpu-blocklist"] });
const axe = async (page) => { await page.evaluate(axeSrc); return page.evaluate(async () => (await window.axe.run(document, { resultTypes: ["violations"] })).violations.map((v) => `${v.id}(${v.impact})×${v.nodes.length}`)); };
const t = (a) => Object.fromEntries(a.map((x) => [x, true]));
const DONE = {
  "m4/pemula": { quizBest: 1, checklist: t(["c-sumber", "c-pipeline", "c-persen", "c-dca", "c-batas"]), exercises: t(["e-log", "e-baca", "e-dca", "e-geser", "e-tangan"]) },
  "m4/menengah": { quizBest: 1, checklist: t(["c-pipeline", "c-ratelimit", "c-sqlite", "c-refresh", "c-rupiah", "c-lumpsum"]), exercises: t(["e-jejak", "e-ttl", "e-sqlite", "e-kurs", "e-banding", "e-rupiah"]) },
  "m4/mahir": { quizBest: 1, checklist: t(["c-log", "c-vol", "c-mdd", "c-sharpe", "c-korelasi", "c-backtest"]), exercises: t(["e-log", "e-mdd", "e-ekor", "e-sharpe", "e-lookahead", "e-fee"]) },
};
const init = (quality = "medium", motion = "normal") => `localStorage.setItem("bitcoin-academy:visual:v1", JSON.stringify({ quality: "${quality}", motion: "${motion}", bloom: true, grain: false, parallax: false }));
  localStorage.setItem("bitcoin-academy:progress:v1", ${JSON.stringify(JSON.stringify(DONE))});`;

// Data SINTETIS harian 1 Jan 2013 – 3 Des 2026: jalan acak deterministik (log return normal, σ 3,5%/hari). BUKAN harga Bitcoin.
const DAY = 86400, T0 = Date.UTC(2013, 0, 1) / 1000, TEND = Date.UTC(2026, 11, 3) / 1000;
let seed = 11;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const POINTS = [];
let pr = 100;
for (let x = T0; x <= TEND; x += DAY) { const z = Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd()); pr *= Math.exp(0.0012 + 0.035 * z); POINTS.push([x, Math.round(pr * 100) / 100]); }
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
  return r.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ detail: "tidak dipakai di uji ini" }) });
});
const ready = (page) => page.waitForFunction(() => document.querySelector("canvas.scene:not([hidden])")?.dataset.room === "lv-m4-expert", null, { timeout: 30000 });
const tags = (page) => page.locator(".lr-tag:not([hidden])").allTextContents();
const rowsOf = (page, sel) => page.locator(`${sel} tbody tr`).allInnerTexts();
const cells = (row) => row.split("\t").map((x) => x.trim());

// ---------- Desktop ----------
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [], reqs = [];
  page.on("console", (m) => { if (m.type() === "error" && !/404|502/.test(m.text())) errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("request", (r) => reqs.push(r.url()));
  await mock(page);
  await page.addInitScript(init());
  await page.goto(BASE + HASH);
  await ready(page);
  await page.waitForSelector("#m4xv-table", { state: "attached", timeout: 20000 });
  await page.waitForSelector("#mc-table", { state: "attached", timeout: 20000 });
  await pause(page, 1500);
  const head = page.locator("#m4xv-head");
  const card = (id) => page.locator(`#${id}`).innerText();
  const status = () => page.locator("#m4xv-status").innerText();
  const src = () => page.locator("#m4xv-src").innerText();

  ok("Grafik kipas 2D utama: median + 2 garis P25/P75 + 2 garis P5/P95 + garis impas", (await head.locator("path.ln-value").count()) === 1 && (await head.locator("path.ln-q-mid").count()) === 2 && (await head.locator("path.ln-q-out").count()) === 2 && (await head.locator(".pchart-ref").count()) >= 1, `${await head.locator("path").count()} path`);
  const axis = await head.locator(".pchart-axis").allTextContents();
  ok("Sumbu Y grafik 2D dalam persen, termasuk 0% (impas); sumbu X dalam minggu", axis.includes("0%") && axis.some((x) => /^mg \d+$/.test(x)), axis.join(" | "));
  ok("Sumber, waktu pembaruan, sumbu, dan satuan tertulis", /Sumber: mempool\.space · diambil 3 Des 2026/.test(await src()) && /08\.00 UTC/.test(await src()) && /X: minggu · Y: nilai ÷ disetor, log/.test(await src()) && /benih 2026/.test(await src()), await src());
  ok("Catatan 'Simulasi edukatif, bukan saran investasi.' dan label SIMULASI", (await page.locator("#m4xv-edu").innerText()) === "Simulasi edukatif, bukan saran investasi." && /SIMULASI: ASUMSI MODEL/i.test(await head.innerText()));

  // Sama dengan widget Materi (pengaturan bawaan sama) → angka identik
  const mine = await rowsOf(page, "#m4xv-table"), materi = await rowsOf(page, "#mc-table");
  ok("Tabel persentil = tabel widget Materi (#mc-table), 6 baris identik", mine.length === 6 && JSON.stringify(mine.map(cells)) === JSON.stringify(materi.map(cells)), `${mine[2]} vs ${materi[2]}`);
  const row = (i) => cells(mine[i]);
  ok("Kartu akhir = tabel: median, P5 (5% terburuk), P95 (5% terbaik), peluang rugi", (await card("m4xv-med")) === row(2)[1] && (await card("m4xv-lo")) === row(0)[1] && (await card("m4xv-hi")) === row(4)[1] && (await card("m4xv-loss")) === row(5)[1], `${await card("m4xv-med")} · ${await card("m4xv-lo")} · ${await card("m4xv-hi")} · ${await card("m4xv-loss")}`);
  const mcRes = await page.locator("#mc-result").innerText();
  ok("Ringkasan Materi menyebut median yang sama", mcRes.includes(row(2)[1]), mcRes.slice(0, 120));
  const bands = await rowsOf(page, "#m4xv-bands");
  ok("Tabel pita per minggu: minggu 0 semua 0,0%, baris akhir = kartu (13 baris, 0…156)", bands.length === 13 && cells(bands[0]).slice(1).every((x) => x === "0,0%") && cells(bands[12])[0] === "156" && cells(bands[12])[3] === (await card("m4xv-med")) && cells(bands[12])[1] === (await card("m4xv-lo")), `${bands[0]} | ${bands[12]}`);
  const t0 = await tags(page);
  ok("Label 3D: impas 0%, skala persen, minggu 0 dan akhir, median/P5/P95, jumlah jalur", t0.includes("impas 0%") && t0.some((x) => /^−?\d+%$/.test(x)) && t0.includes("mg 0") && t0.includes("mg 156") && t0.some((x) => /^median [+−]?\d+%$/.test(x)) && t0.some((x) => /^P95 /.test(x)) && t0.some((x) => /^P5 /.test(x)) && t0.includes("300 dari 5.000 jalur"), t0.join(" | "));
  const CAND = ["−95%", "−90%", "−75%", "−50%", "0%", "100%", "200%", "400%", "900%", "1.900%", "4.900%", "9.900%"]; // = kandidat fanTicks (rasio − 1)
  const y2 = axis.filter((x) => /%$/.test(x)), y3 = t0.map((x) => (x === "impas 0%" ? "0%" : x)).filter((x) => /%$/.test(x) && !/ /.test(x));
  ok("Skala 2D dan 3D memakai garis nilai yang sama (kandidat tetap, termasuk impas)", y2.length >= 2 && y2.every((x) => CAND.includes(x)) && y3.every((x) => CAND.includes(x)) && y2.filter((x) => y3.includes(x)).length >= 2, `2D ${y2.join(",")} · 3D ${y3.join(",")}`);
  const calls = Number(await page.evaluate(() => document.querySelector("canvas.scene").dataset.calls));
  ok("Draw call < 150", calls > 0 && calls < 150, `${calls}`);
  ok("Zona Data: jalur yang digambar vs semua jalur, pemotongan tepi, batasan model", /300 dari 5\.000 jalur digambar/.test(await page.locator("#lr-data").innerText()) && /persentil 1–99 hasil akhir/.test(await page.locator("#lr-data").innerText()) && /Batasan model/.test(await page.locator("#lr-data").innerText()));
  if (shots) await page.screenshot({ path: `${shots}/m4xv-desktop.png` });

  // Pemutaran
  await page.locator("#m4xv-play").click();
  await pause(page, 2500);
  const playing = (await page.locator("#m4xv-play").innerText()) === "Jeda" && /^Minggu \d+:/.test(await status());
  if (shots) await page.screenshot({ path: `${shots}/m4xv-play.png` });
  await page.locator("#m4xv-play").click(); // jeda dulu agar status, kartu, dan kursor dibaca pada minggu yang sama
  await pause(page, 200);
  const mid = await status();
  const wk = Number(/^Minggu (\d+):/.exec(mid)?.[1] ?? -1);
  ok("Putar: kipas menyebar minggu demi minggu (status, kartu, garis kursor 2D)", playing && wk > 10 && wk < 156 && new RegExp(`minggu ${wk} dari 156`).test(await card("m4xv-med-s")) && (await head.locator("line.pchart-cursor").count()) === 1, mid);
  await pause(page, 500);
  ok("Jeda menghentikan pemutaran; tombol menjadi Lanjutkan", mid === (await status()) && (await page.locator("#m4xv-play").innerText()) === "Lanjutkan");
  await page.locator("#m4xv-end").click();
  await pause(page, 200);
  ok("Ke akhir: kembali ke minggu 156 (kartu = tabel)", /^Akhir minggu 156/.test(await status()) && (await card("m4xv-med")) === row(2)[1]);

  // Klik pita di 3D → minggu itu dibaca
  const box = await page.evaluate(() => { const hd = document.querySelector("#m4xv-head").getBoundingClientRect(); const c = document.querySelector("#lr-visual .lr-controls").getBoundingClientRect(); return { x: hd.left + hd.width * 0.5, top: hd.bottom, bottom: c.top }; });
  let picked = "";
  for (const f of [0.5, 0.45, 0.55, 0.4, 0.6]) {
    await page.mouse.click(box.x, box.top + (box.bottom - box.top) * f);
    await pause(page, 250);
    picked = await status();
    if (/^Minggu \d+:/.test(picked)) break;
  }
  ok("Klik pita 3D membaca minggu itu", /^Minggu \d+:/.test(picked), picked);

  // Horizon, benih lain (rumus sama dengan Materi)
  await page.locator("#m4xv-horizon").selectOption("52");
  await pause(page, 400);
  const t52 = await tags(page);
  ok("Horizon 1 tahun: label 'mg 52', tabel pita sampai 52", t52.includes("mg 52") && cells((await rowsOf(page, "#m4xv-bands")).at(-1))[0] === "52", t52.join(" | "));
  await page.locator("#m4xv-horizon").selectOption("156");
  await pause(page, 300);
  await page.locator("#m4xv-reseed").click();
  await page.locator("#mc-reseed").click();
  await pause(page, 800);
  const mine2 = await rowsOf(page, "#m4xv-table"), materi2 = await rowsOf(page, "#mc-table");
  const seedMc = await page.locator("#mc-seed").inputValue();
  ok("Benih lain: benih dan hasil berubah, sama dengan 'Benih lain' di Materi", seedMc !== "2026" && new RegExp(`benih ${seedMc}`).test(await src()) && JSON.stringify(mine2) !== JSON.stringify(mine) && JSON.stringify(mine2.map(cells)) === JSON.stringify(materi2.map(cells)), `benih ${seedMc}`);
  await page.locator("#m4xv-drift").selectOption("historis");
  await pause(page, 500);
  ok("Tren historis: peringatan asumsi optimistis di zona Data", /PERINGATAN: tren historis/.test(await page.locator("#lr-data").innerText()));

  const ax = await axe(page);
  ok("axe desktop tanpa pelanggaran", ax.length === 0, ax.join(", "));
  ok("Tidak ada permintaan ke luar origin", reqs.every((u) => u.startsWith(ORIGIN) || u.startsWith("data:") || u.startsWith("blob:")), reqs.filter((u) => !u.startsWith(ORIGIN)).slice(0, 3).join(", "));
  ok("Tanpa galat konsol", errors.length === 0, errors.slice(0, 3).join(" | "));
  await ctx.close();
}

// ---------- Gerak dikurangi ----------
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  await mock(page);
  await page.addInitScript(init("medium", "reduced"));
  await page.goto(BASE + HASH);
  await ready(page);
  await page.waitForSelector("#m4xv-table", { state: "attached", timeout: 20000 });
  await page.locator("#m4xv-play").click();
  await pause(page, 250);
  const a = await page.locator("#m4xv-status").innerText();
  await pause(page, 700);
  const b = await page.locator("#m4xv-status").innerText();
  ok("Gerak dikurangi: lompat per 13 minggu (1/12 horizon), bukan animasi halus", /^Minggu 0:/.test(a) && /^Minggu 13:/.test(b), `${a.slice(0, 12)} → ${b.slice(0, 12)}`);
  await ctx.close();
}

// ---------- 1366×768 ----------
{
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const page = await ctx.newPage();
  await mock(page);
  await page.addInitScript(init());
  await page.goto(BASE + HASH);
  await ready(page);
  await page.waitForSelector("#m4xv-table", { state: "attached", timeout: 20000 });
  await pause(page, 1500);
  const gap = await page.evaluate(() => document.querySelector("#lr-visual .lr-controls").getBoundingClientRect().top - document.querySelector("#m4xv-head").getBoundingClientRect().bottom);
  const tg = await tags(page);
  ok("1366×768: celah scene ≥ 100 px, impas dan median terlihat", gap >= 100 && tg.includes("impas 0%") && tg.some((x) => x.startsWith("median ")), `celah ${Math.round(gap)} px · ${tg.join(" | ")}`);
  if (shots) await page.screenshot({ path: `${shots}/m4xv-1366.png` });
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
  await pause(page, 1200);
  ok("Backend gagal: pesan galat dan tombol Coba lagi / ILUSTRASI", /Semua sumber harga gagal/.test(await page.locator("#m4xv-status").innerText()) && await page.locator("#m4xv-illus").isVisible());
  await page.locator("#m4xv-illus").click();
  await pause(page, 600);
  ok("Data ILUSTRASI berlabel di grafik, lencana, dan zona Data", /DATA ILUSTRASI/.test(await page.locator("#m4xv-src").innerText()) && /ILUSTRASI/.test(await page.locator("#m4xv-head .lr-head-badge").innerText()) && /data ILUSTRASI/.test(await page.locator("#lr-data").innerText()) && /^ILUSTRASI/.test(await page.locator("#m4xv-head svg.pchart-svg").getAttribute("aria-label")));
  await ctx.close();
}
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await mock(page, "stale");
  await page.addInitScript(init());
  await page.goto(BASE + HASH);
  await ready(page);
  await pause(page, 1200);
  ok("Data basi ditandai DATA BASI (tidak disajikan sebagai baru)", /DATA BASI \(tersimpan 1 Des 2026/.test(await page.locator("#m4xv-src").innerText()), await page.locator("#m4xv-src").innerText());
  await ctx.close();
}

// ---------- Mode 2D ----------
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await mock(page);
  await page.addInitScript(init("off"));
  await page.goto(BASE + HASH);
  await pause(page, 3000);
  const polys = await page.locator(".lr-fallback svg polygon").count();
  const lines = await page.locator(".lr-fallback svg polyline").count();
  ok("Mode 2D: ilustrasi kipas (2 pita + 40 jalur + median) + grafik 2D utama", polys === 2 && lines === 41 && await page.locator(".lr-fallback svg").isVisible() && (await page.locator("#m4xv-head path.ln-value").count()) === 1, `${polys} pita, ${lines} garis`);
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
  await page.waitForSelector("#m4xv-table", { state: "attached", timeout: 20000 });
  await pause(page, 2000);
  const vis = await page.locator("#lr-tab-visual").getAttribute("aria-selected");
  const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  const hd = await page.locator("#m4xv-head").boundingBox();
  const ctl = await page.locator("#lr-visual .lr-controls").boundingBox();
  ok("Ponsel: tab Visual, grafik kipas di atas, ruang scene ≥ 180 px, tanpa luapan", vis === "true" && over <= 0 && ctl.y - (hd.y + hd.height) >= 180, `celah ${Math.round(ctl.y - hd.y - hd.height)} px, luapan ${over}`);
  if (shots) await page.screenshot({ path: `${shots}/m4xv-mobile.png` });
  const tg = await tags(page);
  ok("Ponsel: impas, minggu, dan median terlihat", tg.includes("impas 0%") && tg.includes("mg 156") && tg.some((x) => x.startsWith("median ")), tg.join(" | "));
  const ax = await axe(page);
  ok("axe ponsel tanpa pelanggaran", ax.length === 0, ax.join(", "));
  await ctx.close();
}

await browser.close();
const pass = results.filter(Boolean).length;
console.log(`\ncheck-m4xv: ${pass}/${results.length} lulus`);
process.exit(pass === results.length ? 0 : 1);
