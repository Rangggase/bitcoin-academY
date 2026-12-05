// Uji visual Modul 4 Mahir (pengembangan saja): grafik 2D utama (volatilitas bergulir / drawdown; sumbu, satuan,
// sumber, waktu pembaruan), kartu angka (sama dengan hitungan ulang di sini dan widget Materi), lapisan 3D permukaan
// volatilitas + lembah drawdown (label skala, baris, tanggal), penggeser tanggal, tombol lembah/puncak, tabel padanan,
// periode harian/mingguan, data ILUSTRASI/BASI berlabel, mode 2D, ponsel, axe, tanpa permintaan ke luar origin.
// Backend DI-MOCK dengan data SINTETIS (bukan harga nyata).
// Pakai: `npx.cmd vite preview` lalu `$env:PLAYWRIGHT_BROWSERS_PATH="0"; node tools/check-m4av.mjs [folder]`
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";

const BASE = process.env.ACADEMY_URL ?? "http://127.0.0.1:4173/";
const ORIGIN = new URL(BASE).origin;
const HASH = "#/modul/m4/mahir";
const shots = process.argv[2];
if (shots) mkdirSync(shots, { recursive: true });
const axeSrc = readFileSync(new URL("../node_modules/axe-core/axe.min.js", import.meta.url), "utf8");
const results = [];
const ok = (name, pass, detail = "") => { results.push(pass); console.log(`${pass ? "✔" : "✘"} ${name}${detail ? ` — ${detail}` : ""}`); };
const browser = await chromium.launch({ args: ["--enable-gpu", "--use-angle=d3d11", "--ignore-gpu-blocklist"] });
const axe = async (page) => { await page.evaluate(axeSrc); return page.evaluate(async () => (await window.axe.run(document, { resultTypes: ["violations"] })).violations.map((v) => `${v.id}(${v.impact})×${v.nodes.length}`)); };
const t = (a) => Object.fromEntries(a.map((x) => [x, true]));
const DONE = {
  "m4/pemula": { quizBest: 1, checklist: t(["c-sumber", "c-pipeline", "c-persen", "c-dca", "c-batas"]), exercises: t(["e-log", "e-baca", "e-dca", "e-geser", "e-tangan"]) },
  "m4/menengah": { quizBest: 1, checklist: t(["c-pipeline", "c-ratelimit", "c-sqlite", "c-refresh", "c-rupiah", "c-lumpsum"]), exercises: t(["e-jejak", "e-ttl", "e-sqlite", "e-kurs", "e-banding", "e-rupiah"]) },
};
const init = (quality = "medium", motion = "normal") => `localStorage.setItem("bitcoin-academy:visual:v1", JSON.stringify({ quality: "${quality}", motion: "${motion}", bloom: true, grain: false, parallax: false }));
  localStorage.setItem("bitcoin-academy:progress:v1", ${JSON.stringify(JSON.stringify(DONE))});`;

// Data SINTETIS harian 1 Jan 2022 – 3 Des 2026: jalan acak deterministik dengan satu masa "badai" (volatilitas tinggi,
// tren turun) agar ada lembah drawdown dan puncak volatilitas yang jelas. BUKAN harga Bitcoin.
const DAY = 86400, T0 = Date.UTC(2022, 0, 1) / 1000, TEND = Date.UTC(2026, 11, 3) / 1000;
let seed = 7;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const POINTS = [];
let pr = 40000;
for (let tt = T0, i = 0; tt <= TEND; tt += DAY, i++) {
  const storm = i > 1450 && i < 1560;
  const z = Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
  pr *= Math.exp((storm ? -0.006 : 0.0012) + (storm ? 0.05 : 0.02) * z);
  POINTS.push([tt, Math.round(pr * 100) / 100]);
}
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
  if (u.includes("/api/market/gold")) return r.fulfill({ status: 502, contentType: "application/json", body: JSON.stringify({ detail: "emas tidak dipakai di uji ini" }) });
  return r.fulfill({ status: 404, body: "{}" });
});
const ready = (page) => page.waitForFunction(() => document.querySelector("canvas.scene:not([hidden])")?.dataset.room === "lv-m4-mahir", null, { timeout: 30000 });
const tags = (page) => page.locator(".lr-tag:not([hidden])").allTextContents();
const pctNum = (s) => Number(s.replace("−", "-").replace(/[^\d,-]/g, "").replace(",", ".")) / 100;

