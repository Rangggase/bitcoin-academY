// Halaman level dan capstone: dimuat malas (import() dari main.ts) bersama semua widget, visual level, dan kode
// kriptografi edukatif, supaya landing, peta, dan glosarium tidak mengunduh dan mengevaluasinya.
import { requirementsOf } from "../content/registry";
import { getLevel } from "../content/levels";
import { type CapstoneStore, LEVEL_LABEL, PASS_MARK, type LevelId, type ModuleId, type ProgressStore } from "../progress/store";
import { behind, h, trusted } from "./dom";
import { bar, eduBanner, levelSceneId, notFound, pct } from "./pages";
import { type LevelRoomMemory, type LevelVisual, levelRoom } from "../modules/level/levelRoom";
import { m1Visual } from "../modules/level/m1Visual";
import { m1mVisual } from "../modules/level/m1mVisual";
import { m3Visual } from "../modules/level/m3Visual";
import { m3mVisual } from "../modules/level/m3mVisual";
import { m2maVisual } from "../modules/level/m2maVisual";
import { m2xVisual } from "../modules/level/m2xVisual";
import { m3maVisual } from "../modules/level/m3maVisual";
import { m3xVisual } from "../modules/level/m3xVisual";
import { m1maVisual } from "../modules/level/m1maVisual";
import { m4mVisual } from "../modules/level/m4mVisual";
import { m4aVisual } from "../modules/level/m4aVisual";
import { m4xVisual } from "../modules/level/m4xVisual";
import { m4pVisual } from "../modules/level/m4pVisual";
import { m1xVisual } from "../modules/level/m1xVisual";
import type { Stage } from "../three/stage";
import { m2Visual } from "./walletWidgets";
import { m2mVisual } from "./hdWidgets";
import { gradeQuiz } from "../content/quiz";
import type { LevelContent } from "../content/types";
import { type Scope, disposeScope, withScope } from "./lifecycle";

// Visual level dipakai ulang selama pengguna tetap di level yang sama (mencentang latihan menggambar ulang halaman,
// tetapi rantai yang sedang diubah atau dompet yang sudah dibuat tidak boleh hilang).
// Semua widget Materi juga disimpan di sini, supaya keadaannya (dompet uji, transaksi tersusun, isian pengguna) tidak
// hilang dan hitungan awalnya (mis. 48 verifikasi ECDSA lab sighash, penambangan rantai contoh) tidak diulang tiap
// centang; widget dibuang bersama cache saat pengguna meninggalkan level, dan pembersih widget (onDispose) dijalankan.
let levelCache: { key: string; visual: LevelVisual; mem: LevelRoomMemory; widgets: Map<string, HTMLElement>; scope: Scope } | null = null;
function dropLevelCache(): void {
  const c = levelCache;
  levelCache = null;
  if (c) disposeScope(c.scope);
}

// Saat level BARU dibuka, widget Materi dibangun SETELAH gambar pertama, satu per task: beberapa widget menghitung
// kriptografi sungguhan saat dibuat (terukur 50–540 ms per widget), dan sebelumnya semuanya menahan gambar pertama
// (frame 0,3–0,7 dtk). Gambar ulang di level yang sama (centang latihan/checklist) tetap sinkron, supaya tinggi halaman
// dan posisi gulir tidak berubah.
let rerendering = false;

// Modul widget dimuat malas dan mulai diunduh SAAT modul ini dievaluasi, bersamaan dengan render pertama halaman level.
type WidgetRegistry = typeof import("./widgetRegistry");
let widgets: WidgetRegistry | null = null;
let widgetsLoading: Promise<WidgetRegistry> | null = null;
function loadWidgets(): Promise<WidgetRegistry> {
  widgetsLoading ??= import("./widgetRegistry").then((m) => (widgets = m), (e) => { widgetsLoading = null; throw e; });
  return widgetsLoading;
}
void loadWidgets().catch(() => {}); // galat ditangani saat slot widget mencoba lagi

