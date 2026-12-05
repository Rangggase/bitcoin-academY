// Uji visual Modul 1 Mahir (pengembangan saja): SIMULASI enam node, mempool per node, propagasi, fork, reorg, dan
// mode halving (aturan konsensus nyata). Tidak ada kunci, jaringan (semua /api ditiru), atau siaran.
// Pakai: `npx.cmd vite preview` lalu `$env:PLAYWRIGHT_BROWSERS_PATH="0"; node tools/check-m1max.mjs [folder]`
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";

const BASE = process.env.ACADEMY_URL ?? "http://127.0.0.1:4173/";
const HASH = "#/modul/m1/mahir";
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
};
const axe = async (page) => { await page.evaluate(axeSrc); return page.evaluate(async () => (await window.axe.run(document, { resultTypes: ["violations"] })).violations.map((v) => `${v.id}(${v.impact})×${v.nodes.length}`)); };
const json = (body) => ({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
const init = (quality = "medium", motion = "normal") => `localStorage.setItem("bitcoin-academy:visual:v1", JSON.stringify({ quality: "${quality}", motion: "${motion}", bloom: true, grain: false, parallax: false }));
  localStorage.setItem("bitcoin-academy:progress:v1", ${JSON.stringify(JSON.stringify(PROGRESS))});`;
const mock = (page) => page.route("**/api/**", (r) => r.fulfill(r.request().url().includes("/api/config") ? json({ network: "signet", networks: { signet: { label: "Signet (BIP325)", address_hrp: "tb", has_explorer: true, faucets: [], explorer_base: null } } }) : { status: 404, body: "{}" }));
const ready = (page) => page.waitForFunction(() => document.querySelector("canvas.scene:not([hidden])")?.dataset.room === "lv-m1-mahir", null, { timeout: 30000 });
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
  const status = () => V.locator("#m1ma-status").innerText();
  const t0 = await tags(page);
  ok("Awal: enam node berlabel, label SIMULASI", ["Penambang A · G", "Penambang B · G", "Node Anda · G", "Node 1 · G", "Node 2 · G", "Node 3 · G"].every((x) => t0.includes(x)) && /SIMULASI/.test(await V.innerText()), t0.join(" | "));
  ok("Zona Data: tabel node dan pohon blok", (await D.locator("#m1ma-nodes tbody:not(.head-row) tr").count()) === 6 && (await D.locator("#m1ma-blocks tbody:not(.head-row) tr").count()) === 1);
  if (shots) await page.screenshot({ path: `${shots}/1440-m1max-awal.jpg`, type: "jpeg", quality: 75 });

  // Fork dengan jeda panjang: jaringan terbelah, lalu satu cabang menang.
  await V.locator("#m1ma-delay").selectOption("4");
  await V.locator("#m1ma-fork").click();
  await page.waitForTimeout(300);
  let s = await status();
  const bt = await D.locator("#m1ma-blocks").innerText();
  ok("Skenario fork: A1 dan B1 ditambang; B1 'belum sampai' ke Node Anda (bukan stale)", bt.includes("A1") && /B1\s+1\s+belum sampai/.test(bt), bt.replace(/\s+/g, " ").slice(0, 160));
  for (let i = 0; i < 5; i++) await V.locator("#m1ma-step").click();
  s = await status();
  const split = /Jaringan terbelah/.test(s);
  ok("Setelah blok menyebar: jaringan terbelah, Node Anda di A1 (lebih dulu diterima)", split && /Node Anda[^;]* di A1/.test(s), s);
  await page.waitForTimeout(800);
  const t1 = await tags(page);
  ok("Label: node di sisi B bertanda beda ujung (merah)", (await page.locator(".lr-tag.bad:not([hidden])").count()) >= 2, t1.join(" | "));
  if (shots) await page.screenshot({ path: `${shots}/1440-m1max-fork.jpg`, type: "jpeg", quality: 75 });

  // Langkah sampai reorg terjadi di Node Anda (atau semua sepakat di A).
  let reorged = false;
  for (let i = 0; i < 200 && !reorged; i++) {
    await V.locator("#m1ma-step").click();
    const log = await D.locator("#m1ma-log").innerText();
    reorged = /Node Anda: lepas/.test(log);
    if (!reorged && /Semua node sepakat/.test(await status()) && !(await D.locator("#m1ma-log").innerText()).includes("Belum")) break;
  }
  const log = await D.locator("#m1ma-log").innerText();
  ok("Reorg tercatat dengan blok dilepas, disambung, dan coinbase hilang", /lepas .+, sambung .+Coinbase hilang/.test(log), log.split("\n")[0]);
  const stale = await D.locator("#m1ma-stale").innerText();
  ok("Ringkasan menghitung blok stale", /^[1-9]/.test(stale), stale);
  await page.waitForTimeout(500);
  if (reorged) {
    const t2 = await tags(page);
    ok("Label reorg di Node Anda dan blok stale", t2.some((x) => /^Reorg: .* dilepas/.test(x)) || t2.some((x) => / · stale$/.test(x)), t2.join(" | "));
  }
  if (shots) await page.screenshot({ path: `${shots}/1440-m1max-reorg.jpg`, type: "jpeg", quality: 75 });

  // Jalankan otomatis lalu hentikan.
  await V.locator("#m1ma-run").click();
  await page.waitForTimeout(3000);
  const pressed = await V.locator("#m1ma-run").getAttribute("aria-pressed");
  await V.locator("#m1ma-run").click();
  const mined = Number((await D.locator("#m1ma-mined").innerText()).replace(/\./g, ""));
  ok("Jalankan/Hentikan bekerja dan blok bertambah", pressed === "true" && (await V.locator("#m1ma-run").getAttribute("aria-pressed")) === "false" && mined >= 3, `${mined} blok`);

  // Klik node di canvas
  const fps = await page.evaluate(() => new Promise((res) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else res(n / 2); }; requestAnimationFrame(f); }));
  ok("Frame per detik ≥ 30 di kualitas Sedang (mesin uji)", fps >= 30, `${Math.round(fps)} fps`);

  // Mode halving
  await V.locator("#m1ma-mode").selectOption("halving");
  await page.waitForTimeout(2200);
  const th = await tags(page);
  ok("Halving: batang 50/25/12,5 BTC, penanda blok 840.000 = 3,125 BTC", ["50 BTC", "25 BTC", "12,5 BTC"].every((x) => th.includes(x)) && th.includes("Blok 840.000 · 3,125 BTC/blok") && /Aturan konsensus nyata/i.test(await V.innerText()) && th.includes("1,5625 BTC"), th.join(" | "));
  await V.locator("#m1ma-height").fill("1050000");
  await page.waitForTimeout(400);
  ok("Halving: blok 1.050.000 → 1,5625 BTC; tanggal masa depan ditulis perkiraan", (await D.locator("#m1ma-subsidy").innerText()).startsWith("1,5625 BTC") && /perkiraan saja/.test(await D.locator("#m1ma-eras").innerText()));
  await V.locator("#m1ma-height").fill("2099999");
  ok("Halving: pasokan sampai blok 2.099.999 = 20.979.492,1875 BTC", (await D.locator("#m1ma-issued").innerText()).startsWith("20.979.492,1875 BTC"), await D.locator("#m1ma-issued").innerText());
  await V.locator("#m1ma-height").fill("-1");
  ok("Halving: tinggi tidak sah ditolak dengan pesan", /harus bilangan bulat/.test(await V.locator("#m1ma-status").innerText()));
  await V.locator("#m1ma-height").fill("840000");
  await page.waitForTimeout(1800);
  if (shots) await page.screenshot({ path: `${shots}/1440-m1max-halving.jpg`, type: "jpeg", quality: 75 });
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
  await page.waitForSelector("#m1ma-fork", { timeout: 20000 });
  await page.locator("#m1ma-fork").click();
  for (let i = 0; i < 3; i++) await page.locator("#m1ma-step").click();
  const svg = page.locator("#lr-visual .lr-fallback svg");
  ok("Mode 2D: ilustrasi SVG dengan deskripsi, fungsi tetap berjalan", (await svg.count()) === 1 && /SIMULASI: enam node/.test((await svg.getAttribute("aria-label")) ?? "") && /terbelah/.test(await page.locator("#m1ma-status").innerText()));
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
  await page.locator("#m1ma-fork").click();
  for (let i = 0; i < 4; i++) await page.locator("#m1ma-step").click();
  await page.waitForTimeout(1500);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok("Ponsel 375 px: tanpa luapan horizontal", over === 0, `${over}px`);
  if (shots) await page.screenshot({ path: `${shots}/375-m1max.jpg`, type: "jpeg", quality: 75 });
  const v = await axe(page);
  ok("axe ponsel tanpa pelanggaran", v.length === 0, v.join(", "));
  await ctx.close();
}

await browser.close();
const fail = results.filter((x) => !x).length;
console.log(`\n${results.length - fail}/${results.length} lulus`);
process.exit(fail ? 1 : 0);