// Hitung ulang independen (1 tahun terakhir, grid harian): volatilitas 30 hari terakhir, drawdown akhir, max drawdown.
const X = (() => {
  const s = TEND - 365 * DAY;
  const g = POINTS.filter(([tt]) => tt >= s && tt <= TEND).map(([, p]) => p);
  const r = g.slice(1).map((p, i) => Math.log(p / g[i]));
  const sd = (xs) => { const m = xs.reduce((a, b) => a + b, 0) / xs.length; return Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / (xs.length - 1)); };
  let peak = g[0], mdd = 0;
  for (const p of g) { peak = Math.max(peak, p); mdd = Math.min(mdd, p / peak - 1); }
  return { vol30: sd(r.slice(-30)) * Math.sqrt(365), annual: sd(r) * Math.sqrt(365), ddEnd: g.at(-1) / Math.max(...g) - 1, mdd, n: r.length };
})();
const p1 = (f) => `${f < 0 ? "−" : ""}${new Intl.NumberFormat("id-ID", { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(Math.abs(f * 100))}%`;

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
  await page.waitForTimeout(2000);
  const D = page.locator("#lr-data");
  const head = page.locator("#m4av-head");
  const card = (id) => page.locator(`#${id}`).innerText();
  const status = () => page.locator("#m4av-status").innerText();
  const src = () => page.locator("#m4av-src").innerText();

  ok("Grafik 2D utama: volatilitas bergulir 30 hari, sumbu Y persen", (await head.locator("path.ln-value").count()) === 1 && /%/.test(await head.locator(".pchart-axis").first().textContent()) && /Volatilitas 30 hari/.test(await head.locator(".pchart-legend").innerText()));
  ok("Sumber, waktu pembaruan, sumbu, dan satuan tertulis", /Sumber: mempool\.space · diambil 3 Des 2026/.test(await src()) && /08\.00 UTC/.test(await src()) && /Y: volatilitas tahunan \(%\), linear, return harian × √365/.test(await src()), await src());
  ok("Catatan 'Simulasi edukatif, bukan saran investasi.' dan label DATA MASA LALU", (await page.locator("#m4av-edu").innerText()) === "Simulasi edukatif, bukan saran investasi." && /DATA MASA LALU · BUKAN PREDIKSI/i.test(await head.innerText()));
  ok(`Kartu volatilitas periode = hitung ulang (${p1(X.annual)})`, (await card("m4av-ann")) === p1(X.annual), await card("m4av-ann"));
  ok(`Kartu volatilitas 30 hari pada tanggal akhir = hitung ulang (${p1(X.vol30)})`, (await card("m4av-vol")) === p1(X.vol30) && /3 Des 2026/.test(await card("m4av-vol-s")), await card("m4av-vol"));
  ok("Kartu drawdown akhir dan max drawdown = hitung ulang", (await card("m4av-dd")) === p1(X.ddEnd) && (await card("m4av-max")) === p1(X.mdd), `${await card("m4av-dd")} · ${await card("m4av-max")} vs ${p1(X.ddEnd)} · ${p1(X.mdd)}`);
  // Bagian Materi di luar layar memakai content-visibility: auto (bagian 16): innerText kosong sampai bagian itu tampil.
  await page.locator("#risk-result").scrollIntoViewIfNeeded();
  await page.waitForFunction((s) => document.querySelector(s)?.innerText.trim() !== "", "#risk-result");
  const risk = await page.locator("#risk-result").innerText();
  ok("Sama dengan widget Materi (volatilitas tahunan dan max drawdown BTC, periode 1 tahun)", risk.includes(`Volatilitas tahunan BTC ${await card("m4av-ann")}`) && risk.includes(`Max drawdown BTC ${await card("m4av-max")}`), risk);
  const wins = await D.locator("#m4av-wins tbody tr").allInnerTexts();
  ok("Tabel jendela: 7…180 hari (365 hari dilewati untuk 1 tahun), baris 30 hari = kartu", wins.length === 6 && /^7 hari/.test(wins[0]) && /^180 hari/.test(wins[5]) && wins[2].split("\t")[1] === (await card("m4av-vol")), wins.map((w) => w.split("\t")[0]).join(", "));
  const rows = await D.locator("#m4av-rows tbody tr").allInnerTexts();
  ok("Tabel padanan permukaan: 13 tanggal × (drawdown + 6 jendela), '–' untuk jendela belum penuh", rows.length === 13 && rows[0].split("\t").length === 8 && rows[0].split("\t").slice(2).every((x) => x === "–") && !rows.at(-1).includes("–"), rows[0]);
  const t0 = await tags(page);
  ok("Label 3D: skala nilai (%), skala drawdown, baris jendela, tanggal, lembah", t0.some((x) => /^\d+%(\/thn)?$/.test(x)) && t0.includes("DD 0%") && t0.includes("30 h") && t0.includes("3 Des 2026") && t0.some((x) => /^lembah −\d+%/.test(x)), t0.join(" | "));
  ok("Catatan skala 3D: linear, satu skala, garis tiap 25% atau 50%", /satu skala untuk seluruh permukaan \(garis putus-putus di dinding belakang tiap (25|50)%/.test(await D.innerText()));
  if (shots) await page.screenshot({ path: `${shots}/m4av-desktop.png` });

  // Penggeser tanggal (keyboard), tombol lembah/puncak
  await page.locator("#m4av-date").focus();
  await page.keyboard.press("Home");
  await page.waitForTimeout(150);
  ok("Penggeser Home: tanggal pertama, jendela 30 hari belum penuh, drawdown = baris pertama tabel", (await card("m4av-vol")) === "belum penuh" && (await card("m4av-dd")) === rows[0].split("	")[1] && /^4 Des 2025/.test(await status()) && /belum bisa dihitung/.test(await status()), `${await card("m4av-vol")} · ${await card("m4av-dd")}`);
  await page.keyboard.press("End");
  await page.keyboard.press("ArrowLeft");
  await page.waitForTimeout(150);
  ok("Penggeser panah kiri: satu langkah sebelum akhir, nilai aria terbaca", /^2 Des 2026: volatilitas 30 hari/.test(await page.locator("#m4av-date").getAttribute("aria-valuetext")), await page.locator("#m4av-date").getAttribute("aria-valuetext"));
  await page.locator("#m4av-trough").click();
  await page.waitForTimeout(150);
  ok("Ke lembah terdalam: kartu drawdown = max drawdown, garis kursor di grafik", (await card("m4av-dd")) === (await card("m4av-max")) && (await head.locator("line.pchart-cursor").count()) === 1, `${await card("m4av-dd")} · ${await status()}`);
  if (shots) await page.screenshot({ path: `${shots}/m4av-trough.png` });
  await page.locator("#m4av-peak").click();
  await page.waitForTimeout(150);
  ok("Ke puncak volatilitas: kartu = 'Tertinggi' baris 30 hari di tabel", wins[2].split("\t")[2].startsWith(await card("m4av-vol")), `${await card("m4av-vol")} vs ${wins[2].split("\t")[2]}`);

  // Jendela dan mode grafik
  await page.locator("#m4av-win").selectOption({ label: "7 hari" });
  await page.waitForTimeout(250);
  const t7 = await tags(page);
  ok("Jendela 7 hari: legenda grafik, kartu, dan label baris ikut", /Volatilitas 7 hari/.test(await head.locator(".pchart-legend").innerText()) && /^7 hari/.test(await card("m4av-vol-s")) && t7.includes("7 h"), t7.join(" | "));
  await page.locator("#m4av-mode-dd").check();
  await page.waitForTimeout(200);
  ok("Mode Drawdown: garis drawdown merah, sumbu Y = harga ÷ puncak sebelumnya − 1", (await head.locator("path.ln-dd").count()) === 1 && /Y: harga ÷ puncak sebelumnya − 1 \(%\)/.test(await src()));
  await page.locator("#m4av-mode-vol").check();

  // Periode
  await page.locator("#m4av-period").selectOption("harian");
  await page.waitForTimeout(400);
  const wh = await D.locator("#m4av-wins tbody tr").allInnerTexts();
  ok("Periode harian sejak 2022: 7 jendela termasuk 365 hari", wh.length === 7 && /^365 hari/.test(wh[6]), `${wh.length}`);
  await page.locator("#m4av-period").selectOption("2014");
  await page.waitForTimeout(400);
  const ww = await D.locator("#m4av-wins tbody tr").allInnerTexts();
  ok("Periode mingguan: jendela dalam minggu (jendela 7 hari tidak ada → 13 minggu), sumbu menyebut return mingguan × √(365/7)", /^4 minggu/.test(ww[0]) && /return mingguan × √\(365\/7\)/.test(await src()) && /13 minggu/.test(await card("m4av-vol-s")), `${ww.map((w) => w.split("\t")[0]).join(", ")}`);
  await page.locator("#m4av-period").selectOption("1y");
  await page.waitForTimeout(400);

  // Klik permukaan 3D → tanggal dan jendela dibaca
  const before = await status();
  const box = await page.evaluate(() => { const hd = document.querySelector("#m4av-head").getBoundingClientRect(); const c = document.querySelector("#lr-visual .lr-controls").getBoundingClientRect(); return { x: hd.left + hd.width * 0.35, top: hd.bottom, bottom: c.top }; });
  await page.mouse.click(box.x, box.top + (box.bottom - box.top) * 0.45);
  await page.waitForTimeout(300);
  ok("Klik permukaan 3D memindahkan garis baca ke tanggal itu", (await status()) !== before && /^\d+ \w{3} 20\d\d: volatilitas/.test(await status()), await status());

  const ax = await axe(page);
  ok("axe desktop tanpa pelanggaran", ax.length === 0, ax.join(", "));
  ok("Tidak ada permintaan ke luar origin", reqs.every((u) => u.startsWith(ORIGIN) || u.startsWith("data:") || u.startsWith("blob:")), reqs.filter((u) => !u.startsWith(ORIGIN)).slice(0, 3).join(", "));
  ok("Tanpa galat konsol", errors.length === 0, errors.slice(0, 3).join(" | "));
  await ctx.close();
}

