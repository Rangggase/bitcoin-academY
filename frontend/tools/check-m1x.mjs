// Uji browser Modul 1 Expert (pengembangan saja): kunci level, selfish mining (rumus + simulasi), batas dust,
// kapasitas on-chain, simulasi kanal Lightning (kooperatif, curang dihukum, curang lolos), axe, ponsel, screenshot.
// Pakai: `npx.cmd vite preview` lalu `$env:PLAYWRIGHT_BROWSERS_PATH="0"; node tools/check-m1x.mjs [folder]`
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";

const BASE = process.env.ACADEMY_URL ?? "http://127.0.0.1:4173/";
const shots = process.argv[2];
if (shots) mkdirSync(shots, { recursive: true });
const axeSrc = readFileSync(new URL("../node_modules/axe-core/axe.min.js", import.meta.url), "utf8");
const results = [];
const ok = (name, pass, detail = "") => { results.push(pass); console.log(`${pass ? "✔" : "✘"} ${name}${detail ? ` — ${detail}` : ""}`); };
const browser = await chromium.launch({ args: ["--enable-gpu", "--use-angle=d3d11", "--ignore-gpu-blocklist"] });
const t = (a) => Object.fromEntries(a.map((x) => [x, true]));
const BASE_PROGRESS = {
  "m1/pemula": { quizBest: 1, checklist: t(["c-chain", "c-hash", "c-keys", "c-sign", "c-tx"]), exercises: t(["e-hash", "e-blok", "e-tulis"]) },
  "m1/menengah": { quizBest: 1, checklist: t(["c-pow", "c-eks", "c-bits", "c-merkle", "c-rantai"]), exercises: t(["e-pow", "e-stat", "e-merkle", "e-rantai"]) },
};
const PROGRESS = { ...BASE_PROGRESS, "m1/mahir": { quizBest: 1, checklist: t(["c-mempool", "c-reorg", "c-stale", "c-51", "c-retarget", "c-halving"]), exercises: t(["e-stale", "e-reorg", "e-51", "e-retarget", "e-halving"]) } };
const init = (progress) => {
  localStorage.setItem("bitcoin-academy:progress:v1", JSON.stringify(progress));
  localStorage.setItem("bitcoin-academy:visual:v1", JSON.stringify({ quality: "medium", motion: "normal", bloom: true, grain: false, parallax: false }));
};
const axe = async (page) => { await page.evaluate(axeSrc); return page.evaluate(async () => (await window.axe.run(document, { resultTypes: ["violations"] })).violations.map((v) => `${v.id}(${v.impact})×${v.nodes.length}`)); };
const text = async (page, sel) => (await page.locator(sel).first().textContent()) ?? "";
const pct = (s) => Number((s ?? "").replace(/\./g, "").replace(",", "."));

{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.addInitScript(init, BASE_PROGRESS);
  await page.goto(BASE + "#/modul/m1/expert");
  await page.waitForTimeout(1500);
  ok("Tanpa M1 Mahir selesai, level Expert terkunci", (await page.getByRole("heading", { name: "Level terkunci" }).count()) === 1);
  await ctx.close();
}

