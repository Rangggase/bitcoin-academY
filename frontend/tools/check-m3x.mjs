// Uji visual Modul 3 Expert (pengembangan saja): PSBT sebagai dokumen yang berpindah antar penanda tangan.
// Semua /api ditiru. Siaran ke "node regtest" DICEGAT page.route dan dijawab tiruan: tidak ada yang sampai ke node
// atau jaringan mana pun. Pakai: `npx.cmd vite preview` lalu `$env:PLAYWRIGHT_BROWSERS_PATH="0"; node tools/check-m3x.mjs [folder]`
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";

const BASE = process.env.ACADEMY_URL ?? "http://127.0.0.1:4173/";
const HASH = "#/modul/m3/expert";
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
  "m3/mahir": { quizBest: 1, checklist: t(["c-vsize", "c-pasar", "c-dust", "c-select", "c-rbf", "c-cpfp", "c-status"]), exercises: t(["e-size", "e-fee", "e-koin", "e-rbf", "e-cpfp", "e-lacak"]) },
};
const init = (quality = "medium", motion = "normal") => `localStorage.setItem("bitcoin-academy:visual:v1", JSON.stringify({ quality: "${quality}", motion: "${motion}", bloom: true, grain: false, parallax: false }));
  localStorage.setItem("bitcoin-academy:progress:v1", ${JSON.stringify(JSON.stringify(PROGRESS))});`;
const CONFIG = { network: "signet", networks: { signet: { label: "Signet (BIP325)", address_hrp: "tb", has_explorer: true, faucets: [], explorer_base: null } }, broadcast_enabled: true, broadcast_confirm_word: "SIARKAN" };
/** Tiruan semua /api. Siaran node dicatat dan dijawab tiruan (TIDAK diteruskan). */
const mock = async (page, sent) => {
  await page.route("**/api/**", (r) => {
    const u = r.request().url();
    if (u.includes("/api/config")) return r.fulfill(json(CONFIG));
    if (u.includes("/api/node/utxos/")) return r.fulfill(json({ address: "x", tip: 300, coins: [{ txid: "7a".repeat(32), vout: 0, value: 200000, height: 150, coinbase: false }], total: 200000 }));
    if (u.includes("/api/node/broadcast") || u.includes("/api/broadcast")) {
      sent.push({ url: u, body: r.request().postData() });
      const b = JSON.parse(r.request().postData() ?? "{}");
      return r.fulfill(json({ txid: b.txid, network: "regtest" }));
    }
    return r.fulfill({ status: 404, body: "{}" });
  });
};
const ready = (page) => page.waitForFunction(() => document.querySelector("canvas.scene:not([hidden])")?.dataset.room === "lv-m3-expert", null, { timeout: 30000 });
const tags = (page) => page.locator(".lr-tag:not([hidden])").allTextContents();

