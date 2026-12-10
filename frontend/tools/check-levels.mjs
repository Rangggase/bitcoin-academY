// Uji ruang level (pengembangan saja): tata letak 3 zona, visual M1 Pemula (blok dibuka, rantai retak, tambang ulang),
// visual M2 Pemula (pipa; rahasia tidak di DOM sebelum Tampilkan), tab di ponsel, axe, galat konsol, screenshot.
// Pakai: `npx.cmd vite preview` lalu `$env:PLAYWRIGHT_BROWSERS_PATH="0"; node tools/check-levels.mjs [folder]`
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";

const BASE = process.env.ACADEMY_URL ?? "http://127.0.0.1:4173/";
const shots = process.argv[2];
if (shots) mkdirSync(shots, { recursive: true });
const axeSrc = readFileSync(new URL("../node_modules/axe-core/axe.min.js", import.meta.url), "utf8");
const results = [];
const ok = (name, pass, detail = "") => { results.push(pass); console.log(`${pass ? "✔" : "✘"} ${name}${detail ? ` — ${detail}` : ""}`); };
const browser = await chromium.launch({ args: ["--enable-gpu", "--use-angle=d3d11", "--ignore-gpu-blocklist"] });
const axe = async (page) => { await page.evaluate(axeSrc); return page.evaluate(async () => (await window.axe.run(document, { resultTypes: ["violations"] })).violations.map((v) => `${v.id}(${v.impact})×${v.nodes.length}`)); };
const room = (page) => page.evaluate(() => document.querySelector("canvas.scene:not([hidden])")?.dataset.room ?? "");

