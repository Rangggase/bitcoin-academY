// Uji visual Modul 1 Expert (pengembangan saja): SIMULASI "jaringan jujur vs penyerang", double spend (balapan
// konfirmasi, blok rahasia, rilis, tx-bayar batal) dan selfish mining (rahasia/rilis/yatim, porsi vs rumus).
// Tidak ada kunci, jaringan (semua /api ditiru), atau siaran.
// Pakai: `npx.cmd vite preview` lalu `$env:PLAYWRIGHT_BROWSERS_PATH="0"; node tools/check-m1xv.mjs [folder]`
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";

const BASE = process.env.ACADEMY_URL ?? "http://127.0.0.1:4173/";
const HASH = "#/modul/m1/expert";
const shots = process.argv[2];
if (shots) mkdirSync(shots, { recursive: true });
const axeSrc = readFileSync(new URL("../node_modules/axe-core/axe.min.js", import.meta.url), "utf8");
const results = [];
const ok = (name, pass, detail = "") => { results.push(pass); console.log(`${pass ? "✔" : "✘"} ${name}${detail ? ` — ${detail}` : ""}`); };
const browser = await chromium.launch({ args: ["--enable-gpu", "--use-angle=d3d11", "--ignore-gpu-blocklist"] });
const t = (a) => Object.fromEntries(a.map((x) => [x, true]));
const PROGRESS = {
  "m1/pemula": { quizBest: 1, checklist: t(["c-chain", "c-hash", "c-keys", "c-sign", "c-tx"]), exercises: t(["e-hash", "e-blok", "e-tulis"]) },
  "m1/menengah": { quizBest: 1, checklist: t(["c-pow", "c-eks", "c-bits", "c-merkle", "c-rantai"]), exercises: t(["e-pow", "e-stat", "e-merkle", "e-rantai"]) },
  "m1/mahir": { quizBest: 1, checklist: t(["c-mempool", "c-reorg", "c-stale", "c-51", "c-retarget", "c-halving"]), exercises: t(["e-stale", "e-reorg", "e-51", "e-retarget", "e-halving"]) },
};
const axe = async (page) => { await page.evaluate(axeSrc); return page.evaluate(async () => (await window.axe.run(document, { resultTypes: ["violations"] })).violations.map((v) => `${v.id}(${v.impact})×${v.nodes.length}`)); };
const json = (body) => ({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
const init = (quality = "medium", motion = "normal") => `localStorage.setItem("bitcoin-academy:visual:v1", JSON.stringify({ quality: "${quality}", motion: "${motion}", bloom: true, grain: false, parallax: false }));
  localStorage.setItem("bitcoin-academy:progress:v1", ${JSON.stringify(JSON.stringify(PROGRESS))});`;
const mock = (page) => page.route("**/api/**", (r) => r.fulfill(r.request().url().includes("/api/config") ? json({ network: "signet", networks: { signet: { label: "Signet (BIP325)", address_hrp: "tb", has_explorer: true, faucets: [], explorer_base: null } } }) : { status: 404, body: "{}" }));
const ready = (page) => page.waitForFunction(() => document.querySelector("canvas.scene:not([hidden])")?.dataset.room === "lv-m1-expert", null, { timeout: 30000 });
const tags = (page) => page.locator(".lr-tag:not([hidden])").allTextContents();
const num = (s) => Number(s.replace(/\./g, "").replace(",", "."));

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
  await page.waitForTimeout(2500);
  const V = page.locator("#lr-visual"), D = page.locator("#lr-data");
  const status = () => V.locator("#m1xv-status").innerText();
  const t0 = await tags(page);
  ok("Awal: jaringan jujur 70% vs penyerang 30%, rantai utama, label SIMULASI", t0.includes("Jaringan jujur · 70% hashrate") && t0.includes("Penyerang · 30% hashrate") && t0.includes("Rantai utama") && /SIMULASI/.test(await V.innerText()), t0.join(" | "));
  const odds = await D.locator("#m1xv-odds tbody:not(.head-row) tr").allInnerTexts();
  ok("Tabel peluang z = 0..6; q = 30%, z = 2: whitepaper 44,6%, pasti (lebih panjang) 23,3%", odds.length === 7 && /^2\s+44,6%\s+43,2%\s+23,3%/.test(odds[2]), odds[2]);
  await V.locator("#m1xv-q").selectOption("0.1");
  const o10 = (await D.locator("#m1xv-odds tbody:not(.head-row) tr").allInnerTexts())[5];
  ok("q = 10%, z = 5: whitepaper 0,091% vs hitungan pasti 0,18% (rumus whitepaper meremehkan)", /^5\s+0,091%\s+0,18%/.test(o10), o10);
  await V.locator("#m1xv-q").selectOption("0.45");

  // Langkah sampai toko mengirim barang; cabang penyerang rahasia
  let delivered = false;
  for (let i = 0; i < 40 && !delivered; i++) { await V.locator("#m1xv-step").click(); delivered = (await D.locator("#m1xv-shop").innerText()).startsWith("barang terkirim"); }
  await page.waitForTimeout(1200);
  const t1 = await tags(page);
  ok("Toko mengirim barang setelah 2 konfirmasi (label dan zona Data)", delivered && t1.some((x) => /^Toko: barang dikirim|^Toko: barang terkirim/.test(x)), t1.join(" | "));
  const s1 = await status();
  if (!/MENANG/.test(s1) && (await D.locator("#m1xv-priv").innerText()) !== "0") ok("Cabang penyerang belum dirilis: label 'rahasia' + tx-balik", t1.some((x) => /^Penyerang: \d+ blok, \d+ rahasia · tx-balik$/.test(x)), t1.join(" | "));
  if (shots) await page.screenshot({ path: `${shots}/1440-m1xv-balapan.jpg`, type: "jpeg", quality: 75 });

  // Selesaikan balapan sampai penyerang menang (q = 45%, z = 2: peluang pasti 74%)
  let won = false;
  for (let i = 0; i < 30 && !won; i++) {
    if (!(await V.locator("#m1xv-finish").isDisabled())) await V.locator("#m1xv-finish").click();
    won = /MENANG/.test(await status());
    if (!won) await V.locator("#m1xv-next").click();
  }
  await page.waitForTimeout(1600);
  const t2 = await tags(page);
  const log = await D.locator("#m1xv-log").innerText();
  ok("Penyerang menang: rilis blok rahasia, reorg, tx-bayar BATAL setelah barang terkirim", won && (await D.locator("#m1xv-outcome").innerText()).startsWith("penyerang menang") && /tx-bayar batal/.test(log) && t2.includes("Toko: barang terkirim, tx-bayar BATAL") && t2.includes("Rantai utama (kini milik penyerang)") && t2.some((x) => /^Yatim · J\d+ \(jujur\)$/.test(x)), t2.join(" | "));
  ok("Batang: hashrate 45%, peluang 74,0%, teramati", t2.includes("hashrate 45,0%") && t2.includes("peluang 74,0%") && t2.some((x) => /^teramati /.test(x)), t2.filter((x) => /%$/.test(x)).join(" | "));
  if (shots) await page.screenshot({ path: `${shots}/1440-m1xv-menang.jpg`, type: "jpeg", quality: 75 });

  // Monte Carlo cepat vs hitungan pasti
  await V.locator("#m1xv-many").click();
  await V.locator("#m1xv-many").click();
  const mcTxt = await D.locator("#m1xv-mc").innerText();
  const m = mcTxt.match(/^([\d.]+) menang dari ([\d.]+) \(([\d,]+)%; ±([\d,]+)%/);
  const rate = m ? num(m[3]) : NaN, band = m ? num(m[4]) : NaN;
  ok("2.000 balapan cepat: tingkat berhasil dalam ±2 SE dari 74,0% (atau ±4 poin)", !!m && num(m[2]) === 2000 && Math.abs(rate - 74.0) <= Math.max(band, 4), mcTxt);

  // Mayoritas
  await V.locator("#m1xv-q").selectOption("0.55");
  const o55 = await D.locator("#m1xv-odds tbody:not(.head-row) tr").allInnerTexts();
  ok("q = 55% (mayoritas): semua z 100%", o55.every((r) => (r.match(/100,0%/g) ?? []).length === 3), o55[6]);

  // Jalankan/Hentikan
  await V.locator("#m1xv-q").selectOption("0.3");
  await V.locator("#m1xv-run").click();
  await page.waitForTimeout(2200);
  const pressed = await V.locator("#m1xv-run").getAttribute("aria-pressed");
  await V.locator("#m1xv-run").click();
  const pub = num(await D.locator("#m1xv-pub").innerText()), priv = num(await D.locator("#m1xv-priv").innerText());
  ok("Jalankan/Hentikan bekerja (blok bertambah)", pressed === "true" && (await V.locator("#m1xv-run").getAttribute("aria-pressed")) === "false" && pub + priv >= 2, `${pub} jujur, ${priv} penyerang`);

  const fps = await page.evaluate(() => new Promise((res) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else res(n / 2); }; requestAnimationFrame(f); }));
  ok("Frame per detik ≥ 30 di kualitas Sedang (mesin uji)", fps >= 30, `${Math.round(fps)} fps`);

  // Selfish mining
  await V.locator("#m1xv-mode").selectOption("selfish");
  await page.waitForTimeout(1500);
  const t3 = await tags(page);
  ok("Selfish: pool egois 35% (α), rumus 41,6%, ambang 25% (γ = 50%)", t3.includes("Pool egois · 35% hashrate") && t3.includes("rumus 41,6%") && t3.includes("hashrate = porsi adil 35,0%") && (await D.locator("#m1xv-formula").innerText()) === "41,60%" && (await D.locator("#m1xv-threshold").innerText()) === "α > 25,0%", t3.join(" | "));
  let sawSecret = false, sawOrphan = false;
  for (let i = 0; i < 60 && !(sawSecret && sawOrphan); i++) {
    await V.locator("#m1xv-step").click();
    const tx = await tags(page);
    sawSecret ||= tx.some((x) => /^Pool egois: \d+ blok, \d+ rahasia$/.test(x));
    sawOrphan ||= /yatim/.test(await D.locator("#m1xv-blocks").innerText());
  }
  ok("Selfish: blok rahasia pool terlihat berlabel, blok yatim tercatat", sawSecret && sawOrphan);
  if (shots) { await page.waitForTimeout(1200); await page.screenshot({ path: `${shots}/1440-m1xv-selfish.jpg`, type: "jpeg", quality: 75 }); }
  for (let i = 0; i < 5; i++) await V.locator("#m1xv-fast").click();
  const share = num((await D.locator("#m1xv-share").innerText()).replace("%", ""));
  ok("Selfish: setelah ±5.000 blok porsi pool mendekati rumus (±3 poin) dan di atas α", Math.abs(share - 41.6) <= 3 && share > 35, `${share}%`);
  await V.locator("#m1xv-gamma").selectOption("0");
  ok("γ = 0: ambang menjadi 1/3 dan simulasi diulang", (await D.locator("#m1xv-threshold").innerText()) === "α > 33,3%" && (await D.locator("#m1xv-pool").innerText()) === "0");
  await V.locator("#m1xv-q").selectOption("0.25");
  ok("α = 25% di bawah ambang (γ = 0): rumus memberi kurang dari porsi adil", /kurang dari porsi adilnya/.test(await D.locator("#m1xv-verdict").innerText()));
  await V.locator("#m1xv-gamma").selectOption("0.5");
  await V.locator("#m1xv-q").selectOption("0.35");
  for (let i = 0; i < 12; i++) await V.locator("#m1xv-step").click();
  const v1 = await axe(page);
  ok("axe desktop tanpa pelanggaran", v1.length === 0, v1.join(", "));
  ok("Tanpa galat konsol; tidak ada permintaan ke luar origin", errors.length === 0 && reqs.every((u) => u.startsWith(new URL(BASE).origin) || u.startsWith("data:") || u.startsWith("blob:")), errors.slice(0, 2).join(" | "));
  await ctx.close();
}