// ---------- Laptop pendek 1366×768 ----------
{
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const page = await ctx.newPage();
  await mock(page);
  await page.addInitScript(init());
  await page.goto(BASE + HASH);
  await ready(page);
  await page.waitForTimeout(1500);
  const gap = await page.evaluate(() => document.querySelector("#lr-visual .lr-controls").getBoundingClientRect().top - document.querySelector("#m4av-head").getBoundingClientRect().bottom);
  const tg = await tags(page);
  ok("1366×768: celah scene ≥ 100 px, skala drawdown dan tanggal akhir terlihat", gap >= 100 && tg.includes("DD 0%") && tg.includes("3 Des 2026"), `celah ${Math.round(gap)} px · ${tg.join(" | ")}`);
  if (shots) await page.screenshot({ path: `${shots}/m4av-1366.png` });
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
  ok("Backend gagal: pesan galat dan tombol Coba lagi / ILUSTRASI", /Semua sumber harga gagal/.test(await page.locator("#m4av-status").innerText()) && await page.locator("#m4av-illus").isVisible());
  await page.locator("#m4av-illus").click();
  await page.waitForTimeout(400);
  ok("Data ILUSTRASI berlabel di grafik, lencana, dan zona Data", /DATA ILUSTRASI: deret acak buatan, BUKAN harga Bitcoin/.test(await page.locator("#m4av-src").innerText()) && /ILUSTRASI/.test(await page.locator("#m4av-head .lr-head-badge").innerText()) && /data ILUSTRASI/.test(await page.locator("#lr-data").innerText()) && /^ILUSTRASI/.test(await page.locator("#m4av-head svg.pchart-svg").getAttribute("aria-label")));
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
  ok("Data basi ditandai DATA BASI (tidak disajikan sebagai baru)", /DATA BASI \(tersimpan 1 Des 2026/.test(await page.locator("#m4av-src").innerText()));
  await ctx.close();
}

// ---------- Mode 2D ----------
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await mock(page);
  await page.addInitScript(init("off"));
  await page.goto(BASE + HASH);
  await page.waitForTimeout(2500);
  const cells = await page.locator(".lr-fallback svg rect").count();
  const lines = await page.locator(".lr-fallback svg polyline").count();
  ok("Mode 2D: peta panas volatilitas (6 jendela × 60 kolom) + garis drawdown + grafik 2D", cells === 360 && lines === 1 && await page.locator(".lr-fallback svg").isVisible() && (await page.locator("#m4av-head path.ln-value").count()) === 1, `${cells} sel, ${lines} garis`);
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
  const hd = await page.locator("#m4av-head").boundingBox();
  const ctl = await page.locator("#lr-visual .lr-controls").boundingBox();
  ok("Ponsel: tab Visual, grafik di atas, ruang scene ≥ 180 px, tanpa luapan", vis === "true" && over <= 0 && ctl.y - (hd.y + hd.height) >= 180, `celah ${Math.round(ctl.y - hd.y - hd.height)} px, luapan ${over}`);
  if (shots) await page.screenshot({ path: `${shots}/m4av-mobile.png` });
  const tg = await tags(page);
  ok("Ponsel: skala, baris jendela, dan tanggal terlihat", tg.includes("DD 0%") && tg.includes("30 h") && tg.includes("3 Des 2026"), tg.join(" | "));
  const ax = await axe(page);
  ok("axe ponsel tanpa pelanggaran", ax.length === 0, ax.join(", "));
  await ctx.close();
}

await browser.close();
const pass = results.filter(Boolean).length;
console.log(`\ncheck-m4av: ${pass}/${results.length} lulus`);
process.exit(pass === results.length ? 0 : 1);