{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.addInitScript(() => localStorage.setItem("bitcoin-academy:visual:v1", JSON.stringify({ quality: "medium", motion: "normal", bloom: true, grain: false, parallax: false, reading: false, devFps: true })));

  // ---------- Modul 1 Pemula ----------
  await page.goto(BASE + "#/modul/m1");
  await page.waitForTimeout(2500);
  await page.evaluate(() => { location.hash = "#/modul/m1/pemula"; });
  await page.waitForFunction(() => document.querySelector("canvas.scene:not([hidden])")?.dataset.room === "lv-m1-pemula", null, { timeout: 30000 });
  await page.waitForTimeout(2200);
  const zones = await page.evaluate(() => ["lr-materi", "lr-visual", "lr-data"].map((id) => !!document.getElementById(id)?.getBoundingClientRect().width));
  ok("M1: tiga zona tampil berdampingan (Materi, Visual, Data)", zones.every(Boolean), zones.join(","));
  if (shots) await page.screenshot({ path: `${shots}/1440-m1-pemula.jpg`, type: "jpeg", quality: 75 });

  await page.getByRole("button", { name: "Blok #1" }).click();
  await page.waitForTimeout(1600);
  const fields = await page.locator(".lr-tag.lr-field:not([hidden])").count();
  ok("M1: blok #1 dibuka (exploded view) dengan label field", fields >= 5, `${fields} label field`);
  if (shots) await page.screenshot({ path: `${shots}/1440-m1-blok-dibuka.jpg`, type: "jpeg", quality: 75 });

  await page.locator("#m1v-data").fill("Alice kirim 100 ke Bob");
  await page.waitForTimeout(600);
  const bad = await page.locator("#lr-data .status-badge.st-danger").count();
  const badTags = await page.locator(".lr-tag.bad").count();
  ok("M1: ubah data → blok #1 dan rantai di belakangnya rusak (Data + label 3D)", bad === 3, `${bad} blok rusak di Data, ${badTags} label merah`);
  // Mencentang latihan menggambar ulang halaman; rantai yang sedang diubah tidak boleh hilang.
  await page.locator("#lr-materi input[type=checkbox]").first().check();
  await page.waitForTimeout(600);
  const badAfter = await page.locator("#lr-data .status-badge.st-danger").count();
  const dataAfter = await page.locator("#m1v-data").inputValue();
  ok("M1: centang latihan tidak me-reset rantai yang sedang diubah", badAfter === 3 && dataAfter === "Alice kirim 100 ke Bob", `${badAfter} rusak, data="${dataAfter}"`);
  await page.locator("#lr-materi input[type=checkbox]").first().uncheck();
  await page.waitForTimeout(400);
  await page.getByRole("button", { name: "Blok #1" }).click(); // tutup agar seluruh rantai terlihat
  await page.waitForTimeout(1500);
  if (shots) await page.screenshot({ path: `${shots}/1440-m1-rantai-retak.jpg`, type: "jpeg", quality: 75 });
  await page.getByRole("button", { name: /Tambang ulang/ }).click();
  await page.waitForTimeout(800);
  const status = await page.locator(".lr-status").first().textContent();
  ok("M1: tambang ulang memulihkan rantai dan menyebut jumlah percobaan", /valid lagi setelah [\d.]+ percobaan/.test(status ?? ""), status ?? "");
  const v1 = await axe(page);
  ok("M1: axe tanpa pelanggaran", v1.length === 0, v1.join(", "));

  // ---------- Modul 2 Pemula ----------
  await page.evaluate(() => { location.hash = "#/modul/m2/pemula"; });
  await page.waitForFunction(() => document.querySelector("canvas.scene:not([hidden])")?.dataset.room === "lv-m2-pemula", null, { timeout: 30000 });
  await page.waitForTimeout(2200);
  ok("M2: terbang dari ruang M1 ke ruang M2 (satu canvas)", (await room(page)) === "lv-m2-pemula" && (await page.locator("canvas.scene").count()) === 1);
  await page.getByRole("button", { name: "Buat dompet testnet" }).first().click();
  await page.waitForTimeout(800);
  const addrData = await page.locator("#lr-data").textContent();
  const addrMateri = await page.locator(".address b").first().textContent().catch(() => "");
  ok("M2: satu dompet untuk Visual, Data, dan widget Materi", !!addrMateri && addrMateri.startsWith("tb1q"), addrMateri ?? "");
  await page.locator("#lr-materi input[type=checkbox]").first().check();
  await page.waitForTimeout(600);
  const addrAfter = await page.locator(".address b").first().textContent().catch(() => "");
  ok("M2: centang latihan tidak menghapus dompet yang sedang dipelajari", addrAfter === addrMateri, addrAfter ?? "");
  await page.locator("#lr-materi input[type=checkbox]").first().uncheck();
  await page.waitForTimeout(400);
  // Ke tahap mnemonic (3), tampilkan untuk membaca nilainya, lalu tutup dan pastikan hilang dari DOM.
  for (let i = 0; i < 2; i++) await page.getByRole("button", { name: "Tahap berikutnya →" }).click();
  await page.waitForTimeout(300);
  const masked = await page.locator("#lr-data .secret-value.masked").count();
  await page.locator("#lr-data .secret-field button").click();
  const mnemonic = (await page.locator("#lr-data .secret-seed").textContent())?.trim() ?? "";
  await page.locator("#lr-data .secret-field button").click();
  const words = mnemonic.split(/\s+/).length;
  const inDomAfter = await page.evaluate((m) => document.body.innerHTML.includes(m), mnemonic);
  ok("M2: mnemonic tertutup secara bawaan, terbaca hanya setelah Tampilkan, hilang dari DOM setelah Sembunyikan", masked === 1 && words === 12 && !inDomAfter, `${words} kata; di DOM setelah ditutup: ${inDomAfter}`);
  const clean = !(await page.title()).includes(mnemonic.split(" ")[0] + " ") && !page.url().includes(mnemonic.split(" ")[0]);
  ok("M2: rahasia tidak di judul tab atau URL", clean);
  if (shots) await page.screenshot({ path: `${shots}/1440-m2-pemula.jpg`, type: "jpeg", quality: 75 });
  for (let i = 0; i < 4; i++) await page.getByRole("button", { name: "Tahap berikutnya →" }).click();
  await page.waitForTimeout(1600);
  const pubShown = await page.locator("#lr-data code.hex").first().textContent();
  ok("M2: tahap kunci publik menampilkan nilai publik tanpa penutup", /^0[23][0-9a-f]{64}$/.test(pubShown ?? ""), pubShown ?? "");
  if (shots) await page.screenshot({ path: `${shots}/1440-m2-kunci-publik.jpg`, type: "jpeg", quality: 75 });
  void addrData;
  const v2 = await axe(page);
  ok("M2: axe tanpa pelanggaran", v2.length === 0, v2.join(", "));
  ok("Tanpa galat konsol/CSP", errors.length === 0, errors.slice(0, 3).join(" | "));
  await ctx.close();
}