{
  // Gerakan dikurangi + mode 2D: semua fungsi tetap berjalan, ilustrasi SVG berlabel.
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  await mock(page);
  await page.addInitScript(init("off", "reduced"));
  await page.goto(BASE + HASH);
  await page.waitForSelector("#m1xv-step", { timeout: 20000 });
  for (let i = 0; i < 4; i++) await page.locator("#m1xv-step").click();
  const svg = page.locator("#lr-visual .lr-fallback svg");
  ok("Mode 2D: ilustrasi SVG berlabel, fungsi tetap berjalan", (await svg.count()) === 1 && /SIMULASI double spend/.test((await svg.getAttribute("aria-label")) ?? "") && /Balapan 1: jaringan jujur/.test(await page.locator("#m1xv-status").innerText()));
  await ctx.close();
}

{
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await mock(page);
  await page.addInitScript(init("low"));
  await page.goto(BASE + HASH);
  await ready(page);
  await page.getByRole("tab", { name: "Visual" }).click();
  for (let i = 0; i < 6; i++) await page.locator("#m1xv-step").click();
  await page.waitForTimeout(1500);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok("Ponsel 375 px: tanpa luapan horizontal", over === 0, `${over}px`);
  if (shots) await page.screenshot({ path: `${shots}/375-m1xv.jpg`, type: "jpeg", quality: 75 });
  const v = await axe(page);
  ok("axe ponsel tanpa pelanggaran", v.length === 0, v.join(", "));
  await ctx.close();
}

await browser.close();
const fail = results.filter((x) => !x).length;
console.log(`\n${results.length - fail}/${results.length} lulus`);
process.exit(fail ? 1 : 0);
