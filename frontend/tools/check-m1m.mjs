// Uji visual Modul 1 Menengah (pengembangan saja): mining sungguhan, odometer, cincin hash, pohon Merkle + bukti,
// invalidasi nonce saat transaksi diubah, FPS saat menambang, axe, ponsel, screenshot.
// Pakai: `npx.cmd vite preview` lalu `$env:PLAYWRIGHT_BROWSERS_PATH="0"; node tools/check-m1m.mjs [folder]`
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";

const BASE = process.env.ACADEMY_URL ?? "http://127.0.0.1:4173/";
const shots = process.argv[2];
if (shots) mkdirSync(shots, { recursive: true });
const axeSrc = readFileSync(new URL("../node_modules/axe-core/axe.min.js", import.meta.url), "utf8");
const results = [];
const ok = (name, pass, detail = "") => { results.push(pass); console.log(`${pass ? "✔" : "✘"} ${name}${detail ? ` — ${detail}` : ""}`); };
const browser = await chromium.launch({ args: ["--enable-gpu", "--use-angle=d3d11", "--ignore-gpu-blocklist"] });
// Progres: Modul 1 Pemula selesai agar Menengah terbuka.
const unlock = () => {
  const t = (a) => Object.fromEntries(a.map((x) => [x, true]));
  localStorage.setItem("bitcoin-academy:progress:v1", JSON.stringify({ "m1/pemula": { quizBest: 1, checklist: t(["c-chain", "c-hash", "c-keys", "c-sign", "c-tx"]), exercises: t(["e-hash", "e-blok", "e-tulis"]) } }));
  localStorage.setItem("bitcoin-academy:visual:v1", JSON.stringify({ quality: "medium", motion: "normal", bloom: true, grain: false, parallax: false }));
};
const axe = async (page) => { await page.evaluate(axeSrc); return page.evaluate(async () => (await window.axe.run(document, { resultTypes: ["violations"] })).violations.map((v) => `${v.id}(${v.impact})×${v.nodes.length}`)); };

