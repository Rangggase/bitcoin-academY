// Label 3D tidak boleh saling menimpa: semua level, di desktop (1440×900) dan ponsel (emulasi Pixel 7, tab Visual).
// Ditambahkan setelah screenshot README memperlihatkan label "Entropi" dan "Checksum" bertumpuk di ponsel (M2 Pemula):
// salinan lokal placeLabels di berkas kunci belum menghindari tabrakan. Kini semua memakai src/ui/labelLayout.ts.
// Pakai: build produksi + `vite preview` 4173 (ACADEMY_API=http://127.0.0.1:8010), lalu
//   $env:PLAYWRIGHT_BROWSERS_PATH="0"; node tools/check-labels.mjs
import { readFileSync } from "node:fs";
import { chromium, devices } from "playwright";

const BASE = process.env.ACADEMY_URL ?? "http://127.0.0.1:4173/";
const META = JSON.parse(readFileSync(new URL("../src/content/meta.ts", import.meta.url), "utf8").replace(/^[\s\S]*?= \[/, "[").replace(/;\s*$/, ""));
const progress = JSON.stringify(Object.fromEntries(META.map((x) => [`${x.module}/${x.level}`, { quizBest: 1, checklist: Object.fromEntries(x.checklistIds.map((i) => [i, true])), exercises: Object.fromEntries(x.exerciseIds.map((i) => [i, true])) }])));
const b = await chromium.launch({ args: ["--enable-gpu", "--use-angle=d3d11", "--ignore-gpu-blocklist"] });
let pass = 0, total = 0, labelled = 0;
const errors = [];
for (const kind of ["desktop", "ponsel"]) {
  const ctx = await b.newContext(kind === "ponsel" ? { ...devices["Pixel 7"] } : { viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript((st) => localStorage.setItem("bitcoin-academy:progress:v1", st), progress);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e)));
  for (const x of META) {
    total++;
    await page.goto(`${BASE}#/modul/${x.module}/${x.level}`);
    const ready = await page.waitForFunction(() => { const c = document.querySelector("canvas.scene:not([hidden])"); return c?.dataset.warmMs && c.dataset.flying !== "true"; }, null, { timeout: 60000 }).then(() => true, () => false);
    if (kind === "ponsel") await page.locator("#lr-tab-visual").tap();
    await page.waitForTimeout(1800);
    const r = await page.evaluate(() => {
      const rs = [...document.querySelectorAll(".lr-labels > *")].filter((e) => !e.hidden && e.getBoundingClientRect().width > 0).map((e) => ({ t: e.textContent.slice(0, 28), r: e.getBoundingClientRect() }));
      const hits = [];
      for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) {
        const a = rs[i].r, c = rs[j].r;
        if (a.left < c.right - 1 && a.right > c.left + 1 && a.top < c.bottom - 1 && a.bottom > c.top + 1) hits.push(`${rs[i].t} ⟷ ${rs[j].t}`);
      }
      return { n: rs.length, hits };
    });
    if (r.n) labelled++;
    const ok = ready && !r.hits.length;
    if (ok) pass++;
    console.log(`${ok ? "✔" : "✘"} ${kind} ${x.module}/${x.level}: ${r.n} label${ready ? "" : " — ruang tidak siap"}${r.hits.length ? ` — bertumpuk: ${r.hits.join(" | ")}` : ""}`);
  }
  await ctx.close();
}
await b.close();
// Penjaga: pemeriksaan ini hanya bermakna bila memang ada label yang terlihat.
const enough = labelled >= total - 2;
if (!enough) console.log(`✘ hanya ${labelled} dari ${total} halaman yang menampilkan label`);
console.log(`galat halaman: ${errors.length}${errors.length ? ` — ${errors.slice(0, 2).join(" | ")}` : ""}`);
console.log(`\n${enough && !errors.length ? pass : 0}/${total} halaman tanpa label bertumpuk`);
process.exit(pass === total && enough && !errors.length ? 0 : 1);