const widgetQueue: (() => void)[] = [];
let widgetPump = false;
function pumpWidgets(): void {
  if (!widgets) {
    loadWidgets().then(pumpWidgets, () => {
      widgetPump = false;
      for (const slot of document.querySelectorAll<HTMLElement>(".widget-slot[aria-busy]")) {
        slot.removeAttribute("aria-busy");
        slot.replaceChildren(h("p", { class: "result bad", role: "alert" }, "Alat interaktif gagal dimuat. Periksa koneksi lalu muat ulang halaman."));
      }
      widgetQueue.length = 0;
    });
    return;
  }
  const job = widgetQueue.shift();
  job?.();
  if (widgetQueue.length) setTimeout(pumpWidgets, 0);
  else widgetPump = false;
}
function deferredWidget(s: LevelContent["sections"][number], keep?: Map<string, HTMLElement>, scope?: Scope): HTMLElement {
  const slot = h("div", { class: "widget widget-slot", "aria-busy": "true" }, h("p", { class: "note" }, "Menyiapkan alat interaktif…"));
  const job = () => {
    if (!slot.isConnected) return; // halaman sudah ditinggalkan atau digambar ulang sebelum giliran widget ini
    if (widgets!.warmSecpFor(s)) { widgetQueue.unshift(job); return; } // tabel secp256k1 di tugas sendiri
    const w = scoped(scope, s);
    if (w && keep) keep.set(s.id, w);
    if (w) slot.replaceWith(w);
    else slot.remove();
  };
  widgetQueue.push(job);
  if (!widgetPump) {
    widgetPump = true;
    // Setelah frame berikutnya digambar; di tab tersembunyi requestAnimationFrame tertahan, jadi langsung pakai timer.
    if (document.hidden) setTimeout(pumpWidgets, 0);
    else requestAnimationFrame(() => setTimeout(pumpWidgets, 0));
  }
  return slot;
}

export function levelPage(store: ProgressStore, m: ModuleId, l: LevelId, redraw: () => void, stage?: Stage): HTMLElement {
  const again = rerendering;
  const rerender = () => { rerendering = true; try { redraw(); } finally { rerendering = false; } };
  const c = getLevel(m, l);
  if (!c) return notFound("Level ini belum dibuat.");
  if (!store.isUnlocked(m, l, (x) => requirementsOf(m, x))) {
    return h("div", {}, h("h1", {}, "Level terkunci"), h("p", {}, "Selesaikan level sebelumnya (latihan, checklist, dan kuis lulus) untuk membuka level ini."), h("a", { href: `#/modul/${m}` }, "Kembali ke modul"));
  }
  const req = requirementsOf(m, l);
  const prog = store.get(m, l);
  const frac = store.fraction(m, l, req);
  // Visual dibuat lebih dulu: widget Materi (mis. dompet M2) memakai sesi yang sama dengan visual dan zona Data.
  const sceneId = stage ? levelSceneId(m, l) : null;
  const key = `${m}/${l}`;
  if (levelCache && levelCache.key !== key) dropLevelCache();
  if (stage && sceneId && !levelCache) levelCache = { key, visual: sceneId === "lv-m1-pemula" ? m1Visual(stage) : sceneId === "lv-m1-menengah" ? m1mVisual(stage) : sceneId === "lv-m2-menengah" ? m2mVisual(stage) : sceneId === "lv-m3-pemula" ? m3Visual(stage) : sceneId === "lv-m3-menengah" ? m3mVisual(stage) : sceneId === "lv-m2-mahir" ? m2maVisual(stage) : sceneId === "lv-m2-expert" ? m2xVisual(stage) : sceneId === "lv-m3-mahir" ? m3maVisual(stage) : sceneId === "lv-m3-expert" ? m3xVisual(stage) : sceneId === "lv-m1-mahir" ? m1maVisual(stage) : sceneId === "lv-m1-expert" ? m1xVisual(stage) : sceneId === "lv-m4-pemula" ? m4pVisual(stage) : sceneId === "lv-m4-menengah" ? m4mVisual(stage) : sceneId === "lv-m4-mahir" ? m4aVisual(stage) : sceneId === "lv-m4-expert" ? m4xVisual(stage) : m2Visual(stage), mem: { tab: null, collapsed: false }, widgets: new Map(), scope: new Set() };
  const visual = stage && sceneId ? levelCache!.visual : null;

  const lazy = again ? undefined : LAZY_SEC;
  const materi = h(
    "div",
    {},
    h("nav", { "aria-label": "Jejak halaman", class: "crumb" }, h("a", { href: "#/" }, "Beranda"), " / ", h("a", { href: `#/modul/${m}` }, "Modul"), " / ", LEVEL_LABEL[l]),
    h("h1", {}, c.title),
    m === "m4" ? eduBanner() : null,
    h("p", { class: "lead" }, c.intro),
    bar(frac),
    h("small", {}, `Kemajuan level: ${pct(frac)}${store.isComplete(m, l, req) ? " · level selesai ✅" : ""}`),
    ...c.sections.map((s) => sectionEl(s, stage && sceneId ? levelCache ?? undefined : undefined, !again)),
    h("section", { "aria-labelledby": "latihan", class: lazy }, h("h2", { id: "latihan" }, "Latihan"), ...c.exercises.map((x) => checkItem(x.text, !!prog.exercises[x.id], (v) => { store.setExercise(m, l, x.id, v); rerender(); }, "Sudah saya kerjakan"))),
    h("section", { "aria-labelledby": "cek", class: lazy }, h("h2", { id: "cek" }, "Saya sudah bisa menjelaskan…"), h("p", { class: "note" }, "Centang hanya jika Anda benar-benar bisa menjelaskannya dengan kata-kata sendiri, tanpa melihat teks."), ...c.checklist.map((x) => checkItem(x.text, !!prog.checklist[x.id], (v) => { store.setChecklist(m, l, x.id, v); rerender(); }))),
    quizEl(store, c),
    h("section", { class: lazy }, h("h2", {}, "Sumber primer"), h("ul", {}, ...c.sources.map((s) => h("li", {}, h("a", { href: s.url, target: "_blank", rel: "noopener noreferrer" }, s.label))))),
  );
  if (!stage || !visual || !levelCache) return materi;
  const own = `#/modul/${m}/${l}`;
  return levelRoom(stage, materi, visual, levelCache.mem, () => {
    const same = location.hash === own;
    if (!same) dropLevelCache();
    return same;
  });
}