{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.addInitScript(unlock);
  await page.goto(BASE + "#/modul/m1/menengah");
  await page.waitForFunction(() => document.querySelector("canvas.scene:not([hidden])")?.dataset.room === "lv-m1-menengah", null, { timeout: 30000 });
  await page.waitForTimeout(2000);
  ok("Ruang Modul 1 Menengah terbuka di canvas bersama", true);

  // Mining 8 bit: harus cepat dan hash diawali "00"
  await page.selectOption("#m1m-bits", "8");
  await page.locator("#lr-visual").getByRole("button", { name: "Mulai menambang" }).click();
  await page.waitForFunction(() => /Ditemukan/.test(document.querySelector("#lr-visual .lr-status")?.textContent ?? ""), null, { timeout: 15000 });
  const hash8 = await page.locator("#lr-data code.hex").nth(2).textContent();
  ok("Mining 8 bit: nonce ditemukan, hash diawali 00 dan berstatus memenuhi target", /^00/.test(hash8 ?? "") && (await page.locator("#lr-data .st-ok").count()) === 1, hash8 ?? "");

  // Mining 16 bit: FPS saat menambang + odometer bergerak
  await page.selectOption("#m1m-bits", "16");
  await page.locator("#lr-visual").getByRole("button", { name: "Mulai menambang" }).click();
  await page.waitForTimeout(300);
  const during = await page.evaluate(() => new Promise((res) => {
    const seen = new Set(); let n = 0; const t0 = performance.now();
    const f = (t) => { n++; seen.add(document.querySelector(".odometer")?.getAttribute("aria-label")); if (t - t0 < 1500) requestAnimationFrame(f); else res({ fps: Math.round((n * 1000) / (t - t0)), distinct: seen.size }); };
    requestAnimationFrame(f);
  }));
  if (shots) await page.screenshot({ path: `${shots}/1440-m1m-menambang.jpg`, type: "jpeg", quality: 75 });
  ok("Saat menambang 16 bit: FPS tetap ≥ 30 dan odometer nonce bergerak", during.fps >= 30 && during.distinct > 5, `${during.fps} FPS, ${during.distinct} nilai nonce terlihat`);
  await page.waitForFunction(() => /Ditemukan/.test(document.querySelector("#lr-visual .lr-status")?.textContent ?? ""), null, { timeout: 60000 });
  const stat = await page.locator("#lr-visual .lr-status").first().textContent();
  ok("Mining 16 bit selesai dan menyebut jumlah percobaan", /Ditemukan setelah [\d.]+ percobaan/.test(stat ?? ""), stat ?? "");
  await page.waitForTimeout(600);
  if (shots) await page.screenshot({ path: `${shots}/1440-m1m-ditemukan.jpg`, type: "jpeg", quality: 75 });
  const v1 = await axe(page);
  ok("axe (mode mining) tanpa pelanggaran", v1.length === 0, v1.join(", "));

  // Merkle: bukti tx3 pada 5 transaksi = 3 hash saudara, cocok dengan akar
  await page.locator("#lr-visual").getByRole("button", { name: "Pohon Merkle" }).click();
  await page.locator("#lr-visual").getByRole("button", { name: "tx3", exact: true }).click();
  await page.waitForTimeout(1800);
  const mstat = await page.locator("#lr-visual .lr-status").nth(1).textContent();
  ok("Bukti Merkle tx3 (5 transaksi): 3 hash saudara, cocok dengan akar", /3 hash saudara/.test(mstat ?? "") && /cocok dengan akar ✔/.test(mstat ?? ""), mstat ?? "");
  const tags = await page.locator(".lr-tag.lr-field:not([hidden])").count();
  ok("Label daun tx0–tx4 mengikuti pohon 3D", tags === 5, `${tags} label`);
  if (shots) await page.screenshot({ path: `${shots}/1440-m1m-merkle.jpg`, type: "jpeg", quality: 75 });

  // Ubah transaksi → akar berubah → nonce lama tidak berlaku
  await page.locator("#m1m-tx").fill("Carol → Dave 100");
  await page.waitForTimeout(300);
  await page.locator("#lr-visual").getByRole("button", { name: "Mining" }).click();
  await page.waitForTimeout(300);
  const inval = await page.locator("#lr-visual .lr-status").first().textContent();
  ok("Ubah transaksi → nonce yang ditemukan tidak lagi memenuhi target", /tidak lagi menghasilkan hash yang memenuhi target/.test(inval ?? "") && (await page.locator("#lr-data .st-danger").count()) === 1, inval ?? "");

  // Tambah sampai 8 dan kurangi sampai 1
  await page.locator("#lr-visual").getByRole("button", { name: "Pohon Merkle" }).click();
  for (let i = 0; i < 3; i++) await page.locator("#lr-visual").getByRole("button", { name: "+ Transaksi" }).click();
  const s8 = await page.locator("#lr-visual .lr-status").nth(1).textContent();
  for (let i = 0; i < 7; i++) await page.locator("#lr-visual").getByRole("button", { name: "− Transaksi" }).click();
  const s1 = await page.locator("#lr-visual .lr-status").nth(1).textContent();
  ok("8 transaksi → 3 hash bukti; 1 transaksi → 0 (daun = akar)", /3 hash saudara/.test(s8 ?? "") && /0 hash saudara/.test(s1 ?? "") && /cocok/.test(s1 ?? ""), `${s8} | ${s1}`);
  const v2 = await axe(page);
  ok("axe (mode Merkle) tanpa pelanggaran", v2.length === 0, v2.join(", "));
  ok("Tanpa galat konsol/CSP", errors.length === 0, errors.slice(0, 3).join(" | "));
  await ctx.close();
}
{
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.addInitScript(unlock);
  await page.goto(BASE + "#/modul/m1/menengah");
  await page.waitForTimeout(3500);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok("Ponsel: tanpa luapan horizontal", over === 0, `${over}px`);
  if (shots) await page.screenshot({ path: `${shots}/375-m1m-visual.jpg`, type: "jpeg", quality: 75 });
  const v = await axe(page);
  ok("Ponsel: axe tanpa pelanggaran", v.length === 0, v.join(", "));
  await ctx.close();
}
await browser.close();
const fail = results.filter((x) => !x).length;
console.log(`\n${results.length - fail}/${results.length} lulus`);
process.exit(fail ? 1 : 0);
