// Uji browser Modul 1 Mahir (pengembangan saja): kunci level, simulasi propagasi, fork/reorg langkah demi langkah,
// kalkulator serangan + Monte Carlo, retarget dengan vektor Bitcoin Core, halving, axe, ponsel, screenshot.
// Pakai: `npx.cmd vite preview` lalu `$env:PLAYWRIGHT_BROWSERS_PATH="0"; node tools/check-m1ma.mjs [folder]`
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";

const BASE = process.env.ACADEMY_URL ?? "http://127.0.0.1:4173/";
const shots = process.argv[2];
if (shots) mkdirSync(shots, { recursive: true });
const axeSrc = readFileSync(new URL("../node_modules/axe-core/axe.min.js", import.meta.url), "utf8");
const results = [];
const ok = (name, pass, detail = "") => { results.push(pass); console.log(`${pass ? "✔" : "✘"} ${name}${detail ? ` — ${detail}` : ""}`); };
const browser = await chromium.launch({ args: ["--enable-gpu", "--use-angle=d3d11", "--ignore-gpu-blocklist"] });
export const PROGRESS = (() => {
  const t = (a) => Object.fromEntries(a.map((x) => [x, true]));
  return {
    "m1/pemula": { quizBest: 1, checklist: t(["c-chain", "c-hash", "c-keys", "c-sign", "c-tx"]), exercises: t(["e-hash", "e-blok", "e-tulis"]) },
    "m1/menengah": { quizBest: 1, checklist: t(["c-pow", "c-eks", "c-bits", "c-merkle", "c-rantai"]), exercises: t(["e-pow", "e-stat", "e-merkle", "e-rantai"]) },
  };
})();
const init = (progress) => {
  localStorage.setItem("bitcoin-academy:progress:v1", JSON.stringify(progress));
  localStorage.setItem("bitcoin-academy:visual:v1", JSON.stringify({ quality: "medium", motion: "normal", bloom: true, grain: false, parallax: false }));
};
const axe = async (page) => { await page.evaluate(axeSrc); return page.evaluate(async () => (await window.axe.run(document, { resultTypes: ["violations"] })).violations.map((v) => `${v.id}(${v.impact})×${v.nodes.length}`)); };
const text = async (page, sel) => (await page.locator(sel).first().textContent()) ?? "";

{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.addInitScript(init, { "m1/pemula": PROGRESS["m1/pemula"] });
  await page.goto(BASE + "#/modul/m1/mahir");
  await page.waitForTimeout(1500);
  ok("Tanpa M1 Menengah selesai, level Mahir terkunci", (await page.getByRole("heading", { name: "Level terkunci" }).count()) === 1);
  await ctx.close();
}