/** Widget dengan pembersih terdaftar di cakupan cache level (bila ada); tanpa cache: cakupan render halaman. */
const scoped = (scope: Scope | undefined, s: LevelContent["sections"][number]) => (scope ? withScope(scope, () => widgets!.widgetEl(s)) : widgets!.widgetEl(s));

/**
 * Bagian Materi di luar layar tidak ditata (layout) saat level pertama kali dibuka: `content-visibility: auto`
 * (components.css). Di ponsel tata letak seluruh halaman Materi memakan ±150 ms thread utama tepat saat halaman level tiba
 * (bagian 16 tahap 5). Tidak dipakai saat menggambar ulang level yang sama (centang latihan/checklist): elemen baru belum
 * punya ukuran yang diingat, sehingga pemulihan posisi gulir bisa meleset.
 */
const LAZY_SEC = "lv-sec";

function sectionEl(s: LevelContent["sections"][number], cache: { widgets: Map<string, HTMLElement>; scope: Scope } | undefined, defer: boolean): HTMLElement {
  const keep = cache?.widgets;
  const kept = s.widget ? keep?.get(s.id) : undefined;
  // Sinkron hanya saat menggambar ulang level yang sama DAN modul widget sudah ada; selain itu slot tertunda (slot itu
  // sendiri yang menyimpan widget ke cache setelah dibangun).
  const sync = !!s.widget && !defer && !!widgets;
  const widget = kept ?? (!s.widget ? null : sync ? scoped(cache?.scope, s) : deferredWidget(s, keep, cache?.scope));
  if (!kept && sync && widget && keep) keep.set(s.id, widget);
  return h("section", { id: s.id, class: defer ? LAZY_SEC : undefined }, h("h2", {}, s.title), trusted(s.html), widget, s.behindTheScenes ? behind(s.title.replace(/^\d+\.\s*/, ""), trusted(s.behindTheScenes)) : null);
}


function checkItem(text: string, checked: boolean, onChange: (v: boolean) => void, label?: string): HTMLElement {
  const input = h("input", { type: "checkbox", checked }) as HTMLInputElement;
  input.checked = checked;
  input.addEventListener("change", () => onChange(input.checked));
  return h("label", { class: "check" }, input, h("span", {}, text, label ? h("em", {}, ` — ${label}`) : null));
}