{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.addInitScript(init, PROGRESS);
  await page.goto(BASE + "#/modul/m1/expert");
  await page.waitForSelector("#selfish-mining", { timeout: 20000 });
  const secs = await page.locator("section#model-keamanan, section#selfish-mining, section#dust, section#batas-desain, section#skalabilitas, section#segwit, section#taproot, section#lightning").count();
  ok("Level Expert terbuka setelah Mahir selesai: 8 bagian", secs === 8, `${secs} bagian`);
  const srcs = await page.locator("section a[href*='bip-0054'], section a[href*='1311.0243'], section a[href*='03-transactions']").count();
  ok("Sumber primer memuat BIP54, makalah Eyal & Sirer, dan BOLT #3", srcs === 3, `${srcs} tautan`);

  // Selfish mining
  await page.locator("#sm-alpha").fill("35");
  await page.locator("#sm-gamma").fill("0");
  const s1 = await text(page, "#sm-result");
  const th = await text(page, "#sm-threshold");
  await page.locator("#sm-alpha").fill("25");
  const s2 = await text(page, "#sm-result");
  ok("Selfish: α=35% γ=0 untung, α=25% rugi, ambang 33,33%", /LEBIH/.test(s1) && /KURANG/.test(s2) && /33,33%/.test(th), `${s1.slice(0, 90)} | ${th}`);
  await page.locator("#sm-alpha").fill("35");
  await page.locator("#sm-gamma").fill("50");
  await page.locator("#sm-run").click();
  await page.waitForFunction(() => /Porsi pool/.test(document.querySelector("#sm-sim")?.textContent ?? ""), null, { timeout: 15000 });
  const sim = await text(page, "#sm-sim");
  const m = sim.match(/rantai utama: ([\d,]+)% \(rumus ([\d,]+)%\)/);
  ok("Selfish: SIMULASI 200.000 blok mendekati rumus (±1,5 poin)", !!m && Math.abs(pct(m[1]) - pct(m[2])) < 1.5, sim.slice(0, 110));
  if (shots) { await page.locator("#selfish-mining").scrollIntoViewIfNeeded(); await page.screenshot({ path: `${shots}/1440-m1x-selfish.jpg`, type: "jpeg", quality: 75 }); }

  // Dust
  const d = [await text(page, "#du-p2pkh"), await text(page, "#du-p2wpkh"), await text(page, "#du-p2tr"), await text(page, "#du-op_return")];
  ok("Dust (3000 sat/kvB): P2PKH 546, P2WPKH 294, P2TR 330, OP_RETURN 0", /^546 sat/.test(d[0]) && /^294 sat/.test(d[1]) && /^330 sat/.test(d[2]) && /^0/.test(d[3]), d.join(" | "));
  await page.locator("#du-value").fill("294");
  await page.locator("#du-rate").fill("5");
  const net = await text(page, "#du-net");
  ok("Dust: koin 294 sat pada 5 sat/vB → nilai bersih −46 sat (rugi)", /nilai bersih -46 sat|nilai bersih −46 sat/.test(net) && /rugi/.test(net), net.slice(0, 120));
  await page.locator("#du-relay").fill("1000");
  ok("Dust: relay fee 1000 sat/kvB → P2WPKH 98 sat", /^98 sat/.test(await text(page, "#du-p2wpkh")));

  // Kapasitas
  await page.locator("#tp-p2wpkh").click();
  const tp1 = await text(page, "#tp-result");
  await page.locator("#tp-p2pkh").click();
  const tp2 = await text(page, "#tp-result");
  ok("Kapasitas: 4 juta WU → P2WPKH 7.092 tx/blok (11,8 tx/dtk), P2PKH 4.424 tx/blok", /7\.092 transaksi per blok · 11,8/.test(tp1) && /4\.424 transaksi per blok/.test(tp2), `${tp1} | ${tp2}`);

  // Kanal Lightning
  for (let i = 0; i < 3; i++) await page.locator("#ln-pay-ab").click();
  const rows = await page.locator("#ln-states tbody tr").count();
  const curRow = await text(page, "#ln-states tbody tr[aria-current='true']");
  ok("Kanal: 3 pembayaran → 4 keadaan, keadaan #3 berlaku (Alice 70.000)", rows === 4 && /#3/.test(curRow) && /70\.000/.test(curRow), curRow);
  await page.locator("#ln-old").selectOption("0");
  await page.locator("#ln-cheat").click();
  const o1 = await text(page, "#ln-outcome");
  const r1 = await text(page, "#ln-result .kv");
  ok("Kanal: curang dengan pengawas → Bob mengambil seluruh 100.000 sat", /SELURUH/.test(o1) && /Diterima Alice\s*0 sat/.test(r1) && /Diterima Bob\s*100\.000 sat/.test(r1), r1.slice(0, 120));
  if (shots) { await page.locator("#lightning").scrollIntoViewIfNeeded(); await page.screenshot({ path: `${shots}/1440-m1x-kanal.jpg`, type: "jpeg", quality: 75 }); }
  await page.locator("#ln-reset").click();
  await page.locator("#ln-pay-ab").click();
  await page.locator("#ln-watch").uncheck();
  await page.locator("#ln-cheat").click();
  const o2 = await text(page, "#ln-outcome");
  ok("Kanal: curang tanpa pengawas → lolos (ditandai bahaya)", /lolos/.test(o2) && (await page.locator("#ln-outcome.bad").count()) === 1, o2.slice(0, 100));
  await page.locator("#ln-reset").click();
  await page.locator("#ln-pay-ab").click();
  await page.locator("#ln-coop").click();
  const r3 = await text(page, "#ln-result .kv");
  ok("Kanal: tutup kooperatif → 90.000/10.000, total 2 transaksi on-chain", /Diterima Alice\s*90\.000 sat/.test(r3) && /Diterima Bob\s*10\.000 sat/.test(r3) && /Transaksi on-chain total\s*2/.test(r3), r3.slice(0, 160));
  ok("Kanal: setelah ditutup, tombol bayar nonaktif", await page.locator("#ln-pay-ab").isDisabled());

  const v = await axe(page);
  ok("axe tanpa pelanggaran", v.length === 0, v.join(", "));
  await page.goto(BASE + "#/glosarium");
  await page.waitForTimeout(800);
  ok("Glosarium memuat istilah baru (Selfish mining, Watchtower)", (await page.locator("dt", { hasText: "Selfish mining" }).count()) === 1 && (await page.locator("dt", { hasText: "Watchtower" }).count()) === 1);
  ok("Tanpa galat konsol/CSP", errors.length === 0, errors.slice(0, 3).join(" | "));
  await ctx.close();
}

{
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.addInitScript(init, PROGRESS);
  await page.goto(BASE + "#/modul/m1/expert");
  // Ruang level di layar sempit membuka tab Visual lebih dulu; materi ada di tab Materi.
  await page.getByRole("tab", { name: "Materi" }).click();
  await page.waitForSelector("#lightning", { timeout: 20000 });
  for (let i = 0; i < 2; i++) await page.locator("#ln-pay-ab").click();
  await page.locator("#ln-cheat").click();
  await page.waitForTimeout(400);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok("Ponsel 375 px: tanpa luapan horizontal", over === 0, `${over}px`);
  if (shots) { await page.locator("#dust").scrollIntoViewIfNeeded(); await page.screenshot({ path: `${shots}/375-m1x-dust.jpg`, type: "jpeg", quality: 75 }); }
  const v = await axe(page);
  ok("Ponsel: axe tanpa pelanggaran", v.length === 0, v.join(", "));
  await ctx.close();
}
await browser.close();
const fail = results.filter((x) => !x).length;
console.log(`\n${results.length - fail}/${results.length} lulus`);
process.exit(fail ? 1 : 0);
