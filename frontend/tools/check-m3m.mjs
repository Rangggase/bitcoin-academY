// Uji visual Modul 3 Menengah (pengembangan saja): mesin transaksi 3D, hex berwarna yang bisa disorot, dan modal siaran
// dua langkah. SEMUA /api ditiru lewat page.route; permintaan /api/broadcast hanya DICEGAT dan dijawab tiruan
// (tidak ada yang sampai ke jaringan mana pun). Pakai: `npx.cmd vite preview` lalu
// `$env:PLAYWRIGHT_BROWSERS_PATH="0"; node tools/check-m3m.mjs [folder]`
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";

const BASE = process.env.ACADEMY_URL ?? "http://127.0.0.1:4173/";
const HASH = "#/modul/m3/menengah";
const shots = process.argv[2];
if (shots) mkdirSync(shots, { recursive: true });
const axeSrc = readFileSync(new URL("../node_modules/axe-core/axe.min.js", import.meta.url), "utf8");
const results = [];
const ok = (name, pass, detail = "") => { results.push(pass); console.log(`${pass ? "✔" : "✘"} ${name}${detail ? ` — ${detail}` : ""}`); };
const browser = await chromium.launch({ args: ["--enable-gpu", "--use-angle=d3d11", "--ignore-gpu-blocklist"] });
const axe = async (page) => { await page.evaluate(axeSrc); return page.evaluate(async () => (await window.axe.run(document, { resultTypes: ["violations"] })).violations.map((v) => `${v.id}(${v.impact})×${v.nodes.length}`)); };
const json = (body) => ({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
const cfg = { network: "signet", broadcast_enabled: true, broadcast_confirm_word: "SIARKAN", networks: { signet: { label: "Signet (BIP325)", address_hrp: "tb", has_explorer: true, faucets: [], explorer_base: null } } };
const COINS = [
  { txid: "5a".repeat(32), vout: 0, value: 80_000, confirmed: true, block_height: 299990, confirmations: 11 },
  { txid: "6b".repeat(32), vout: 1, value: 45_000, confirmed: true, block_height: 299995, confirmations: 6 },
];
const addrData = (address, utxos) => ({ network: "signet", network_label: "Signet (BIP325)", address, kind: "P2WPKH", explorer_url: null, tip_height: 300000, balance: { confirmed: 1, unconfirmed: 0 }, stats: { tx_count: utxos.length, received_total: 0, spent_total: 0 }, utxos, history: [], history_truncated: false, fetched_at: "TIRUAN UJI" });

/** Tiruan semua /api. Koin hanya untuk alamat pertama yang diminta (alamat penerimaan dompet). */
async function mock(page) {
  const net = { broadcasts: [], firstAddr: null, unknown: [] };
  await page.route("**/api/**", async (r) => {
    const u = r.request().url();
    if (u.includes("/api/config")) return r.fulfill(json(cfg));
    if (u.includes("/api/address/")) {
      const a = decodeURIComponent(u.split("/api/address/")[1].split("?")[0]);
      net.firstAddr ??= a;
      return r.fulfill(json(addrData(a, a === net.firstAddr ? COINS : [])));
    }
    if (u.includes("/api/blocks/recent")) return r.fulfill(json({ network: "signet", network_label: "Signet (BIP325)", tip_height: null, blocks: [] })); // beranda
    if (u.includes("/api/broadcast")) {
      net.broadcasts.push(JSON.parse(r.request().postData() ?? "{}"));
      return r.fulfill(json({ txid: JSON.parse(r.request().postData() ?? "{}").txid, explorer_url: null })); // DICEGAT: tidak pernah ke jaringan
    }
    net.unknown.push(u);
    return r.fulfill({ status: 404, body: "{}" });
  });
  return net;
}
const vis = (quality = "medium", motion = "normal") => {
  const t = (a) => Object.fromEntries(a.map((x) => [x, true]));
  return `localStorage.setItem("bitcoin-academy:visual:v1", JSON.stringify({ quality: "${quality}", motion: "${motion}", bloom: true, grain: false, parallax: false }));
    localStorage.setItem("bitcoin-academy:progress:v1", JSON.stringify({ "m3/pemula": { quizBest: 1, checklist: ${JSON.stringify(t(["c-utxo", "c-saldo", "c-fee", "c-conf", "c-net", "c-faucet"]))}, exercises: ${JSON.stringify(t(["e-utxo", "e-bandingkan", "e-salah", "e-faucet"]))} } }));`;
};
const ready = (page) => page.waitForFunction(() => document.querySelector("canvas.scene:not([hidden])")?.dataset.room === "lv-m3-menengah", null, { timeout: 30000 });
const tags = (page) => page.locator(".lr-tag:not([hidden])").allTextContents();

{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [], reqs = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("request", (r) => reqs.push(r.url()));
  const net = await mock(page);
  await page.addInitScript(vis());
  await page.goto(BASE + HASH);
  await ready(page);
  await page.waitForTimeout(2000);
  const V = page.locator("#lr-visual"), D = page.locator("#lr-data"), M = page.locator("#lr-materi");
  const t0 = await tags(page);
  ok("Awal: mesin kosong + penambang, tanpa dompet", t0.includes("Mesin transaksi") && t0.includes("Penambang") && (await V.innerText()).includes("Belum ada dompet uji"), t0.join(" | "));
  if (shots) await page.screenshot({ path: `${shots}/1440-m3m-kosong.jpg`, type: "jpeg", quality: 75 });

  // ---------- Coba cepat: dompet uji + koin SIMULASI → susun ----------
  await V.locator("#m3m-demo").click();
  await page.waitForTimeout(1100); // tengah linimasa: koin sedang dilebur
  if (shots) await page.screenshot({ path: `${shots}/1440-m3m-lebur.jpg`, type: "jpeg", quality: 75 });
  await page.waitForTimeout(2600);
  const t1 = await tags(page);
  const d1 = await D.innerText();
  ok("Coba cepat: koin dilebur → penerima + kembalian, fee ke penambang", t1.includes("Penerima") && t1.includes("Kembalian") && t1.some((t) => /^Fee [\d.]+ sat → penambang$/.test(t)) && !t1.some((t) => t.startsWith("Input")), t1.join(" | "));
  ok("Zona Data: kekekalan nilai input = output + fee ✓, tanda tangan valid", /= 30\.000 \+ [\d.]+ \+ [\d.]+ \(fee\) ✓/.test(d1) && /tanda tangan valid/i.test(d1) && d1.includes("Input 0: valid"), `${await D.locator("#m3m-sum").innerText()} || ${d1.slice(0, 300).replace(/\n/g, " ¶ ")}`);
  ok("Koin SIMULASI ditandai; siaran terkunci dengan alasan", (await V.locator(".status-badge").allInnerTexts()).some((t) => t.includes("SIMULASI")) && await V.locator("#m3m-review").isDisabled() && (await V.locator("#m3m-status").innerText()).includes("SIMULASI"));
  if (shots) await page.screenshot({ path: `${shots}/1440-m3m-tersusun.jpg`, type: "jpeg", quality: 75 });

  // ---------- Hex berwarna ↔ objek 3D ----------
  const segs = await D.locator("#m3m-hex .seg").count();
  const groups = await D.locator(".legend .lg").allTextContents();
  ok("Hex mentah berwarna per field (versi, marker, input, output, witness, locktime)", segs > 15 && ["Versi", "Input", "Output", "Witness", "Locktime"].every((g) => groups.includes(g)), `${segs} segmen; ${groups.join(", ")}`);
  await D.locator('#m3m-hex .seg[data-ref="out:1"]').first().hover();
  await page.waitForTimeout(500);
  ok("Arahkan kursor ke hex output 1 → output 1 & label Kembalian tersorot", (await D.locator('button[data-ref="out:1"]').getAttribute("aria-pressed")) === "true" && await page.locator(".lr-tag.on", { hasText: "Kembalian" }).count() === 1 && (await D.locator("#m3m-hex .seg.hl").count()) >= 3);
  await page.mouse.move(5, 5);
  await D.getByRole("button", { name: /^Input 0 ·/ }).click();
  await page.waitForTimeout(1200);
  const hlIn = await D.locator("#m3m-hex .seg.hl").evaluateAll((els) => els.map((e) => e.getAttribute("title")?.split(":")[0]));
  ok("Tombol “Input 0” menyorot txid, vout, sequence, witness input 0, dan memanggil koinnya keluar dari mesin", hlIn.some((x) => x?.startsWith("Input 0")) && hlIn.some((x) => x?.startsWith("Witness input 0")) && (await tags(page)).includes("Input 0"), [...new Set(hlIn)].slice(0, 6).join(", "));
  if (shots) await page.screenshot({ path: `${shots}/1440-m3m-sorot.jpg`, type: "jpeg", quality: 75 });
  const lab = await page.locator(".lr-tag:not([hidden])", { hasText: "Penerima" }).first().boundingBox();
  await page.mouse.click(lab.x + lab.width / 2, lab.y + lab.height + 30);
  await page.waitForTimeout(500);
  ok("Klik koin penerima di canvas 3D → Output 0 tersorot di hex", (await D.locator('button[data-ref="out:0"]').getAttribute("aria-pressed")) === "true");

  // ---------- Tanda tangan dirusak ----------
  await M.getByRole("button", { name: "Eksperimen: rusak 1 byte tanda tangan" }).click();
  await page.waitForTimeout(3500);
  ok("Tanda tangan dirusak → mesin & output merah, status jelas", (await V.locator("#m3m-status").innerText()).includes("TIDAK valid") && await page.locator(".lr-tag.bad", { hasText: "Penerima" }).count() === 1 && /tanda tangan tidak valid/i.test(await D.innerText()), `${await V.locator("#m3m-status").innerText()} | ${(await tags(page)).join(",")} | bad=${await page.locator(".lr-tag.bad").count()}`);
  if (shots) await page.screenshot({ path: `${shots}/1440-m3m-rusak.jpg`, type: "jpeg", quality: 75 });

  // ---------- Koin "jaringan" (tiruan) → siaran lewat modal dua langkah ----------
  await M.getByRole("button", { name: "Muat koin dari explorer" }).click();
  await page.waitForTimeout(1500);
  ok("Muat koin (tiruan): 2 koin di Visual, tanpa label SIMULASI", (await V.locator(".lr-coin-row button").count()) === 2 && !(await V.locator(".status-badge").allInnerTexts()).some((t) => t.includes("SIMULASI")), `${await V.locator(".lr-coin-row button").count()} tombol`);
  await V.getByRole("button", { name: "#2 · 45.000" }).click();
  await page.waitForTimeout(400);
  ok("Pilih koin di Visual → antre di depan mesin, Materi ikut tercentang", (await tags(page)).includes("Input 0") && (await M.locator("input[type=checkbox][id^='tb-c-6b']").isChecked()));
  await V.locator("#m3m-build").click();
  await page.waitForTimeout(3500);
  ok("Belum ada permintaan siaran setelah menyusun", net.broadcasts.length === 0);
  const review = V.locator("#m3m-review");
  ok("Tombol “Tinjau dan siarkan” aktif hanya setelah transaksi tersusun & valid", await review.isEnabled(), await review.innerText());
  await review.click();
  const dlg = page.locator("dialog.modal[open]");
  await dlg.waitFor({ timeout: 5000 });
  const body = await dlg.innerText();
  const dim = await page.evaluate(() => document.body.classList.contains("modal-open") && getComputedStyle(document.querySelector("canvas.scene")).filter !== "none");
  ok("Modal fokus penuh: jaringan, penerima, jumlah, fee, total; scene diredupkan", ["Signet (BIP325)", "30.000 sat", "Fee", "Total keluar", "Kembalian", "tb1"].every((x) => body.includes(x)) && dim, `redup=${dim}`);
  const go = dlg.getByRole("button", { name: "Siarkan sekarang" });
  ok("Siarkan nonaktif sebelum dua langkah", await go.isDisabled());
  await dlg.locator("#bc-chk").check();
  ok("Hanya centang → tetap nonaktif", await go.isDisabled());
  await dlg.locator("#bc-chk").uncheck();
  await dlg.locator("#bc-word").fill("SIARKAN");
  ok("Hanya kata → tetap nonaktif", await go.isDisabled());
  await go.evaluate((b) => { b.disabled = false; b.click(); b.disabled = true; }); // paksa klik: pertahanan kedua harus menolak
  await page.waitForTimeout(500);
  ok("Klik paksa tanpa centang tidak mengirim apa pun", net.broadcasts.length === 0);
  if (shots) await page.screenshot({ path: `${shots}/1440-m3m-modal.jpg`, type: "jpeg", quality: 75 });
  const va = await axe(page);
  ok("axe tanpa pelanggaran (modal siaran)", va.length === 0, va.join(", "));
  await dlg.locator("#bc-chk").check();
  ok("Centang + kata → tombol aktif (belum ada siaran)", await go.isEnabled() && net.broadcasts.length === 0);
  await go.click();
  await page.waitForTimeout(3500);
  const b0 = net.broadcasts[0] ?? {};
  ok("Klik terakhir → TEPAT satu permintaan siaran (dicegat), jaringan signet + kata konfirmasi", net.broadcasts.length === 1 && b0.network === "signet" && b0.confirm === "SIARKAN" && /^[0-9a-f]+$/.test(b0.hex ?? ""), `${net.broadcasts.length} permintaan`);
  ok("Sesudah siaran: modal tertutup, mesin hijau “tersiar”, Data menampilkan txid", !(await page.locator("dialog.modal[open]").count()) && (await V.locator("#m3m-status").innerText()).includes("sudah disiarkan") && (await D.innerText()).includes(`Tersiar. txid ${b0.txid}`));
  ok("Kunci/mnemonic tidak pernah dikirim", !JSON.stringify(net.broadcasts).match(/mnemonic|xprv|tprv|seed/i) && Object.keys(b0).sort().join(",") === "confirm,hex,network,txid", Object.keys(b0).join(","));
  if (shots) await page.screenshot({ path: `${shots}/1440-m3m-tersiar.jpg`, type: "jpeg", quality: 75 });

  // ---------- Gambar ulang & meninggalkan level ----------
  await M.getByRole("checkbox", { name: /Sudah saya kerjakan/ }).first().check();
  await page.waitForTimeout(800);
  ok("Centang latihan (gambar ulang) → dompet & transaksi bertahan", (await V.locator(".lr-coin-row button").count()) === 2 && (await D.innerText()).includes("Tersiar") && await page.evaluate(() => document.querySelectorAll("#tb-review").length === 1));
  const v2 = await axe(page);
  ok("axe tanpa pelanggaran (halaman)", v2.length === 0, v2.join(", "));
  await page.goto(BASE + "#/");
  await page.waitForTimeout(1500);
  await page.goto(BASE + HASH);
  await ready(page);
  await page.waitForTimeout(1500);
  ok("Meninggalkan level membuang dompet uji (tidak dibawa ke halaman lain)", (await V.innerText()).includes("Belum ada dompet uji") && (await tags(page)).includes("Penambang"));
  ok("Semua permintaan hanya ke aplikasi sendiri (API ditiru)", reqs.every((u) => u.startsWith(BASE) || u.startsWith("data:") || u.startsWith("blob:")));
  ok("URL dan judul tab tanpa data dompet", !/tb1|abandon|xprv/.test(page.url() + (await page.title())));
  ok("Tanpa galat konsol/CSP", errors.length === 0, errors.slice(0, 3).join(" | ") + " " + net.unknown.join(", "));
  await ctx.close();
}
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await mock(page);
  await page.addInitScript(vis("medium", "reduced"));
  await page.goto(BASE + HASH);
  await ready(page);
  await page.waitForTimeout(1500);
  await page.locator("#m3m-demo").click();
  await page.waitForTimeout(500);
  const t = await tags(page);
  ok("Gerakan dikurangi: hasil peleburan langsung tampil", t.includes("Penerima") && t.includes("Kembalian"), t.join(" | "));
  await ctx.close();
}
{
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await mock(page);
  await page.addInitScript(vis());
  await page.goto(BASE + HASH);
  await page.waitForTimeout(3500);
  await page.locator("#m3m-demo").click();
  await page.waitForTimeout(3500);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok("Ponsel: tanpa luapan horizontal", over === 0, `${over}px`);
  if (shots) await page.screenshot({ path: `${shots}/375-m3m-tersusun.jpg`, type: "jpeg", quality: 75 });
  const v = await axe(page);
  ok("Ponsel: axe tanpa pelanggaran", v.length === 0, v.join(", "));
  await ctx.close();
}
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await mock(page);
  await page.addInitScript(vis("off"));
  await page.goto(BASE + HASH);
  await page.waitForTimeout(2000);
  await page.locator("#m3m-demo").click();
  await page.waitForTimeout(800);
  const label = await page.locator("#lr-visual .fallback-svg").getAttribute("aria-label");
  ok("Mode 2D: ilustrasi mesin dengan penerima, kembalian, dan fee", !!label && label.includes("penerima") && label.includes("kembalian") && label.includes("fee"), label ?? "");
  if (shots) await page.screenshot({ path: `${shots}/1440-m3m-2d.jpg`, type: "jpeg", quality: 75 });
  await ctx.close();
}
await browser.close();
const pass = results.filter(Boolean).length;
console.log(`\n${pass}/${results.length} lulus`);
process.exit(pass === results.length ? 0 : 1);
