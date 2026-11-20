// Uji UI end-to-end (pengembangan saja) terhadap build produksi (CSP aktif): axe, keyboard, modal, kolom rahasia,
// command palette, galat konsol. Tidak ada permintaan penyiaran: modal siaran di katalog adalah DEMO tanpa jaringan.
// Pakai: `npx.cmd vite preview` lalu `$env:PLAYWRIGHT_BROWSERS_PATH="0"; node tools/check-ui.mjs`
import { readFileSync } from "node:fs";
import { chromium } from "playwright";

const BASE = process.env.ACADEMY_URL ?? "http://127.0.0.1:4173/";
const axeSrc = readFileSync(new URL("../node_modules/axe-core/axe.min.js", import.meta.url), "utf8");
const results = [];
const ok = (name, pass, detail = "") => { results.push({ name, pass, detail }); console.log(`${pass ? "✔" : "✘"} ${name}${detail ? ` — ${detail}` : ""}`); };

const browser = await chromium.launch({ args: ["--enable-gpu", "--use-angle=d3d11", "--ignore-gpu-blocklist"] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
const page = await ctx.newPage();
const consoleErrors = [];
page.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text()); });
page.on("pageerror", (e) => consoleErrors.push(String(e)));
const requests = [];
page.on("request", (r) => requests.push(r.url()));

const go = async (hash, wait = 1200) => { await page.goto(BASE + hash); await page.waitForTimeout(wait); };
const axe = async () => {
  // Disuntikkan lewat protokol DevTools (bukan <script> inline), sehingga CSP halaman tetap utuh dan tetap diuji.
  await page.evaluate(axeSrc);
  return page.evaluate(async () => (await window.axe.run(document, { resultTypes: ["violations"] })).violations.map((v) => `${v.id}(${v.impact})×${v.nodes.length}`));
};

// 1. axe di semua rute utama
for (const r of ["#/", "#/katalog", "#/glosarium", "#/glosarium/Hash", "#/keamanan", "#/modul/m1", "#/modul/m1/pemula", "#/modul/m3"]) {
  await go(r, r === "#/" ? 3500 : 1500);
  const v = await axe();
  ok(`axe tanpa pelanggaran: ${r}`, v.length === 0, v.join(", "));
}

// 2. Tab: navigasi panah, Home/End, satu tab di urutan Tab
await go("#/katalog", 1500);
const tab0 = page.getByRole("tab", { name: "Materi" });
await tab0.focus();
await page.keyboard.press("ArrowRight");
let sel = await page.evaluate(() => document.activeElement?.textContent + "|" + document.activeElement?.getAttribute("aria-selected"));
ok("Tab: panah kanan memindah fokus dan memilih", sel === "Visual|true", sel);
await page.keyboard.press("End");
sel = await page.evaluate(() => document.activeElement?.textContent);
await page.keyboard.press("Home");
const sel2 = await page.evaluate(() => document.activeElement?.textContent);
ok("Tab: End/Home ke ujung", sel === "Data" && sel2 === "Materi", `${sel}/${sel2}`);
const tabbable = await page.evaluate(() => [...document.querySelectorAll('[role="tab"]')].filter((t) => t.tabIndex === 0).length);
ok("Tab: hanya satu tab dalam urutan Tab (roving tabindex)", tabbable === 1, String(tabbable));

// 3. Modal: fokus masuk, Esc menutup, fokus kembali ke pembuka
const opener = page.getByRole("button", { name: "Buka modal contoh" });
await opener.click();
const inDialog = await page.evaluate(() => !!document.activeElement?.closest("dialog[open]"));
await page.keyboard.press("Escape");
await page.waitForTimeout(200);
const back = await page.evaluate(() => document.activeElement?.textContent);
ok("Modal: fokus di dalam, Esc menutup, fokus kembali", inDialog && back?.includes("Buka modal contoh"), `inDialog=${inDialog}, fokus=${back}`);

// 4. Konfirmasi siaran: dua langkah wajib
await page.getByRole("button", { name: "Buka konfirmasi siaran (DEMO)" }).click();
const go1 = await page.locator("dialog[open] .btn.moment").isDisabled();
await page.locator("#bc-chk").check();
const go2 = await page.locator("dialog[open] .btn.moment").isDisabled();
await page.locator("#bc-word").fill("siarkan");
const go3 = await page.locator("dialog[open] .btn.moment").isDisabled();
await page.locator("#bc-word").fill("SIARKAN");
const go4 = await page.locator("dialog[open] .btn.moment").isDisabled();
await page.locator("dialog[open] .btn.moment").click();
await page.waitForTimeout(300);
const demoOk = await page.getByText("DEMO selesai").isVisible();
ok("Konfirmasi siaran: nonaktif sampai centang + kata persis (huruf besar)", go1 && go2 && go3 && !go4 && demoOk, `${go1},${go2},${go3},${go4},${demoOk}`);

// 5. Kolom rahasia: isi tidak ada di DOM sebelum Tampilkan
const before = await page.evaluate(() => document.body.innerText.includes("abandon abandon") || document.body.innerHTML.includes("abandon abandon"));
await page.locator(".secret-field button").click();
const shown = await page.evaluate(() => document.body.innerText.includes("abandon abandon"));
await page.locator(".secret-field button").click();
const after = await page.evaluate(() => document.body.innerHTML.includes("abandon abandon"));
const titleClean = !(await page.title()).includes("abandon") && !page.url().includes("abandon");
ok("Kolom rahasia: tidak di DOM sebelum Tampilkan, hilang lagi saat Sembunyikan, tidak di judul/URL", !before && shown && !after && titleClean, `${before},${shown},${after},${titleClean}`);

// 6. Command palette: Ctrl+K, cari, Enter
await page.keyboard.press("Control+k");
const open = await page.locator("dialog.palette[open]").isVisible();
await page.keyboard.type("merkle root");
await page.keyboard.press("Enter");
await page.waitForTimeout(800);
const prefill = await page.locator("#cari").inputValue().catch(() => "");
ok("Command palette: Ctrl+K → cari → Enter membuka glosarium terisi", open && page.url().includes("#/glosarium/") && prefill === "Merkle root", `${page.url()} | ${prefill}`);

// 7. Badge jaringan uji di setiap halaman
for (const r of ["#/", "#/katalog", "#/modul/m2"]) {
  await go(r, 900);
  const vis = await page.locator(".net-badge").isVisible();
  ok(`Badge TESTNET terlihat: ${r}`, vis);
}

// 8. Tidak ada galat konsol (termasuk pelanggaran CSP) dan tidak ada permintaan ke /api/broadcast atau host luar
ok("Tanpa galat konsol/CSP", consoleErrors.length === 0, consoleErrors.slice(0, 3).join(" | "));
const external = requests.filter((u) => !u.startsWith(BASE.replace(/\/$/, "")) && !u.startsWith("data:") && !u.startsWith("blob:"));
ok("Tanpa permintaan ke host luar", external.length === 0, external.slice(0, 3).join(", "));
ok("Tanpa permintaan penyiaran", !requests.some((u) => u.includes("broadcast")));

await browser.close();
const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} lulus`);
process.exit(failed.length ? 1 : 0);
