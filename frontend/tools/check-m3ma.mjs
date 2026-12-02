// Uji visual Modul 3 Mahir (pengembangan saja): SIMULASI mempool → blok, konfirmasi menumpuk, RBF, dan CPFP.
// Tidak ada kunci, jaringan (semua /api ditiru), atau siaran. Pakai: `npx.cmd vite preview` lalu
// `$env:PLAYWRIGHT_BROWSERS_PATH="0"; node tools/check-m3ma.mjs [folder]`
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";

const BASE = process.env.ACADEMY_URL ?? "http://127.0.0.1:4173/";
const HASH = "#/modul/m3/mahir";
const shots = process.argv[2];
if (shots) mkdirSync(shots, { recursive: true });
const axeSrc = readFileSync(new URL("../node_modules/axe-core/axe.min.js", import.meta.url), "utf8");
const results = [];
const ok = (name, pass, detail = "") => { results.push(pass); console.log(`${pass ? "✔" : "✘"} ${name}${detail ? ` — ${detail}` : ""}`); };
const browser = await chromium.launch({ args: ["--enable-gpu", "--use-angle=d3d11", "--ignore-gpu-blocklist"] });
const axe = async (page) => { await page.evaluate(axeSrc); return page.evaluate(async () => (await window.axe.run(document, { resultTypes: ["violations"] })).violations.map((v) => `${v.id}(${v.impact})×${v.nodes.length}`)); };
const json = (body) => ({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
const t = (a) => Object.fromEntries(a.map((x) => [x, true]));
export const PROGRESS = {
  "m3/pemula": { quizBest: 1, checklist: t(["c-utxo", "c-saldo", "c-fee", "c-conf", "c-net", "c-faucet"]), exercises: t(["e-utxo", "e-bandingkan", "e-salah", "e-faucet"]) },
  "m3/menengah": { quizBest: 1, checklist: t(["c-field", "c-txid", "c-fee", "c-change", "c-sighash", "c-siar"]), exercises: t(["e-decode", "e-susun", "e-salah", "e-vsize", "e-nyata"]) },
};
const init = (quality = "medium", motion = "normal") => `localStorage.setItem("bitcoin-academy:visual:v1", JSON.stringify({ quality: "${quality}", motion: "${motion}", bloom: true, grain: false, parallax: false }));
  localStorage.setItem("bitcoin-academy:progress:v1", ${JSON.stringify(JSON.stringify(PROGRESS))});`;
const mock = (page) => page.route("**/api/**", (r) => r.fulfill(r.request().url().includes("/api/config") ? json({ network: "signet", networks: { signet: { label: "Signet (BIP325)", address_hrp: "tb", has_explorer: true, faucets: [], explorer_base: null } } }) : { status: 404, body: "{}" }));
const ready = (page) => page.waitForFunction(() => document.querySelector("canvas.scene:not([hidden])")?.dataset.room === "lv-m3-mahir", null, { timeout: 30000 });
const tags = (page) => page.locator(".lr-tag:not([hidden])").allTextContents();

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
  const status = () => V.locator("#m3ma-status").innerText();
  const state = () => D.locator("#m3ma-state").innerText();
  const t0 = await tags(page);
  ok("Awal: sumbu fee rate, batas blok proyeksi, label SIMULASI", ["1 sat/vB", "10 sat/vB", "100 sat/vB"].every((x) => t0.includes(x)) && t0.some((x) => /^Blok \+1 ≥/.test(x)) && /SIMULASI/.test(await V.innerText()), t0.join(" | "));
  const rows = await D.locator("#m3ma-proj tbody tr").count();
  ok("Zona Data: tabel blok proyeksi dan catatan skala SIMULASI", rows >= 2 && /skala simulasi/i.test(await D.innerText()), `${rows} blok`);
  if (shots) await page.screenshot({ path: `${shots}/1440-m3ma-awal.jpg`, type: "jpeg", quality: 75 });

  // Fee rendah saat sibuk, tanpa sinyal RBF
  await V.locator("#m3ma-traffic").selectOption("sibuk");
  for (let i = 0; i < 2; i++) await V.locator("#m3ma-mine").click();
  await V.locator("#m3ma-rate").fill("1");
  await V.locator("#m3ma-signal").uncheck();
  await V.locator("#m3ma-send").click();
  await page.waitForTimeout(800);
  const s1 = await state();
  ok("Fee 1 sat/vB saat sibuk: transaksi Anda tertinggal (bukan blok +1)", (await tags(page)).includes("Transaksi Anda · 1 sat/vB") && !s1.includes("+1") && s1.startsWith("mempool"), s1);
  await V.locator("#m3ma-mine").click();
  await page.waitForTimeout(600);
  ok("Setelah satu blok ditambang, masih menunggu (0 konfirmasi)", (await state()).startsWith("mempool"));
  await V.locator("#m3ma-full").uncheck();
  await V.locator("#m3ma-rbf-rate").fill("60");
  await V.locator("#m3ma-rbf").click();
  await page.waitForTimeout(400);
  ok("RBF tanpa sinyal di node tanpa full-RBF: ditolak (aturan sinyal ✘)", (await status()).startsWith("RBF ditolak") && /✘ Transaksi asli harus memberi sinyal RBF/.test(await D.locator("#m3ma-rbf-data").innerText()));
  await V.locator("#m3ma-full").check();
  await V.locator("#m3ma-rbf-rate").fill("1.05");
  await V.locator("#m3ma-rbf").click();
  await page.waitForTimeout(400);
  ok("RBF naik terlalu kecil: ditolak karena bandwidth (incremental relay)", /✘ Tambahan fee harus membayar bandwidth/.test(await D.locator("#m3ma-rbf-data").innerText()), await status());
  await V.locator("#m3ma-rbf-rate").fill("60");
  await V.locator("#m3ma-rbf").click();
  await page.waitForTimeout(900);
  const tR = await tags(page);
  ok("RBF 60 sat/vB dengan full-RBF: diterima, yang lama memudar merah, pengganti masuk blok +1", tR.includes("Diganti (RBF)") && tR.some((x) => x.startsWith("Transaksi Anda · 60")) && (await state()).includes("+1"), tR.join(" | "));
  if (shots) await page.screenshot({ path: `${shots}/1440-m3ma-rbf.jpg`, type: "jpeg", quality: 75 });

  // CPFP
  await V.locator("#m3ma-reset").click();
  for (let i = 0; i < 2; i++) await V.locator("#m3ma-mine").click();
  await V.locator("#m3ma-rate").fill("1");
  await V.locator("#m3ma-send").click();
  await V.locator("#m3ma-cpfp-rate").fill("80");
  await V.locator("#m3ma-cpfp").click();
  await page.waitForTimeout(1000);
  const tC = await tags(page);
  const cd = await D.locator("#m3ma-cpfp-data").innerText();
  ok("CPFP: anak terhubung, paket naik ke ±80 sat/vB, rumus fee anak di Data", tC.some((x) => x.startsWith("Anak (CPFP)")) && tC.some((x) => x.startsWith("Paket Anda · 80")) && cd.includes("⌈80 × (141 + 110)⌉ − 141 = 19.939 sat") && (await state()).includes("+1"), `${tC.join(" | ")} · ${cd.split("\n")[1]}`);
  if (shots) await page.screenshot({ path: `${shots}/1440-m3ma-cpfp.jpg`, type: "jpeg", quality: 75 });
  await V.locator("#m3ma-mine").click();
  await page.waitForTimeout(2200);
  const tM = await tags(page);
  ok("Ditambang: induk + anak masuk blok yang sama; 1 konfirmasi", (await state()) === "terkonfirmasi · 1 konfirmasi" && tM.includes("1 konfirmasi") && tM.some((x) => /^Blok .* · transaksi Anda$/.test(x)), tM.join(" | "));
  for (let i = 0; i < 5; i++) { await V.locator("#m3ma-mine").click(); await page.waitForTimeout(250); }
  await page.waitForTimeout(2000);
  const t6 = await tags(page);
  ok("Lima blok lagi menumpuk di atasnya: 6 konfirmasi", t6.includes("6 konfirmasi") && t6.some((x) => /transaksi Anda$/.test(x)) && /6 atau lebih/.test(await status()), t6.join(" | "));
  if (shots) await page.screenshot({ path: `${shots}/1440-m3ma-konfirmasi.jpg`, type: "jpeg", quality: 75 });
  ok("Rantai di Data menandai blok transaksi Anda", /transaksi Anda/.test(await D.locator("#m3ma-chain").innerText()));
  // Tambang otomatis berhenti sendiri setelah 6 konfirmasi pada perjalanan baru
  await V.locator("#m3ma-rate").fill("150");
  await V.locator("#m3ma-send").click();
  await V.locator("#m3ma-auto").click();
  await page.waitForTimeout(12500);
  ok("Tambang otomatis: berjalan sampai 6 konfirmasi lalu berhenti", (await state()).startsWith("terkonfirmasi · 6") && (await V.locator("#m3ma-auto").innerText()) === "Tambang otomatis", await state());
  const v = await axe(page);
  ok("axe tanpa pelanggaran", v.length === 0, v.join(", "));
  ok("Tidak ada permintaan ke luar", reqs.every((u) => u.startsWith(BASE) || u.startsWith("data:") || u.startsWith("blob:")));
  ok("Tanpa galat konsol/CSP", errors.length === 0, errors.slice(0, 3).join(" | "));
  await ctx.close();
}
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await mock(page);
  await page.addInitScript(init("medium", "reduced"));
  await page.goto(BASE + HASH);
  await ready(page);
  await page.waitForTimeout(1500);
  await page.locator("#m3ma-rate").fill("150");
  await page.locator("#m3ma-send").click();
  await page.locator("#m3ma-mine").click();
  await page.waitForTimeout(500);
  const tg = await tags(page);
  ok("Gerakan dikurangi: blok dan konfirmasi langsung tampil", tg.includes("1 konfirmasi"), tg.join(" | "));
  await ctx.close();
}
{
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await mock(page);
  await page.addInitScript(init());
  await page.goto(BASE + HASH);
  await page.waitForTimeout(4000);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok("Ponsel: tanpa luapan horizontal", over === 0, `${over}px`);
  if (shots) await page.screenshot({ path: `${shots}/375-m3ma.jpg`, type: "jpeg", quality: 75 });
  const v = await axe(page);
  ok("Ponsel: axe tanpa pelanggaran", v.length === 0, v.join(", "));
  await ctx.close();
}
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await mock(page);
  await page.addInitScript(init("off"));
  await page.goto(BASE + HASH);
  await page.waitForTimeout(2000);
  const label = await page.locator("#lr-visual .fallback-svg").getAttribute("aria-label");
  ok("Mode 2D: ilustrasi SIMULASI mempool dengan blok proyeksi", !!label && /SIMULASI mempool: \d+ transaksi menunggu dalam \d+ blok proyeksi/.test(label), label ?? "");
  if (shots) await page.screenshot({ path: `${shots}/1440-m3ma-2d.jpg`, type: "jpeg", quality: 75 });
  await ctx.close();
}
await browser.close();
const pass = results.filter(Boolean).length;
console.log(`\n${pass}/${results.length} lulus`);
process.exit(pass === results.length ? 0 : 1);
