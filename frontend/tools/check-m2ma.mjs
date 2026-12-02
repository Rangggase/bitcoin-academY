// Uji visual Modul 2 Mahir (pengembangan saja): kurva eliptik ILUSTRASI di bidang mod 17 dan bilangan real;
// penjumlahan titik dan k·G langkah demi langkah; klik titik di canvas; axe; ponsel; gerakan dikurangi; 2D.
// Tidak ada kunci di visual ini. Semua /api ditiru. Pakai: `npx.cmd vite preview` lalu
// `$env:PLAYWRIGHT_BROWSERS_PATH="0"; node tools/check-m2ma.mjs [folder]`
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";

const BASE = process.env.ACADEMY_URL ?? "http://127.0.0.1:4173/";
const HASH = "#/modul/m2/mahir";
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
  "m2/pemula": { quizBest: 1, checklist: t(["c-alur", "c-cs", "c-rand", "c-pass", "c-tb"]), exercises: t(["e-buat", "e-nol", "e-salah", "e-pass"]) },
  "m2/menengah": { quizBest: 1, checklist: t(["c-hd", "c-hard", "c-path", "c-types", "c-xpub"]), exercises: t(["e-beda", "e-akun", "e-watch", "e-leak"]) },
};
const init = (quality = "medium", motion = "normal") => `localStorage.setItem("bitcoin-academy:visual:v1", JSON.stringify({ quality: "${quality}", motion: "${motion}", bloom: true, grain: false, parallax: false }));
  localStorage.setItem("bitcoin-academy:progress:v1", ${JSON.stringify(JSON.stringify(PROGRESS))});`;