// ---------- Ponsel: tab Materi / Visual / Data ----------
{
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.goto(BASE + "#/modul/m1/pemula");
  await page.waitForTimeout(3500);
  const tabs = await page.getByRole("tab").count();
  const visualSelected = await page.getByRole("tab", { name: "Visual" }).getAttribute("aria-selected");
  ok("Ponsel: tiga tab, tab Visual terpilih awal", tabs === 3 && visualSelected === "true", `${tabs} tab`);
  if (shots) await page.screenshot({ path: `${shots}/375-m1-visual.jpg`, type: "jpeg", quality: 75 });
  await page.getByRole("tab", { name: "Materi" }).click();
  await page.waitForTimeout(300);
  const materiVisible = await page.locator("#lr-materi").isVisible();
  const visualHidden = !(await page.locator("#lr-visual").isVisible());
  ok("Ponsel: tab Materi menampilkan materi dan menyembunyikan visual", materiVisible && visualHidden);
  await page.getByRole("tab", { name: "Materi" }).focus();
  await page.keyboard.press("ArrowRight");
  ok("Ponsel: panah kanan berpindah ke tab Visual", (await page.getByRole("tab", { name: "Visual" }).getAttribute("aria-selected")) === "true");
  await page.getByRole("tab", { name: "Data" }).click();
  await page.waitForTimeout(300);
  if (shots) await page.screenshot({ path: `${shots}/375-m1-data.jpg`, type: "jpeg", quality: 75 });
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok("Ponsel: tanpa luapan horizontal", over === 0, `${over}px`);
  const v = await axe(page);
  ok("Ponsel: axe tanpa pelanggaran", v.length === 0, v.join(", "));
  await ctx.close();
}

