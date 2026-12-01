// Uji visual Modul 3 Pemula (pengembangan saja): koin UTXO 3D, saldo = tumpukan, bayar = koin dihabiskan utuh; sesi
// bersama Materi/Visual/Data; data jaringan TIRUAN lewat page.route (tidak ada permintaan ke explorer); axe; ponsel; 2D.
// Pakai: `npx.cmd vite preview` lalu `$env:PLAYWRIGHT_BROWSERS_PATH="0"; node tools/check-m3p.mjs [folder]`
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";

const BASE = process.env.ACADEMY_URL ?? "http://127.0.0.1:4173/";
const shots = process.argv[2];
if (shots) mkdirSync(shots, { recursive: true });
const axeSrc = readFileSync(new URL("../node_modules/axe-core/axe.min.js", import.meta.url), "utf8");
const results = [];
const ok = (name, pass, detail = "") => { results.push(pass); console.log(`${pass ? "✔" : "✘"} ${name}${detail ? ` — ${detail}` : ""}`); };
const browser = await chromium.launch({ args: ["--enable-gpu", "--use-angle=d3d11", "--ignore-gpu-blocklist"] });
const vis = (quality = "medium", motion = "normal") => `localStorage.setItem("bitcoin-academy:visual:v1", JSON.stringify({ quality: "${quality}", motion: "${motion}", bloom: true, grain: false, parallax: false }))`;
const axe = async (page) => { await page.evaluate(axeSrc); return page.evaluate(async () => (await window.axe.run(document, { resultTypes: ["violations"] })).violations.map((v) => `${v.id}(${v.impact})×${v.nodes.length}`)); };
const EX = "tb1qw508d6qejxtdg4y5r3zarvary0c5xw7kxpjzsx";
const json = (body) => ({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
const cfg = { network: "signet", networks: { signet: { label: "Signet (BIP325)", address_hrp: "tb", has_explorer: true, faucets: [], explorer_base: null } } };
const utxos = (n) => Array.from({ length: n }, (_, i) => ({ txid: ((i * 7919 + 13) % 65521).toString(16).padStart(4, "0").repeat(16), vout: i % 3, value: 1000 * (i + 1) + 7, confirmed: i > 0, block_height: i > 0 ? 300000 - i : null, confirmations: i > 0 ? i + 1 : 0 }));
const addrData = (n) => ({ network: "signet", network_label: "Signet (BIP325)", address: EX, kind: "P2WPKH", explorer_url: null, tip_height: 300000, balance: { confirmed: 1, unconfirmed: 0 }, stats: { tx_count: n, received_total: 0, spent_total: 0 }, utxos: utxos(n), history: [], history_truncated: false, fetched_at: "TIRUAN UJI" });
const mock = async (page, n) => {
  await page.route("**/api/**", (r) => r.fulfill(r.request().url().includes("/api/address") ? json(addrData(n())) : r.request().url().includes("/api/config") ? json(cfg) : { status: 404, body: "{}" }));
};
const ready = (page) => page.waitForFunction(() => document.querySelector("canvas.scene:not([hidden])")?.dataset.room === "lv-m3-pemula", null, { timeout: 30000 });

{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [], reqs = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("request", (r) => reqs.push(r.url()));
  let n = 15;
  await mock(page, () => n);
  await page.addInitScript(vis());
  await page.goto(BASE + "#/modul/m3/pemula");
  await ready(page);
  await page.waitForTimeout(2500);
  const V = page.locator("#lr-visual"), D = page.locator("#lr-data"), M = page.locator("#lr-materi");
  const tags = () => page.locator(".lr-tag:not([hidden])").allTextContents();
  const t0 = await tags();
  ok("Pisah: tiga koin contoh, berlabel SIMULASI, label konfirmasi dan saldo", (await V.innerText()).includes("SIMULASI") && t0.some((t) => t.includes("70.000 sat = 3 koin")) && t0.some((t) => t.includes("mempool")), t0.join(" | "));
  if (shots) await page.screenshot({ path: `${shots}/1440-m3p-pisah.jpg`, type: "jpeg", quality: 75 });

  await V.getByRole("button", { name: "#2 · 12.000" }).click();
  await page.waitForTimeout(800);
  ok("Pilih koin #2 → zona Data: outpoint dan rumus konfirmasi", /100\.000 − 100\.000 \+ 1 = 1/.test(await D.innerText()) && (await D.innerText()).includes("c3".repeat(32) + ":0"));

  // Klik koin langsung di canvas (posisi dari label koin #3, sedikit di bawah label)
  const lab = await page.locator(".lr-tag:not([hidden])", { hasText: "mempool" }).first().boundingBox();
  await page.mouse.click(lab.x + lab.width / 2, lab.y + lab.height + 25);
  await page.waitForTimeout(800);
  ok("Klik koin di canvas 3D memilih koin itu (koin mempool 8.000)", (await D.innerText()).includes("b2".repeat(32) + ":1"));

  await V.getByRole("button", { name: "Saldo = tumpukan" }).click();
  await page.waitForTimeout(2500);
  const t1 = await tags();
  ok("Tumpuk: label nilai tiap koin dan saldo = jumlahnya", ["50.000", "12.000", "8.000"].every((x) => t1.some((t) => t.startsWith(x))) && (await D.locator("#m3p-total").innerText()).includes("70.000"), t1.join(" | "));
  if (shots) await page.screenshot({ path: `${shots}/1440-m3p-tumpuk.jpg`, type: "jpeg", quality: 75 });

  await V.getByRole("button", { name: "Bayar", exact: true }).click();
  await page.waitForTimeout(2500);
  const t2 = await tags();
  ok("Bayar: input 50.000 → penerima, kembalian 19.500, fee; saldo sesudah benar", t2.some((t) => t === "Input 50.000") && t2.some((t) => t.startsWith("Penerima")) && t2.some((t) => t.startsWith("Kembalian")) && t2.some((t) => t.startsWith("Fee 500")) && (await D.innerText()).includes("= 39.500 sat"), t2.join(" | "));
  if (shots) await page.screenshot({ path: `${shots}/1440-m3p-bayar.jpg`, type: "jpeg", quality: 75 });

  // Sinkron dua arah
  await V.getByRole("button", { name: "#1 · 50.000" }).click();
  await V.getByRole("button", { name: "#3 · 8.000" }).click();
  const m1 = [await M.locator("#up-c0").isChecked(), await M.locator("#up-c2").isChecked()];
  await page.waitForTimeout(1200);
  const t3 = await tags();
  ok("Pilihan di Visual → simulasi di Materi ikut; dana kurang → pesan jelas, tanpa koin output", !m1[0] && m1[1] && (await V.locator(".lr-status").innerText()).includes("Kurang 22.500") && (await M.innerText()).includes("Kurang 22.500") && !t3.some((t) => t.startsWith("Penerima")), t3.join(" | "));
  await M.getByRole("button", { name: "Pilih otomatis (terbesar dulu)" }).click();
  await M.locator("#up-pay").fill("60000");
  await M.getByRole("button", { name: "Pilih otomatis (terbesar dulu)" }).click();
  await page.waitForTimeout(1200);
  ok("Ubah di Materi (60.000, otomatis) → Visual dan Data ikut", (await V.locator("#m3p-pay").inputValue()) === "60000" && (await D.innerText()).includes("50.000 + 12.000 = 62.000"));
  await V.locator("#m3p-pay").focus();
  await page.keyboard.press("End");
  await page.keyboard.type("0");
  ok("Mengetik di Visual tidak kehilangan fokus; Materi ikut", (await page.evaluate(() => document.activeElement?.id)) === "m3p-pay" && (await M.locator("#up-pay").inputValue()) === "600000");
  await V.locator("#m3p-pay").fill("69400");
  await V.getByRole("button", { name: "Pilih otomatis" }).click();
  ok("Kembalian debu (100 sat) dijadikan fee, dengan penjelasan", (await V.locator(".lr-status").innerText()).includes("debu") && (await D.innerText()).includes("600 (selisih"));

  // Data alamat (tiruan)
  await M.getByRole("button", { name: "Cek alamat" }).click();
  await page.waitForTimeout(1500);
  await V.getByRole("button", { name: "Koin terpisah" }).click();
  await page.waitForTimeout(2500);
  const sum15 = utxos(15).reduce((a, c) => a + c.value, 0).toLocaleString("id-ID");
  ok("Cek alamat di Materi → 15 koin muncul di Visual, berlabel data nyata + jaringan", /signet \(bip325\)/i.test(await V.innerText()) && !(await V.innerText()).includes("SIMULASI") && (await V.locator(".lr-coin-row button").count()) === 15 && (await D.innerText()).includes(sum15), sum15);
  if (shots) await page.screenshot({ path: `${shots}/1440-m3p-15koin.jpg`, type: "jpeg", quality: 75 });
  n = 40;
  await M.getByRole("button", { name: "Cek alamat" }).click();
  await page.waitForTimeout(2500);
  const sum40 = utxos(40).reduce((a, c) => a + c.value, 0).toLocaleString("id-ID");
  ok("40 koin: 24 terbesar digambar, sisanya disebut dan tetap dihitung", (await V.locator(".lr-coin-row button").count()) === 24 && /16 koin lain tetap dihitung/.test(await V.locator(".lr-status").innerText()) && (await D.innerText()).includes(sum40));
  const calls = await page.evaluate(() => document.querySelector("canvas.scene")?.dataset.calls ?? "");
  n = 0;
  await M.getByRole("button", { name: "Cek alamat" }).click();
  await page.waitForTimeout(1500);
  ok("Alamat kosong: saldo 0 dijelaskan, tanpa galat", (await V.locator(".lr-status").innerText()).includes("saldo 0"), calls);
  await V.getByRole("button", { name: "Pakai koin contoh" }).click();
  await page.waitForTimeout(800);
  ok("Kembali ke koin contoh", (await V.innerText()).includes("SIMULASI") && (await V.locator(".lr-coin-row button").count()) === 3);

  // Centang latihan (halaman digambar ulang) → keadaan bertahan
  await V.getByRole("button", { name: "Saldo = tumpukan" }).click();
  await M.getByRole("checkbox", { name: /Sudah saya kerjakan/ }).first().check();
  await page.waitForTimeout(800);
  await page.locator("#up-c1").check();
  ok("Gambar ulang halaman mempertahankan visual dan sinkronisasi", (await V.getByRole("button", { name: "Saldo = tumpukan" }).getAttribute("aria-pressed")) === "true" && await page.evaluate(() => document.querySelectorAll("#up-c1").length === 1));
  for (const m of ["Koin terpisah", "Saldo = tumpukan", "Bayar"]) {
    await V.getByRole("button", { name: m, exact: true }).click();
    const v = await axe(page);
    ok(`axe tanpa pelanggaran (${m})`, v.length === 0, v.join(", "));
  }
  ok("Tidak ada permintaan ke luar (explorer, penyiaran)", reqs.every((u) => u.startsWith(BASE) || u.startsWith("data:") || u.startsWith("blob:")) && !reqs.some((u) => u.includes("broadcast")));
  ok("Tanpa galat konsol/CSP", errors.length === 0, errors.slice(0, 3).join(" | "));
  await ctx.close();
}
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await mock(page, () => 3);
  await page.addInitScript(vis("medium", "reduced"));
  await page.goto(BASE + "#/modul/m3/pemula");
  await ready(page);
  await page.waitForTimeout(1500);
  await page.locator("#lr-visual").getByRole("button", { name: "Bayar", exact: true }).click();
  await page.waitForTimeout(400);
  const t = await page.locator(".lr-tag:not([hidden])").allTextContents();
  ok("Gerakan dikurangi: susunan Bayar langsung jadi", t.some((x) => x.startsWith("Penerima")) && t.some((x) => x.startsWith("Fee")), t.join(" | "));
  await ctx.close();
}
{
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await mock(page, () => 3);
  await page.addInitScript(vis());
  await page.goto(BASE + "#/modul/m3/pemula");
  await page.waitForTimeout(3500);
  await page.locator("#lr-visual").getByRole("button", { name: "Bayar", exact: true }).click();
  await page.waitForTimeout(2500);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok("Ponsel: tanpa luapan horizontal", over === 0, `${over}px`);
  if (shots) await page.screenshot({ path: `${shots}/375-m3p-bayar.jpg`, type: "jpeg", quality: 75 });
  const v = await axe(page);
  ok("Ponsel: axe tanpa pelanggaran", v.length === 0, v.join(", "));
  await ctx.close();
}
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await mock(page, () => 3);
  await page.addInitScript(vis("off"));
  await page.goto(BASE + "#/modul/m3/pemula");
  await page.waitForTimeout(1200);
  await page.locator("#lr-visual").getByRole("button", { name: "Bayar", exact: true }).click();
  const c = await page.locator(".lr-fallback svg circle").count();
  const on = await page.locator(".lr-fallback svg .fb-path").count();
  ok("Mode 2D: koin SVG dengan nilai; koin input disorot", c === 3 && on === 1, `${c} koin, ${on} input`);
  await ctx.close();
}
await browser.close();
const fail = results.filter((x) => !x).length;
console.log(`\n${results.length - fail}/${results.length} lulus`);
process.exit(fail ? 1 : 0);
