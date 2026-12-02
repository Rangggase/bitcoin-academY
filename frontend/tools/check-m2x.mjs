// Uji visual Modul 2 Expert (pengembangan saja): brankas multisig m-dari-3 dan penggabungan kunci Taproot.
// Kunci acak hanya di memori tab; visual hanya menerima data publik lewat jembatan vaultSession. Tidak ada jaringan
// (semua /api ditiru) dan tidak ada siaran. Pakai: `npx.cmd vite preview` lalu
// `$env:PLAYWRIGHT_BROWSERS_PATH="0"; node tools/check-m2x.mjs [folder]`
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";

const BASE = process.env.ACADEMY_URL ?? "http://127.0.0.1:4173/";
const HASH = "#/modul/m2/expert";
const shots = process.argv[2];
if (shots) mkdirSync(shots, { recursive: true });
const axeSrc = readFileSync(new URL("../node_modules/axe-core/axe.min.js", import.meta.url), "utf8");
const results = [];
const ok = (name, pass, detail = "") => { results.push(pass); console.log(`${pass ? "✔" : "✘"} ${name}${detail ? ` — ${detail}` : ""}`); };
const browser = await chromium.launch({ args: ["--enable-gpu", "--use-angle=d3d11", "--ignore-gpu-blocklist"] });
const axe = async (page) => { await page.evaluate(axeSrc); return page.evaluate(async () => (await window.axe.run(document, { resultTypes: ["violations"] })).violations.map((v) => `${v.id}(${v.impact})×${v.nodes.length}`)); };
const json = (body) => ({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
const t = (a) => Object.fromEntries(a.map((x) => [x, true]));
const PROGRESS = {
  "m2/pemula": { quizBest: 1, checklist: t(["c-alur", "c-cs", "c-rand", "c-pass", "c-tb"]), exercises: t(["e-buat", "e-nol", "e-salah", "e-pass"]) },
  "m2/menengah": { quizBest: 1, checklist: t(["c-hd", "c-hard", "c-path", "c-types", "c-xpub"]), exercises: t(["e-beda", "e-akun", "e-watch", "e-leak"]) },
  "m2/mahir": { quizBest: 1, checklist: t(["c-grup", "c-sign", "c-lows", "c-nonce", "c-enc", "c-pass"]), exercises: t(["e-toy", "e-kg", "e-sign", "e-nonce", "e-enc"]) } };
const init = (quality = "medium", motion = "normal") => `localStorage.setItem("bitcoin-academy:visual:v1", JSON.stringify({ quality: "${quality}", motion: "${motion}", bloom: true, grain: false, parallax: false }));
  localStorage.setItem("bitcoin-academy:progress:v1", ${JSON.stringify(JSON.stringify(PROGRESS))});`;
const mock = (page) => page.route("**/api/**", (r) => r.fulfill(r.request().url().includes("/api/config") ? json({ network: "signet", networks: { signet: { label: "Signet (BIP325)", address_hrp: "tb", has_explorer: true, faucets: [], explorer_base: null } } }) : { status: 404, body: "{}" }));
const ready = (page) => page.waitForFunction(() => document.querySelector("canvas.scene:not([hidden])")?.dataset.room === "lv-m2-expert", null, { timeout: 30000 });
const tags = (page) => page.locator(".lr-tag:not([hidden])").allTextContents();

{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [], reqs = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("request", (r) => reqs.push(r.url()));
  await mock(page);
  await page.addInitScript(init());
  await page.goto(BASE + HASH);
  await ready(page);
  await page.waitForTimeout(2500);
  const V = page.locator("#lr-visual"), D = page.locator("#lr-data"), M = page.locator("#lr-materi");
  const title0 = await page.title();
  const status = () => V.locator("#m2x-status").innerText();

  const t0 = await tags(page);
  ok("Awal: tiga kunci berlabel dan brankas 2-dari-3 terkunci", ["Alice", "Bob", "Carol", "2-dari-3 · terkunci"].every((x) => t0.includes(x)), t0.join(" | "));
  ok("Zona Data: tiga kunci dengan glif dan kunci publik; alamat P2WSH tb1q; skrip 2 … 3 OP_CHECKMULTISIG", (await D.locator("tbody svg.glyph").count()) === 3 && /tb1q[0-9a-z]{58}/.test(await D.innerText()) && /^OP_2 .* OP_3 OP_CHECKMULTISIG$/.test(await D.locator("#m2x-asm").innerText()));
  const addrM = (await M.innerText()).match(/Alamat P2WSH: (tb1q[0-9a-z]+)/)?.[1];
  ok("Alamat di zona Data sama dengan alamat di widget Materi", !!addrM && (await D.innerText()).includes(addrM), addrM ?? "");
  if (shots) await page.screenshot({ path: `${shots}/1440-m2x-awal.jpg`, type: "jpeg", quality: 75 });

  await V.locator("#m2x-next").click(); // Creator
  await V.locator("#m2x-next").click(); // Updater
  await page.waitForTimeout(300);
  ok("Creator + Updater lewat tombol visual: penanda tangan aktif", (await status()).includes("Siapa pun 2 dari 3") && !(await V.locator("#m2x-sign-Alice").isDisabled()), await status());
  await V.locator("#m2x-sign-Alice").click();
  await page.waitForTimeout(1500);
  ok("Alice menandatangani: token tanda tangan (label ✍), Data “tanda tangan sebagian ✔”, tombol Materi ikut nonaktif", (await tags(page)).includes("Alice ✍") && (await D.locator("#m2x-st-Alice").innerText()).includes("tanda tangan sebagian ✔") && await M.getByRole("button", { name: "3. Alice menandatangani" }).isDisabled());

  // Klik kunci Carol di canvas = Carol menandatangani.
  const cBox = await page.locator(".lr-tag:not([hidden])", { hasText: /^Carol$/ }).boundingBox();
  for (const dy of [-30, -45, -60, -20]) { if (await V.locator("#m2x-sign-Carol").isDisabled()) break; await page.mouse.click(cBox.x + cBox.width / 2, cBox.y + dy); await page.waitForTimeout(200); }
  ok("Klik kunci Carol di canvas → Carol menandatangani", (await D.locator("#m2x-st-Carol").innerText()).includes("✔"), await D.locator("#m2x-st-Carol").innerText());
  await V.locator("#m2x-next").click(); // Combiner
  await page.waitForTimeout(2500);
  const stA = await D.locator("#m2x-st-Alice").innerText(), stC = await D.locator("#m2x-st-Carol").innerText();
  ok("Combiner: kedua kunci masuk lubang kunci menurut urutan skrip", stA.startsWith("di lubang") && stC.startsWith("di lubang") && stA !== stC && (await status()).includes("lubang kunci"), `${stA} · ${stC}`);
  await V.locator("#m2x-next").click(); // Finalizer
  await page.waitForTimeout(4500);
  const tF = await tags(page);
  ok("Finalizer: kunci diputar, pintu terbuka, transaksi final (tidak disiarkan)", tF.includes("2-dari-3 · terbuka") && tF.includes("Transaksi final (tidak disiarkan)") && (await status()).startsWith("Brankas terbuka"), tF.join(" | "));
  const wit = await D.locator("#m2x-final").innerText();
  const vb = [...(await D.locator("#m2x-final").innerText()).matchAll(/(\d+) vB/g)].map((m) => Number(m[1]));
  ok("Witness akhir: ‹kosong› + 2 tanda tangan + witnessScript; jalur kunci Taproot lebih kecil", /‹kosong› · sig (Alice|Carol) · sig (Alice|Carol) · witnessScript/.test(wit) && vb.length === 2 && vb[1] < vb[0], vb.join(" vs "));
  const txidD = (await D.locator("#m2x-final code.hex").first().innerText()).slice(0, 8);
  ok("txid di Data sama dengan txid di widget Materi", (await M.innerText()).includes(`txid ${txidD}`), txidD);
  if (shots) await page.screenshot({ path: `${shots}/1440-m2x-terbuka.jpg`, type: "jpeg", quality: 75 });

  // Bertahan saat halaman digambar ulang (centang latihan), hilang saat level ditinggalkan.
  await M.locator("#latihan ~ label input").first().check();
  await page.waitForTimeout(800);
  ok("Mencentang latihan (halaman digambar ulang): brankas tetap terbuka, kunci sama", (await V.locator("#m2x-status").innerText()).startsWith("Brankas terbuka") && (await D.innerText()).includes(addrM));
  await M.locator("#latihan ~ label input").first().uncheck();
  await page.waitForTimeout(500);

  // Eksperimen: ubah output setelah ditandatangani.
  await V.locator("#m2x-tamper").check();
  await page.waitForTimeout(2500);
  const tT = await tags(page);
  ok("Ubah output setelah tanda tangan: lubang merah, pintu tertutup, status menjelaskan", tT.includes("2-dari-3 · tanda tangan tidak cocok") && (await status()).includes("tidak cocok"), tT.join(" | "));
  if (shots) await page.screenshot({ path: `${shots}/1440-m2x-rusak.jpg`, type: "jpeg", quality: 75 });

  // Sinkron dari Materi: Reset di widget → visual kembali terkunci.
  await M.getByRole("button", { name: "Reset" }).click();
  await page.waitForTimeout(1500);
  ok("Reset di widget Materi → visual kembali ke brankas terkunci", (await status()).includes("terkunci. Mulai dengan Creator") && (await tags(page)).includes("2-dari-3 · terkunci"));

  // 3-dari-3 dengan dua tanda tangan: Finalizer menolak.
  await V.locator("#m2x-m").selectOption("3");
  await V.locator("#m2x-next").click();
  await V.locator("#m2x-next").click();
  await V.locator("#m2x-sign-Alice").click();
  await V.locator("#m2x-sign-Bob").click();
  await V.locator("#m2x-next").click();
  await page.waitForTimeout(600);
  ok("3-dari-3 dengan dua tanda tangan: dua dari tiga lubang terisi", (await status()).includes("Baru 2 dari 3") && (await tags(page)).includes("3-dari-3 · terkunci"), await status());
  await V.locator("#m2x-next").click();
  await page.waitForTimeout(400);
  ok("Finalizer ditolak dengan pesan dari kode PSBT", (await status()).includes("Belum cukup tanda tangan"), await status());
  await V.locator("#m2x-m").selectOption("2");
  await V.locator("#m2x-quick").click();
  await page.waitForTimeout(3500);
  ok("Coba cepat: Alice + Carol, brankas terbuka", (await status()).startsWith("Brankas terbuka"), await status());

  // Schnorr & Taproot
  await V.locator("#m2x-mode-tap").click();
  await page.waitForTimeout(2500);
  const tp = await tags(page);
  ok("Taproot: P, t, akar, daun A/B, Q, dan label ILUSTRASI MuSig2", ["P · kunci internal", "Q = P + t·G · di rantai", "t = H(P ‖ akar)", "akar Merkle", "daun A", "daun B", "ILUSTRASI · MuSig2"].every((x) => tp.includes(x)), tp.join(" | "));
  const qD = await D.locator("#m2x-q").innerText();
  ok("Q di Data sama dengan Q di widget Taproot Materi; status jalur kunci valid", (await M.innerText()).includes(`Q = ${qD}`) && (await status()).includes("Valid ✔"), qD.slice(0, 16));
  ok("Data menjelaskan ILUSTRASI MuSig2 (bukan penjumlahan biasa, P di widget bukan dari tiga kunci)", /bukan penjumlahan biasa/.test(await D.locator("#m2x-musig").innerText()) && /tidak dihitung dari kunci Alice, Bob, dan Carol/.test(await D.locator("#m2x-musig").innerText()));
  if (shots) await page.screenshot({ path: `${shots}/1440-m2x-taproot.jpg`, type: "jpeg", quality: 75 });
  await V.locator("#m2x-path-skrip").click();
  await page.waitForTimeout(800);
  const ts = await tags(page);
  ok("Jalur skrip: daun A diungkap, daun B rahasia, control block, valid", ts.includes("daun A · diungkap") && ts.includes("daun B · rahasia") && /control block \(\d+ byte\).*Valid ✔/.test(await status()), await status());
  await V.locator("#m2x-tree").uncheck();
  await page.waitForTimeout(1200);
  const tn = await tags(page);
  ok("Tanpa pohon skrip: daun hilang, t = H(P), jalur skrip nonaktif, checkbox Materi ikut", tn.includes("t = H(P)") && !tn.some((x) => x.startsWith("daun")) && await V.locator("#m2x-path-skrip").isDisabled() && !(await M.locator("#tp-tree").isChecked()));
  await V.locator("#m2x-tree").check();
  await page.waitForTimeout(500);
  for (const m of ["taproot", "multisig"]) {
    if (m === "multisig") { await V.locator("#m2x-mode-ms").click(); await page.waitForTimeout(800); }
    const v = await axe(page);
    ok(`axe tanpa pelanggaran (${m})`, v.length === 0, v.join(", "));
  }
  ok("Judul tab dan URL tidak berubah (tidak ada kunci di sana)", (await page.title()) === title0 && page.url() === BASE + HASH, `${await page.title()} · ${page.url()}`);
  ok("Tidak ada permintaan ke luar", reqs.every((u) => u.startsWith(BASE) || u.startsWith("data:") || u.startsWith("blob:")));
  ok("Tanpa galat konsol/CSP", errors.length === 0, errors.slice(0, 3).join(" | "));

  // Meninggalkan level: widget dan kuncinya dibuang.
  await page.goto(BASE + "#/modul/m2");
  await page.waitForTimeout(800);
  await page.goto(BASE + HASH);
  await ready(page);
  await page.waitForTimeout(1200);
  ok("Kembali ke level: brankas baru (kunci baru, terkunci)", (await V.locator("#m2x-status").innerText()).includes("terkunci") && !(await page.locator("#lr-data").innerText()).includes(addrM));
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
  await page.locator("#m2x-quick").click();
  await page.waitForTimeout(500);
  const tg = await tags(page);
  ok("Gerakan dikurangi: brankas langsung terbuka", tg.includes("2-dari-3 · terbuka"), tg.join(" | "));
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
  if (shots) await page.screenshot({ path: `${shots}/375-m2x.jpg`, type: "jpeg", quality: 75 });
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
  await page.locator("#m2x-quick").click();
  await page.waitForTimeout(500);
  const label = await page.locator("#lr-visual .fallback-svg").getAttribute("aria-label");
  ok("Mode 2D: ilustrasi brankas 2-dari-3 terbuka", !!label && label.includes("2 dari 2 lubang kunci terisi; pintu terbuka"), label ?? "");
  if (shots) await page.screenshot({ path: `${shots}/1440-m2x-2d.jpg`, type: "jpeg", quality: 75 });
  await ctx.close();
}
await browser.close();
const pass = results.filter(Boolean).length;
console.log(`\n${pass}/${results.length} lulus`);
process.exit(pass === results.length ? 0 : 1);