const mock = (page) => page.route("**/api/**", (r) => r.fulfill(r.request().url().includes("/api/config") ? json({ network: "signet", networks: { signet: { label: "Signet (BIP325)", address_hrp: "tb", has_explorer: true, faucets: [], explorer_base: null } } }) : { status: 404, body: "{}" }));
const ready = (page) => page.waitForFunction(() => document.querySelector("canvas.scene:not([hidden])")?.dataset.room === "lv-m2-mahir", null, { timeout: 30000 });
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
  const V = page.locator("#lr-visual"), D = page.locator("#lr-data");
  const t0 = await tags(page);
  ok("Awal: mod 17, P + Q lengkap (P, Q, −R, R), berlabel ILUSTRASI", ["P", "Q", "−R", "R = P + Q"].every((x) => t0.includes(x)) && /ilustrasi/i.test(await V.innerText()), t0.join(" | "));
  ok("Zona Data: λ, x₃, y₃ dengan angka; (1,5) + (2,10) cocok dengan perhitungan", (await D.locator("#m2ma-r").innerText()).includes("= (1, 5) + (2, 10)") && /λ/.test(await D.innerText()) && (await D.innerText()).includes("✓"), await D.locator("#m2ma-r").innerText());
  if (shots) await page.screenshot({ path: `${shots}/1440-m2ma-mod-tambah.jpg`, type: "jpeg", quality: 75 });

  await V.locator("#m2ma-play").click();
  await page.waitForTimeout(400);
  const s0 = await V.locator("#m2ma-status").innerText();
  const tA = await tags(page);
  await page.waitForTimeout(2600);
  const s2 = await V.locator("#m2ma-status").innerText();
  if (shots) await page.screenshot({ path: `${shots}/1440-m2ma-langkah.jpg`, type: "jpeg", quality: 75 });
  await page.waitForTimeout(1500);
  const tB = await tags(page);
  ok("Putar: langkah 1 hanya P dan Q, lalu garis, −R, dan akhirnya pantulan R", s0.startsWith("Langkah 1/4") && !tA.includes("−R") && !tA.includes("R = P + Q") && /Langkah [23]\/4/.test(s2) && tB.includes("R = P + Q"), `${s0} → ${s2}`);
  await V.locator("#m2ma-prev").click();
  await page.waitForTimeout(1200);
  const tC = await tags(page);
  ok("◀ Langkah mundur: R hilang, −R tetap", tC.includes("−R") && !tC.includes("R = P + Q"), tC.join(" | "));

  // Garis tegak: P + (−P) = O
  await V.locator("#m2ma-q").selectOption({ label: "(1, 12)" });
  await page.waitForTimeout(1500);
  ok("(1,5) + (1,12) = O: garis tegak, label O (tak hingga)", (await tags(page)).includes("O (tak hingga)") && (await D.locator("#m2ma-r").innerText()).includes("= O"));
  // Menggandakan
  await V.locator("#m2ma-q").selectOption({ label: "(1, 5)" });
  await page.waitForTimeout(1500);
  ok("P = Q: garis singgung (λ = 3x²/2y)", (await D.innerText()).includes("3·1² / (2·5)") && (await V.locator("#m2ma-status").innerText()).includes("Langkah 4/4"));

  // Klik titik di canvas: titik berikutnya menjadi P
  const pBox = await page.locator(".lr-tag:not([hidden])", { hasText: /^P$/ }).first().boundingBox();
  const before = await V.locator("#m2ma-p").inputValue();
  // klik titik kurva lain: pakai posisi label Q dari pemilihan (3,0)? Cari titik dengan menyebar klik di sekitar kisi.
  const canvas = await page.locator("canvas.scene").boundingBox();
  let changed = false;
  for (let dx = -160; dx <= 160 && !changed; dx += 16) for (let dy = -160; dy <= 160 && !changed; dy += 16) {
    await page.mouse.click(pBox.x + pBox.width / 2 + dx, pBox.y + 40 + dy);
    changed = (await V.locator("#m2ma-p").inputValue()) !== before;
  }
  ok("Klik titik kurva di canvas → menjadi P", changed && canvas !== null, `P: ${before} → ${await V.locator("#m2ma-p").inputValue()}`);

  // k·G
  await V.getByRole("button", { name: "k·G" }).click();
  await V.locator("#m2ma-k").fill("6");
  await page.waitForTimeout(500);
  const steps = await D.locator(".lr-table tbody tr").count();
  ok("k = 6 = 110₂: 5 operasi (gandakan, tambah, gandakan, tambah, gandakan)", steps === 5 && (await D.innerText()).includes("110₂"), `${steps} baris`);
  for (let i = 0; i < 4; i++) { await V.locator("#m2ma-next").click(); await page.waitForTimeout(250); }
  await page.waitForTimeout(2200);
  const tk = await tags(page);
  ok("Langkah terakhir: 3·G digandakan menjadi 6·G; jejak 1·G, 2·G, 3·G berlabel", (await V.locator("#m2ma-status").innerText()).includes("3·G → 6·G") && ["1·G", "2·G", "3·G", "6·G"].every((x) => tk.includes(x)), tk.join(" | "));
  ok("Hasil 6·G sama dengan baris tabel kelipatan G", (await D.innerText()).includes(`6·G = ${(await D.locator("#m2ma-r").innerText()).split(" = ")[0]}`));
  if (shots) await page.screenshot({ path: `${shots}/1440-m2ma-kG.jpg`, type: "jpeg", quality: 75 });
  const order = await V.locator("#m2ma-k").getAttribute("max");
  await V.locator("#m2ma-k").fill(order);
  await page.waitForTimeout(300);
  for (let i = 0; i < 12; i++) { if (await V.locator("#m2ma-next").isDisabled()) break; await V.locator("#m2ma-next").click(); }
  await page.waitForTimeout(2200);
  ok(`k = orde G (${order}): langkah terakhir menghasilkan O`, (await D.locator("#m2ma-r").innerText()).includes("= O") && (await V.locator("#m2ma-status").innerText()).includes(`${order}·G`), `${await V.locator("#m2ma-status").innerText()} · ${await D.locator("#m2ma-r").innerText()}`);

  // Bilangan real
  await V.getByRole("button", { name: "Bilangan real (intuisi)" }).click();
  await page.waitForTimeout(2500);
  const tr = await tags(page);
  ok("Bilangan real: A + B = R di kurva, k·G dinonaktifkan dengan alasan", ["P", "Q", "−R", "R = P + Q"].every((x) => tr.includes(x)) && await V.getByRole("button", { name: "k·G" }).isDisabled() && (await D.locator("#m2ma-r").innerText()).includes("1,15"), `${tr.join(" | ")} · R ${await D.locator("#m2ma-r").innerText()}`);
  if (shots) await page.screenshot({ path: `${shots}/1440-m2ma-real.jpg`, type: "jpeg", quality: 75 });
  await V.locator("#m2ma-p").selectOption("D");
  await V.locator("#m2ma-q").selectOption("D");
  await page.waitForTimeout(1500);
  ok("Real: menggandakan D memakai garis singgung", (await D.innerText()).includes("3x²/2y"));
  for (const m of ["real", "mod"]) {
    if (m === "mod") await V.getByRole("button", { name: "Bidang mod 17" }).click();
    const v = await axe(page);
    ok(`axe tanpa pelanggaran (${m})`, v.length === 0, v.join(", "));
  }
  ok("Tidak ada permintaan ke luar", reqs.every((u) => u.startsWith(BASE) || u.startsWith("data:") || u.startsWith("blob:")));
  ok("Tanpa galat konsol/CSP", errors.length === 0, errors.slice(0, 3).join(" | "));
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
  await page.locator("#m2ma-play").click();
  await page.waitForTimeout(300);
  await page.locator("#m2ma-next").click().catch(() => undefined);
  await page.locator("#m2ma-play").click(); // hentikan
  for (let i = 0; i < 3; i++) await page.locator("#m2ma-next").click().catch(() => undefined);
  await page.waitForTimeout(400);
  const tg = await tags(page);
  ok("Gerakan dikurangi: langkah langsung tampil", tg.includes("R = P + Q"), tg.join(" | "));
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
  if (shots) await page.screenshot({ path: `${shots}/375-m2ma.jpg`, type: "jpeg", quality: 75 });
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
  const label = await page.locator("#lr-visual .fallback-svg").getAttribute("aria-label");
  ok("Mode 2D: ilustrasi kurva dengan P + Q = R", !!label && label.includes("(1, 5) + (2, 10) ="), label ?? "");
  if (shots) await page.screenshot({ path: `${shots}/1440-m2ma-2d.jpg`, type: "jpeg", quality: 75 });
  await ctx.close();
}
await browser.close();
const pass = results.filter(Boolean).length;
console.log(`\n${pass}/${results.length} lulus`);
process.exit(pass === results.length ? 0 : 1);