{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [], reqs = [], sent = [];
  page.on("console", (m) => { if (m.type() === "error" && !/404/.test(m.text())) errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("request", (r) => reqs.push(r.url()));
  await mock(page, sent);
  await page.addInitScript(init());
  await page.goto(BASE + HASH);
  await ready(page);
  await page.waitForTimeout(2500);
  const V = page.locator("#lr-visual"), D = page.locator("#lr-data"), M = page.locator("#psbt");
  const status = () => V.locator("#m3x-status").innerText();
  const t0 = await tags(page);
  ok("Awal: stasiun Creator, 3 penanda tangan, Combiner, Finalizer, node; tombol buat kunci", ["Creator + Updater", "Signer 1", "Signer 3", "Combiner", "Finalizer + Extractor"].every((x) => t0.includes(x)) && await V.locator("#m3x-keys").isVisible(), t0.join(" | "));

  await V.locator("#m3x-keys").click();
  await page.waitForTimeout(400);
  ok("Kunci dibuat lewat visual: Studio di Materi ikut punya alamat multisig; tombol buat kunci hilang", /^tb1q/.test(await M.locator("#ms-addr").innerText()) && await V.locator("#m3x-next").isVisible() && !(await V.locator("#m3x-keys").isVisible()));
  ok("Data: tiga penanda tangan dengan glif kunci PUBLIK dan urutan skrip", (await D.locator("svg.glyph").count()) === 3 && /Urutan skrip/.test(await D.innerText()));
  await V.locator("#m3x-next").click(); // Creator + Updater
  await page.waitForTimeout(1200);
  ok("Creator + Updater: dokumen induk tanpa cap", /Induk \(tanpa tanda tangan\)\s+Creator \+ Updater\s+tanpa cap/.test(await D.locator("#m3x-docs").innerText()) && /Dokumen induk siap/.test(await status()));
  await V.locator("#m3x-sign-1").click();
  await page.waitForTimeout(300);
  await V.locator("#m3x-sign-3").click();
  await page.waitForTimeout(1300);
  const docs1 = await D.locator("#m3x-docs").innerText();
  ok("Penanda tangan 1 dan 3: masing-masing salinan sendiri dengan satu cap; induk tetap tanpa cap", /Salinan 1\s+Penanda tangan 1\s+●1/.test(docs1) && /Salinan 3\s+Penanda tangan 3\s+●3/.test(docs1) && /tanpa cap/.test(docs1), docs1.replace(/\s+/g, " "));
  ok("Sinkron ke Materi: tombol Studio menandai penanda tangan 1 dan 3", (await M.locator("[data-signer='0']").innerText()).includes("✔") && (await M.locator("[data-signer='2']").innerText()).includes("✔") && !(await M.locator("[data-signer='1']").innerText()).includes("✔"));
  const tS = await tags(page);
  ok("Label 3D: penanda tangan yang sudah mencap bertanda ✍", tS.includes("Signer 1 ✍") && tS.includes("Signer 3 ✍") && tS.includes("Signer 2"), tS.join(" | "));
  if (shots) await page.screenshot({ path: `${shots}/1440-m3x-salinan.jpg`, type: "jpeg", quality: 75 });

  await M.locator("#ms-combine").click(); // dari Materi: visual harus ikut
  await page.waitForTimeout(1300);
  const tG = await tags(page);
  const docs2 = await D.locator("#m3x-docs").innerText();
  ok("Combiner (diklik di Materi): dokumen gabungan dengan 2/2 cap muncul di visual", tG.includes("Combiner · 2/2 cap") && /Gabungan\s+Combiner\s+●\d ●\d/.test(docs2), tG.join(" | "));
  const capOrder = docs2.match(/Gabungan\s+Combiner\s+●(\d) ●(\d)/);
  const idx = async (n) => Number(await D.locator("tbody tr", { has: page.locator(`#m3x-st-${n}`) }).locator("td").nth(2).innerText());
  ok("Cap di dokumen gabungan diurutkan menurut urutan kunci di skrip (BIP67)", !!capOrder && (await idx(Number(capOrder[1]))) < (await idx(Number(capOrder[2]))), capOrder?.slice(1).join(","));
  await V.locator("#m3x-final").click();
  await page.waitForTimeout(1300);
  const txid = (await M.locator("#ms-txid").innerText()).trim();
  ok("Finalizer + Extractor dari visual: txid sama dengan Studio, dokumen menjadi transaksi bersegel", /^[0-9a-f]{64}$/.test(txid) && (await D.locator("#m3x-final").innerText()).includes(txid) && /Transaksi final\s+Finalizer \+ Extractor/.test(await D.locator("#m3x-docs").innerText()));
  ok("Mode simulasi: tombol Tinjau siaran nonaktif, alasan tampil, tidak ada permintaan siaran", await V.locator("#m3x-review").isDisabled() && /Mode simulasi tidak menyiarkan/.test(await V.locator("#m3x-review-note").innerText()) && sent.length === 0);
  if (shots) await page.screenshot({ path: `${shots}/1440-m3x-final.jpg`, type: "jpeg", quality: 75 });

  // Ambang tidak tercapai
  await V.locator("#m3x-m").selectOption("3");
  await page.waitForTimeout(300);
  ok("Ganti skema 3-dari-3 di visual: Studio ikut, alur diulang", (await M.locator("#ms-m").inputValue()) === "3" && (await D.locator("#m3x-docs tbody tr").count()) === 0);
  await V.locator("#m3x-next").click();
  await V.locator("#m3x-sign-2").click();
  await V.locator("#m3x-combine").click();
  await page.waitForTimeout(1300);
  const tL = await tags(page);
  ok("Hanya 1 dari 3 cap: label 1/3 merah, Finalizer nonaktif di visual dan di Studio", tL.includes("Combiner · 1/3 cap") && await V.locator("#m3x-final").isDisabled() && await M.locator("#ms-final").isDisabled() && /Baru 1 dari 3 cap/.test(await status()), tL.join(" | "));
  if (shots) await page.screenshot({ path: `${shots}/1440-m3x-kurang.jpg`, type: "jpeg", quality: 75 });

  // Klik stasiun di kanvas: penanda tangan 1 (label di atas cincin → klik sedikit di bawahnya)
  const lab = page.locator(".lr-tag:not([hidden])", { hasText: /^Signer 1$/ });
  const bb = await lab.boundingBox();
  if (bb) await page.mouse.click(bb.x + bb.width / 2, bb.y + bb.height + 38);
  await page.waitForTimeout(800);
  ok("Klik cincin penanda tangan 1 di kanvas: salinan 1 dicap", (await M.locator("[data-signer='0']").innerText()).includes("✔"), bb ? "" : "label tidak ditemukan");

  // Keamanan dasar: URL/judul tanpa data
  ok("URL dan judul tidak memuat data dompet", page.url().endsWith(HASH) && !/[0-9a-f]{32}/.test(await page.title()));

  // ---------- Mode node regtest: siaran HANYA lewat modal dua langkah (dicegat) ----------
  await V.locator("#m3x-m").selectOption("2"); // ganti m = alamat baru, jadi muat koin SETELAHNYA
  await M.locator("#ms-mode").selectOption("node");
  await M.locator("#ms-load").click();
  await page.waitForTimeout(600);
  await V.locator("#m3x-quick").click();
  await page.waitForTimeout(1500);
  const tN = await tags(page);
  ok("Mode node: Coba cepat sampai final memakai koin dari node (tiruan); tombol Tinjau aktif; belum ada siaran", await V.locator("#m3x-review").isEnabled() && sent.length === 0 && tN.includes("Node regtest · tinjau dulu"), `${tN.join(" | ")} · ${await V.locator("#m3x-review-note").innerText()}`);
  await V.locator("#m3x-review").click();
  const dlg = page.locator("dialog.modal[open]");
  await dlg.waitFor({ timeout: 5000 });
  const go = dlg.getByRole("button", { name: "Siarkan sekarang" });
  const dlgText = await dlg.innerText();
  ok("Tinjau siaran membuka modal fokus penuh: jaringan regtest, penerima, jumlah, fee, total; scene diredupkan", /regtest \(node lokal Anda\)/.test(dlgText) && /Total keluar/.test(dlgText) && /bcrt1q/.test(dlgText) && await page.evaluate(() => document.body.classList.contains("modal-open")) && await go.isDisabled());
  if (shots) await page.screenshot({ path: `${shots}/1440-m3x-modal.jpg`, type: "jpeg", quality: 75 });
  await dlg.locator("#bc-chk").check();
  ok("Centang saja: tombol siarkan tetap nonaktif", await go.isDisabled() && sent.length === 0);
  await dlg.locator("#bc-chk").uncheck();
  await dlg.locator("#bc-word").fill("SIARKAN");
  ok("Kata saja: tombol siarkan tetap nonaktif", await go.isDisabled() && sent.length === 0);
  await go.click({ force: true }).catch(() => {});
  await page.waitForTimeout(300);
  ok("Klik paksa tombol nonaktif: tidak ada permintaan", sent.length === 0);
  await dlg.locator("#bc-chk").check();
  await go.click();
  await page.waitForTimeout(1500);
  const body = sent[0] ? JSON.parse(sent[0].body) : {};
  ok("Dua langkah lengkap: TEPAT satu permintaan ke /api/node/broadcast (dicegat), badan hanya hex, txid, confirm", sent.length === 1 && sent[0].url.includes("/api/node/broadcast") && Object.keys(body).sort().join(",") === "confirm,hex,txid" && body.confirm === "SIARKAN", `${sent.length} permintaan`);
  const tB = await tags(page);
  ok("Setelah siaran: dokumen pindah ke node, label tersiar, Studio menampilkan txid", tB.includes("Node regtest · tersiar") && /Masuk mempool node/.test(await M.locator("#ms-published").innerText()) && /Transaksi final\s+Node regtest lokal/.test(await D.locator("#m3x-docs").innerText()), tB.join(" | "));
  ok("Tidak ada siaran kedua dari visual setelah tersiar", await V.locator("#m3x-review").isDisabled() && sent.length === 1);
  if (shots) await page.screenshot({ path: `${shots}/1440-m3x-tersiar.jpg`, type: "jpeg", quality: 75 });

  const v = await axe(page);
  ok("axe tanpa pelanggaran", v.length === 0, v.join(", "));
  ok("Tidak ada permintaan ke luar", reqs.every((u) => u.startsWith(BASE) || u.startsWith("data:") || u.startsWith("blob:")));
  ok("Tanpa galat konsol/CSP", errors.length === 0, errors.slice(0, 3).join(" | "));

  // Meninggalkan level membuang kunci uji dan jembatan
  await page.goto(BASE + "#/modul/m3");
  await page.waitForTimeout(800);
  await page.goto(BASE + HASH);
  await ready(page);
  await page.waitForTimeout(1200);
  ok("Keluar lalu masuk lagi: kunci uji hilang, visual kembali ke awal", await V.locator("#m3x-keys").isVisible() && (await M.locator("#ms-gen").count()) === 1);
  await ctx.close();
}
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await mock(page, []);
  await page.addInitScript(init("medium", "reduced"));
  await page.goto(BASE + HASH);
  await ready(page);
  await page.waitForTimeout(1500);
  await page.locator("#m3x-keys").click();
  await page.locator("#m3x-quick").click();
  await page.waitForTimeout(400);
  const tg = await tags(page);
  ok("Gerakan dikurangi: dokumen langsung di tempatnya, alur lengkap", tg.includes("Combiner · 2/2 cap") && /Transaksi final/.test(await page.locator("#m3x-docs").innerText()), tg.join(" | "));
  await ctx.close();
}
{
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await mock(page, []);
  await page.addInitScript(init());
  await page.goto(BASE + HASH);
  await page.waitForTimeout(4000);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok("Ponsel: tanpa luapan horizontal", over === 0, `${over}px`);
  if (shots) await page.screenshot({ path: `${shots}/375-m3x.jpg`, type: "jpeg", quality: 75 });
  const v = await axe(page);
  ok("Ponsel: axe tanpa pelanggaran", v.length === 0, v.join(", "));
  await ctx.close();
}
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await mock(page, []);
  await page.addInitScript(init("off"));
  await page.goto(BASE + HASH);
  await page.waitForTimeout(2000);
  await page.locator("#m3x-keys").click();
  await page.locator("#m3x-quick").click();
  await page.waitForTimeout(400);
  const label = await page.locator("#lr-visual .fallback-svg").getAttribute("aria-label");
  ok("Mode 2D: ilustrasi alur PSBT dengan dokumen gabungan dan transaksi final", !!label && /alur PSBT 2-dari-3: \d+ dokumen; 2 salinan bertanda tangan; dokumen gabungan dengan 2 cap; transaksi final/.test(label), label ?? "");
  if (shots) await page.screenshot({ path: `${shots}/1440-m3x-2d.jpg`, type: "jpeg", quality: 75 });
  await ctx.close();
}
// Layar menengah dan jendela pendek: scene tidak tertutup, label tidak tumpang tindih, semua tombol terjangkau.
for (const [w, hgt] of [[710, 716], [1019, 477]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: hgt } });
  const page = await ctx.newPage();
  await mock(page, []);
  await page.addInitScript(init("medium", "reduced"));
  await page.goto(BASE + HASH);
  await ready(page);
  if (w < 900) await page.locator("#lr-tab-visual").click();
  await page.waitForTimeout(1200);
  let reach = true;
  try { await page.locator("#m3x-keys").click({ timeout: 5000 }); await page.locator("#m3x-quick").click({ timeout: 5000 }); } catch { reach = false; }
  await page.waitForTimeout(1200);
  const boxes = await page.locator(".lr-tag:not([hidden])").evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()));
  let ov = 0;
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) { const a = boxes[i], b = boxes[j]; if (a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top) ov++; }
  ok(`${w}×${hgt}: tombol terjangkau, ${boxes.length} label tanpa tumpang tindih`, reach && ov === 0 && boxes.length >= 3, `${ov} tumpang tindih`);
  if (shots) await page.screenshot({ path: `${shots}/${w}x${hgt}-m3x.jpg`, type: "jpeg", quality: 75 });
  await ctx.close();
}
await browser.close();
const pass = results.filter(Boolean).length;
console.log(`\n${pass}/${results.length} lulus`);
process.exit(pass === results.length ? 0 : 1);