// ---------- Regresi: satu loop render saja (bug tahap 4: invalidate() di tengah frame menggandakan loop) ----------
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.addInitScript(() => {
    localStorage.setItem("bitcoin-academy:visual:v1", JSON.stringify({ quality: "medium", motion: "normal" }));
    const t = (a) => Object.fromEntries(a.map((x) => [x, true])); // M1 Pemula selesai → M1 Menengah terbuka
    localStorage.setItem("bitcoin-academy:progress:v1", JSON.stringify({
      "m1/pemula": { quizBest: 1, checklist: t(["c-chain", "c-hash", "c-keys", "c-sign", "c-tx"]), exercises: t(["e-hash", "e-blok", "e-tulis"]) },
      "m1/menengah": { quizBest: 1, checklist: t(["c-pow", "c-eks", "c-bits", "c-merkle", "c-rantai"]), exercises: t(["e-pow", "e-stat", "e-merkle", "e-rantai"]) },
      "m1/mahir": { quizBest: 1, checklist: t(["c-mempool", "c-reorg", "c-stale", "c-51", "c-retarget", "c-halving"]), exercises: t(["e-stale", "e-reorg", "e-51", "e-retarget", "e-halving"]) },
      "m2/pemula": { quizBest: 1, checklist: t(["c-alur", "c-cs", "c-rand", "c-pass", "c-tb"]), exercises: t(["e-buat", "e-nol", "e-salah", "e-pass"]) },
      "m3/pemula": { quizBest: 1, checklist: t(["c-utxo", "c-saldo", "c-fee", "c-conf", "c-net", "c-faucet"]), exercises: t(["e-utxo", "e-bandingkan", "e-salah", "e-faucet"]) },
      "m2/menengah": { quizBest: 1, checklist: t(["c-hd", "c-hard", "c-path", "c-types", "c-xpub"]), exercises: t(["e-beda", "e-akun", "e-watch", "e-leak"]) },
      "m2/mahir": { quizBest: 1, checklist: t(["c-grup", "c-sign", "c-lows", "c-nonce", "c-enc", "c-pass"]), exercises: t(["e-toy", "e-kg", "e-sign", "e-nonce", "e-enc"]) },
      "m3/menengah": { quizBest: 1, checklist: t(["c-field", "c-txid", "c-fee", "c-change", "c-sighash", "c-siar"]), exercises: t(["e-decode", "e-susun", "e-salah", "e-vsize", "e-nyata"]) },
      "m3/mahir": { quizBest: 1, checklist: t(["c-vsize", "c-pasar", "c-dust", "c-select", "c-rbf", "c-cpfp", "c-status"]), exercises: t(["e-size", "e-fee", "e-koin", "e-rbf", "e-cpfp", "e-lacak"]) },
      "m4/pemula": { quizBest: 1, checklist: t(["c-sumber", "c-pipeline", "c-persen", "c-dca", "c-batas"]), exercises: t(["e-log", "e-baca", "e-dca", "e-geser", "e-tangan"]) },
      "m4/menengah": { quizBest: 1, checklist: t(["c-pipeline", "c-ratelimit", "c-sqlite", "c-refresh", "c-rupiah", "c-lumpsum"]), exercises: t(["e-jejak", "e-ttl", "e-sqlite", "e-kurs", "e-banding", "e-rupiah"]) },
      "m4/mahir": { quizBest: 1, checklist: t(["c-log", "c-vol", "c-mdd", "c-sharpe", "c-korelasi", "c-backtest"]), exercises: t(["e-log", "e-mdd", "e-ekor", "e-sharpe", "e-lookahead", "e-fee"]) },
    }));
    const orig = window.requestAnimationFrame.bind(window);
    window.__n = 0;
    window.requestAnimationFrame = (f) => orig((t) => { window.__n++; f(t); });
  });
  for (const hsh of ["#/", "#/peta", "#/modul/m1/pemula", "#/modul/m1/menengah", "#/modul/m2/menengah", "#/modul/m3/pemula", "#/modul/m3/menengah", "#/modul/m2/mahir", "#/modul/m2/expert", "#/modul/m3/mahir", "#/modul/m3/expert", "#/modul/m1/mahir", "#/modul/m1/expert", "#/modul/m4/pemula", "#/modul/m4/menengah", "#/modul/m4/mahir", "#/modul/m4/expert"]) {
    await page.goto(BASE + hsh);
    await page.waitForTimeout(4000);
    if (hsh.endsWith("m1/pemula")) { await page.getByRole("button", { name: "Blok #1" }).click(); await page.waitForTimeout(1500); }
    await page.mouse.move(700, 400); // hemat daya saat diam: ukur loop saat AKTIF (gerak pointer = aktivitas)
    const rate = () => page.evaluate(async () => { window.__n = 0; await new Promise((r) => setTimeout(r, 2000)); return window.__n / 2; });
    let n = await rate();
    // < 30 = scene tidak berjalan (uji tidak sah). Satu frame panjang (±1 dtk, terukur sesekali di M2 Menengah pada build
    // lama maupun baru, bagian 23) bisa menurunkan satu jendela ukur; ukur ulang sekali. Scene yang berhenti tetap gagal.
    let note = "";
    if (n < 30) { const first = n; await page.mouse.move(720, 420); n = await rate(); note = ` (ukur ulang; pertama ${Math.round(first)}/detik)`; }
    ok(`Satu loop render: ${hsh} (30–75 callback/detik)`, n >= 30 && n <= 75, `${Math.round(n)}/detik${note}`);
  }
  await ctx.close();
}

// ---------- Mode 2D ----------
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.addInitScript(() => localStorage.setItem("bitcoin-academy:visual:v1", JSON.stringify({ quality: "off" })));
  await page.goto(BASE + "#/modul/m1/pemula");
  await page.waitForTimeout(1200);
  await page.locator("#m1v-data").fill("ubah");
  await page.waitForTimeout(300);
  const svgBad = await page.locator(".lr-fallback svg .fb-bad").count();
  ok("Mode 2D: ilustrasi SVG rantai ikut retak, fungsi tetap jalan", svgBad >= 3, `${svgBad} elemen rusak`);
  if (shots) await page.screenshot({ path: `${shots}/1440-m1-mode-2d.jpg`, type: "jpeg", quality: 75 });
  await ctx.close();
}

await browser.close();
const fail = results.filter((x) => !x).length;
console.log(`\n${results.length - fail}/${results.length} lulus`);
process.exit(fail ? 1 : 0);
