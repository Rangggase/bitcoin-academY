// Uji visual Modul 2 Menengah (pengembangan saja): pohon BIP32 yang tumbuh, sinkron dengan penjelajah di Materi,
// kunci privat/mnemonic tidak di DOM sebelum Tampilkan, label, axe, ponsel, screenshot.
// Pakai: `npx.cmd vite preview` lalu `$env:PLAYWRIGHT_BROWSERS_PATH="0"; node tools/check-m2m.mjs [folder]`
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";

const BASE = process.env.ACADEMY_URL ?? "http://127.0.0.1:4173/";
const shots = process.argv[2];
if (shots) mkdirSync(shots, { recursive: true });
const axeSrc = readFileSync(new URL("../node_modules/axe-core/axe.min.js", import.meta.url), "utf8");
const results = [];
const ok = (name, pass, detail = "") => { results.push(pass); console.log(`${pass ? "✔" : "✘"} ${name}${detail ? ` — ${detail}` : ""}`); };
const browser = await chromium.launch({ args: ["--enable-gpu", "--use-angle=d3d11", "--ignore-gpu-blocklist"] });
const unlock = () => {
  const t = (a) => Object.fromEntries(a.map((x) => [x, true]));
  localStorage.setItem("bitcoin-academy:progress:v1", JSON.stringify({ "m2/pemula": { quizBest: 1, checklist: t(["c-alur", "c-cs", "c-rand", "c-pass", "c-tb"]), exercises: t(["e-buat", "e-nol", "e-salah", "e-pass"]) } }));
  localStorage.setItem("bitcoin-academy:visual:v1", JSON.stringify({ quality: "medium", motion: "normal", bloom: true, grain: false, parallax: false }));
};
const axe = async (page) => { await page.evaluate(axeSrc); return page.evaluate(async () => (await window.axe.run(document, { resultTypes: ["violations"] })).violations.map((v) => `${v.id}(${v.impact})×${v.nodes.length}`)); };
const WIF = /\bc[1-9A-HJ-NP-Za-km-z]{51}\b/; // WIF testnet terkompresi

{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.addInitScript(unlock);
  await page.goto(BASE + "#/modul/m2/menengah");
  await page.waitForFunction(() => document.querySelector("canvas.scene:not([hidden])")?.dataset.room === "lv-m2-menengah", null, { timeout: 30000 });
  await page.waitForTimeout(2000);
  const purposeTags = await page.locator(".lr-tag:not([hidden])").allTextContents();
  ok("Pohon tampil sebelum ada seed: 4 cabang purpose berlabel", ["44'", "49'", "84'", "86'"].every((p) => purposeTags.some((t) => t.startsWith(p))), purposeTags.slice(0, 6).join(" | "));

  const V = page.locator("#lr-visual");
  await V.getByRole("button", { name: "Pakai mnemonic contoh publik" }).click();
  await page.waitForTimeout(1500);
  const addrData = await page.locator("#lr-data code.hex").first().textContent();
  const addrMateri = await page.locator("#lr-materi table.grid code.hex").first().textContent().catch(() => "");
  ok("Satu seed untuk Visual, Data, dan penjelajah di Materi (alamat /0 sama)", !!addrData && addrData === addrMateri && addrData.startsWith("tb1q"), `${addrData} = ${addrMateri}`);
  const html0 = await page.content();
  ok("Mnemonic dan WIF tidak ada di DOM sebelum Tampilkan", !html0.includes("abandon abandon") && !WIF.test(await page.evaluate(() => document.body.innerText)));
  if (shots) await page.screenshot({ path: `${shots}/1440-m2m-bip84.jpg`, type: "jpeg", quality: 75 });

  await V.getByRole("button", { name: "86'" }).click();
  await page.waitForTimeout(1800);
  const pathTxt = await page.locator("#lr-visual .lr-status").textContent();
  const addr86 = await page.locator("#lr-data code.hex").first().textContent();
  const explorerPurpose = await page.locator("#hd-purpose").inputValue();
  const addr86Materi = await page.locator("#lr-materi table.grid code.hex").first().textContent().catch(() => "");
  ok("Pilih 86' di 3D → jalur m/86'/1'/0'/0/0, alamat Taproot tb1p, penjelajah di Materi ikut berubah", /m\/86'\/1'\/0'\/0\/0/.test(pathTxt ?? "") && addr86?.startsWith("tb1p") && explorerPurpose === "86" && addr86Materi === addr86, `${pathTxt} · ${addr86}`);

  await V.getByRole("button", { name: "Akun 1'" }).click();
  await V.getByRole("button", { name: "Kembalian (1)" }).click();
  await V.getByRole("button", { name: "/3" }).click();
  await page.waitForTimeout(1800);
  const p2 = await page.locator("#lr-visual .lr-status").textContent();
  ok("Akun 1', rantai kembalian, alamat /3 → m/86'/1'/1'/1/3", /m\/86'\/1'\/1'\/1\/3/.test(p2 ?? ""), p2 ?? "");
  if (shots) await page.screenshot({ path: `${shots}/1440-m2m-bip86-akun1.jpg`, type: "jpeg", quality: 75 });

  // Ubah dari penjelajah di Materi → visual ikut
  await page.locator("#hd-purpose").selectOption("49");
  await page.waitForTimeout(1500);
  const p3 = await page.locator("#lr-visual .lr-status").textContent();
  ok("Ubah skema di penjelajah Materi (49) → visual 3D dan zona Data ikut", /m\/49'/.test(p3 ?? "") && (await page.locator("#lr-data code.hex").first().textContent())?.startsWith("2"), p3 ?? "");

  // Rahasia hanya setelah Tampilkan
  await page.locator("#lr-data .secret-field").first().locator("button").click();
  const wifShown = WIF.test(await page.locator("#lr-data").innerText());
  await page.locator("#lr-data .secret-field").first().locator("button").click();
  const wifAfter = WIF.test(await page.evaluate(() => document.body.innerText));
  ok("WIF tampil hanya setelah Tampilkan dan hilang lagi setelah Sembunyikan", wifShown && !wifAfter);
  const v1 = await axe(page);
  ok("axe tanpa pelanggaran", v1.length === 0, v1.join(", "));
  ok("Tanpa galat konsol/CSP", errors.length === 0, errors.slice(0, 3).join(" | "));
  await ctx.close();
}
{
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.addInitScript(unlock);
  await page.goto(BASE + "#/modul/m2/menengah");
  await page.waitForTimeout(3500);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok("Ponsel: tanpa luapan horizontal", over === 0, `${over}px`);
  if (shots) await page.screenshot({ path: `${shots}/375-m2m-visual.jpg`, type: "jpeg", quality: 75 });
  const v = await axe(page);
  ok("Ponsel: axe tanpa pelanggaran", v.length === 0, v.join(", "));
  await ctx.close();
}
await browser.close();
const fail = results.filter((x) => !x).length;
console.log(`\n${results.length - fail}/${results.length} lulus`);
process.exit(fail ? 1 : 0);