function quizEl(store: ProgressStore, c: LevelContent): HTMLElement {
  const best = store.get(c.module, c.level).quizBest;
  const result = h("div", { "aria-live": "polite" });
  const form = h("form", { class: "quiz" });
  for (const q of c.quiz) {
    form.append(
      h(
        "fieldset",
        { id: `fs-${q.id}` },
        h("legend", {}, q.q),
        ...q.options.map((o, i) => h("label", { class: "opt" }, h("input", { type: "radio", name: q.id, value: String(i) }), h("span", {}, o))),
        h("p", { class: "why", id: `why-${q.id}`, hidden: true }),
      ),
    );
  }
  form.append(h("button", { type: "submit" }, "Periksa jawaban"));
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const answers: Record<string, number | undefined> = {};
    for (const q of c.quiz) {
      const sel = form.querySelector<HTMLInputElement>(`input[name="${q.id}"]:checked`);
      answers[q.id] = sel ? Number(sel.value) : undefined;
    }
    const r = gradeQuiz(c.quiz, answers);
    store.recordQuiz(c.module, c.level, r.score);
    for (const q of c.quiz) {
      const why = form.querySelector<HTMLElement>(`#why-${q.id}`)!;
      why.hidden = false;
      why.className = r.perQuestion[q.id] ? "why ok" : "why bad";
      why.textContent = (r.perQuestion[q.id] ? "Benar. " : `Kurang tepat. Jawaban benar: “${q.options[q.answer]}”. `) + q.why;
    }
    result.replaceChildren(h("p", { class: r.score >= PASS_MARK ? "result ok" : "result bad" }, `Skor ${r.correct}/${r.total} (${pct(r.score)}). ${r.score >= PASS_MARK ? "Lulus." : `Belum lulus (minimal ${pct(PASS_MARK)}). Baca penjelasannya lalu coba lagi.`}`));
    // Penjelasan dibiarkan terlihat; centang latihan/checklist berikutnya menyegarkan halaman dan status level.
    if (r.score >= PASS_MARK) result.append(h("p", { class: "note" }, "Kuis lulus. Pastikan latihan dan checklist juga lengkap agar level berikutnya terbuka."));
  });
  return h("section", { "aria-labelledby": "kuis" }, h("h2", { id: "kuis" }, "Kuis"), h("p", { class: "note" }, `Lulus bila ≥ ${pct(PASS_MARK)}. Skor terbaik Anda: ${pct(best)}.`), form, result);
}

/** Capstone "Perjalanan Sebuah Koin": terbuka setelah Modul 2 Menengah dan Modul 3 Menengah selesai. */
export const CAPSTONE_PREREQS: { m: ModuleId; l: LevelId; label: string }[] = [
  { m: "m2", l: "menengah", label: "Modul 2 Menengah (HD wallet, BIP39/32/84)" },
  { m: "m3", l: "menengah", label: "Modul 3 Menengah (menyusun dan menyiarkan transaksi)" },
];
export function capstonePage(store: ProgressStore, cap: CapstoneStore): HTMLElement {
  const missing = CAPSTONE_PREREQS.filter((p) => !store.isComplete(p.m, p.l, requirementsOf(p.m, p.l)));
  const head = [h("h1", {}, "Capstone: Perjalanan Sebuah Koin"),
    h("p", {}, "Satu alur utuh di jaringan uji: buat dompet (Modul 2), minta koin dari faucet, susun dan siarkan transaksi sendiri (Modul 3), lalu buktikan transaksi itu ada di blok dengan konsep Modul 1. Setiap langkah menampilkan data mentahnya. Di akhir, Anda menjelaskan alurnya dengan kata-kata sendiri dan membandingkannya dengan ringkasan aplikasi.")];
  if (missing.length)
    return h("div", { class: "capstone-locked" }, ...head, h("h2", {}, "Capstone terkunci"),
      h("p", {}, "Selesaikan dulu (kuis lulus, semua latihan dan checklist):"),
      h("ul", {}, ...missing.map((p) => h("li", {}, h("a", { href: `#/modul/${p.m}/${p.l}` }, p.label)))));
  if (widgets) return h("div", {}, ...head, widgets.capstoneBody(cap));
  const slot = h("div", { class: "widget widget-slot", "aria-busy": "true" }, h("p", { class: "note", role: "status" }, "Menyiapkan capstone…"));
  loadWidgets().then((w) => { if (slot.isConnected) slot.replaceWith(w.capstoneBody(cap)); }, () => {
    slot.removeAttribute("aria-busy");
    slot.replaceChildren(h("p", { class: "result bad", role: "alert" }, "Capstone gagal dimuat. Periksa koneksi lalu muat ulang halaman."));
  });
  return h("div", {}, ...head, slot);
}