{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.addInitScript(init, PROGRESS);
  await page.goto(BASE + "#/modul/m1/mahir");
  await page.waitForSelector("#mempool-propagasi", { timeout: 20000 });
  const secs = await page.locator("section#mempool-propagasi, section#fork-reorg, section#serangan-51, section#difficulty, section#halving").count();
  ok("Level Mahir terbuka setelah Menengah selesai: 5 bagian", secs === 5, `${secs} bagian`);

  // Propagasi
  await page.locator("#st-delay").fill("0");
  await page.locator("#st-delay").dispatchEvent("change");
  const s0 = await text(page, "#mempool-propagasi .result");
  await page.locator("#st-delay").fill("60");
  await page.locator("#st-delay").dispatchEvent("change");
  const s60 = await text(page, "#mempool-propagasi .result");
  const f60 = Number((s60.match(/SIMULASI ([\d.]+) fork/) ?? [])[1]?.replace(/\./g, ""));
  ok("Propagasi: jeda 0 → 0 fork; jeda 60 dtk → ada fork dan berlabel SIMULASI", /SIMULASI 0 fork/.test(s0) && f60 > 1000, `${s0.slice(0, 60)} | ${s60.slice(0, 70)}`);

  // Fork dan reorg, satu blok demi satu
  await page.locator("#fk-scenario").click();
  const c0 = await text(page, "#fk-conf-anda");
  await page.locator("#fk-next").click();
  const c1 = await text(page, "#fk-conf-anda");
  await page.locator("#fk-next").click();
  const tie = await text(page, "#fk-view-anda");
  await page.locator("#fk-next").click();
  const c2 = await text(page, "#fk-conf-anda");
  const log = await text(page, "#fk-log");
  ok("Reorg: konfirmasi 0 → 1 (A1) → seri tetap A1 → 0 setelah B2", /0 konfirmasi/.test(c0) && /1 konfirmasi/.test(c1) && /Ujung: A1/.test(tie) && /0 konfirmasi/.test(c2), `${c0} | ${c1} | ${c2}`);
  ok("Log reorg: lepas A1, sambung B1+B2, tx-bayar kembali ke mempool, coinbase-A1 hilang", /Node Anda: reorg sedalam 1 blok\. Dilepas A1; disambung B1, B2\. Kembali ke mempool: tx-bayar\. Coinbase hilang: coinbase-A1/.test(log), log.slice(0, 160));
  ok("Setelah semua blok tersebar, semua node sepakat", /Semua node sepakat/.test(await text(page, "#fk-status")) && (await page.locator("#fk-next").isDisabled()));
  if (shots) { await page.locator("#fork-reorg").scrollIntoViewIfNeeded(); await page.screenshot({ path: `${shots}/1440-m1ma-reorg.jpg`, type: "jpeg", quality: 75 }); }
  // Fork manual dengan siaran otomatis menyala: tidak ada fork
  await page.locator("#fk-reset").click();
  await page.locator("#fk-auto").check();
  await page.locator("#fk-mine-a").click();
  await page.locator("#fk-mine-b").click();
  ok("Siaran otomatis: A lalu B menambang di atas satu rantai, tanpa reorg", /G → A1 → B1/.test(await text(page, "#fk-view-anda")) && /Belum ada reorganisasi/.test(await text(page, "#fk-log")));

  // Serangan
  await page.locator("#atk-q").fill("10");
  await page.locator("#atk-z").fill("5");
  const p1 = await text(page, "#atk-p");
  const need = await text(page, "#atk-need");
  ok("Serangan q=10%, z=5 → 0,0009137 (tabel whitepaper), minimum 5 konfirmasi", /0,0009137/.test(p1) && /: 5\./.test(need), `${p1} | ${need}`);
  await page.locator("#atk-q").fill("50");
  ok("Serangan q=50% → PASTI menyusul, Monte Carlo dinonaktifkan", /PASTI/.test(await text(page, "#atk-p")) && (await page.locator("#atk-run").isDisabled()));
  await page.locator("#atk-q").fill("30");
  await page.locator("#atk-z").fill("6");
  await page.locator("#atk-run").click();
  await page.waitForFunction(() => /balapan dimenangkan/.test(document.querySelector("#atk-mc")?.textContent ?? ""), null, { timeout: 15000 });
  const mc = await text(page, "#atk-mc");
  const rate = Number((mc.match(/penyerang: ([\d,]+)%/) ?? [])[1]?.replace(",", "."));
  ok("Monte Carlo q=30%, z=6 mendekati rumus (±5 poin persen)", Math.abs(rate - 13.2) < 5, mc.slice(0, 120));

  // Retarget
  await page.locator("#rt-p-32256").click();
  const r1 = await text(page, "#rt-result");
  await page.locator("#rt-p-68544").click();
  const r2 = await text(page, "#rt-result");
  const r2box = await text(page, "#difficulty .kv");
  await page.locator("#rt-p-46368").click();
  const r3 = await text(page, "#rt-result");
  await page.locator("#rt-p-2016").click();
  const r4 = await text(page, "#rt-result");
  ok("Retarget: vektor Bitcoin Core 0x1d00d86a, 0x1c0168fd (dibatasi), 0x1d00e1fd, 0x1d00ffff", /0x1d00d86a/.test(r1) && /0x1c0168fd/.test(r2) && /dibatasi ¼/.test(r2box) && /0x1d00e1fd/.test(r3) && /0x1d00ffff/.test(r4), `${r1} | ${r2} | ${r3} | ${r4}`);
  await page.locator("#rt-hash").fill("100");
  const r5 = await text(page, "#rt-result");
  await page.locator("#rt-bits").fill("zz");
  const r6 = await text(page, "#rt-result");
  ok("Retarget: hashrate +100% → kesulitan naik ±100%; bits salah → pesan galat", /naik 10\d,\d\d%/.test(r5) && /Tidak bisa dihitung/.test(r6), `${r5} | ${r6}`);

  // Halving
  await page.locator("#hv-p-840000").click();
  const h1 = await text(page, "#hv-result");
  await page.locator("#hv-p-6930000").click();
  const h2 = await text(page, "#hv-result");
  ok("Halving: blok 840.000 → 3,125 BTC; blok 6.930.000 → 0 BTC", /era 4, subsidi 3,125 BTC/.test(h1) && /subsidi 0 BTC/.test(h2), `${h1} | ${h2}`);
  ok("Halving: total maksimum 20.999.999,9769 BTC tampil", /20\.999\.999,9769 BTC/.test(await text(page, "#halving .kv")));
  if (shots) { await page.locator("#difficulty").scrollIntoViewIfNeeded(); await page.screenshot({ path: `${shots}/1440-m1ma-retarget.jpg`, type: "jpeg", quality: 75 }); }

  const v = await axe(page);
  ok("axe tanpa pelanggaran", v.length === 0, v.join(", "));
  const gl = await page.goto(BASE + "#/glosarium").then(() => page.waitForTimeout(800)).then(() => page.locator("dt", { hasText: "Reorganisasi (reorg)" }).count());
  ok("Glosarium memuat istilah baru (reorg)", gl === 1);
  ok("Tanpa galat konsol/CSP", errors.length === 0, errors.slice(0, 3).join(" | "));
  await ctx.close();
}

{
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.addInitScript(init, PROGRESS);
  await page.goto(BASE + "#/modul/m1/mahir");
  // Sejak ada visual 3D, level ini memakai ruang level: di ponsel tab Visual terbuka lebih dulu, Materi di tab sendiri.
  await page.getByRole("tab", { name: "Materi" }).click();
  await page.waitForSelector("#fork-reorg", { timeout: 20000 });
  await page.locator("#fk-scenario").click();
  await page.locator("#fk-all").click();
  await page.locator("#rt-p-68544").click();
  await page.waitForTimeout(500);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok("Ponsel 375 px: tanpa luapan horizontal", over === 0, `${over}px`);
  if (shots) { await page.locator("#fork-reorg").scrollIntoViewIfNeeded(); await page.screenshot({ path: `${shots}/375-m1ma-reorg.jpg`, type: "jpeg", quality: 75 }); }
  const v = await axe(page);
  ok("Ponsel: axe tanpa pelanggaran", v.length === 0, v.join(", "));
  await ctx.close();
}
await browser.close();
const fail = results.filter((x) => !x).length;
console.log(`\n${results.length - fail}/${results.length} lulus`);
process.exit(fail ? 1 : 0);
