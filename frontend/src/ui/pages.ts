import { getLevel, GLOSSARY, MODULES, requirementsOf } from "../content/registry";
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
import { type CapstoneStore, LEVEL_LABEL, LEVELS, PASS_MARK, type LevelId, type ModuleId, type ProgressStore } from "../progress/store";
import { behind, h, trusted } from "./dom";
import { type Scope, disposeScope, withScope } from "./lifecycle";
import { coinSelectWidget, feeMarketWidget, txSizeWidget, txStatusWidget } from "./feeWidgets";
import { rbfCpfpLabWidget } from "./txLabWidgets";
import { multisigStudioWidget } from "./msStudioWidgets";
import { nodeWidget } from "./nodeWidgets";
import { sighashLabWidget } from "./sighashWidgets";
import { journeyPorts, nodePorts, walletPorts } from "./portsImpl";
import { capstoneWidget } from "./capstoneWidgets";
import { txBuilderWidget } from "./txBuilderWidgets";
import { addressWatchWidget, txDecoderWidget, utxoPlayWidget } from "./txWidgets";
import { descriptorWidget, multisigPsbtWidget, schnorrWidget, taprootWidget } from "./expertWidgets";
import { curveWidget, ecdsaWidget, nonceWidget } from "./ecWidgets";
import { encodingWidget, passphraseWidget } from "./encWidgets";
import { hdExplorerWidget, watchOnlyWidget } from "./hdWidgets";
import { chainWidget, merkleWidget, powWidget, targetWidget } from "./chainWidgets";
import { EDU_BANNER } from "../content/eduNote";
import { compareWidget, fxChartWidget, livePriceWidget, pipelineWidget } from "./marketWidgets";
import { backtestWidget, correlationWidget, costsWidget, returnsWidget, riskWidget } from "./riskWidgets";
import { monteCarloWidget, onchainWidget, overfitWidget, sensitivityWidget } from "./scenarioWidgets";
import { dcaWidget, priceChartWidget } from "./priceWidgets";
import { channelWidget, dustWidget, selfishWidget, throughputWidget } from "./securityWidgets";
import { attackWidget, forkRaceWidget, halvingWidget, retargetWidget, staleSimWidget } from "./consensusWidgets";
import { walletFlowWidget, mnemonicLabWidget } from "./walletWidgets";
import { blockWidget, hashWidget } from "./widgets";

const pct = (f: number) => `${Math.round(f * 100)}%`;
const bar = (f: number) =>
  h("div", { class: "bar", role: "progressbar", "aria-label": "Progres level selesai", "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": String(Math.round(f * 100)) }, h("span", { style: `width:${pct(f)}` }));

/** Kartu empat modul dengan progres level (dipakai di landing dan beranda). */
export function moduleCards(store: ProgressStore): HTMLElement {
  return h(
    "div",
    { class: "cards" },
    ...MODULES.map((m) => {
      const done = LEVELS.filter((l) => store.isComplete(m.id, l, requirementsOf(m.id, l))).length;
      return h(
        "a",
        { class: "card", href: `#/modul/${m.id}` },
        h("h2", {}, m.title),
        h("p", {}, m.goal),
        bar(done / LEVELS.length),
        h("small", {}, `${done} dari ${LEVELS.length} level selesai`),
      );
    }),
  );
}

export function homePage(store: ProgressStore): HTMLElement {
  return h(
    "div",
    {},
    h("h1", {}, "Bitcoin Academy"),
    h("p", { class: "lead" }, "Belajar Bitcoin dari dasar sampai expert, dengan melihat proses di balik layar. Hanya jaringan uji; bukan dompet dana nyata dan bukan alat investasi."),
    moduleCards(store),
    h("p", { class: "note" }, "Progres belajar tersimpan hanya di browser ini (localStorage). Tanpa akun, tanpa server."),
  );
}

export function modulePage(store: ProgressStore, id: ModuleId): HTMLElement {
  const meta = MODULES.find((m) => m.id === id);
  if (!meta) return notFound();
  const reqOf = (l: LevelId) => requirementsOf(id, l);
  return h(
    "div",
    {},
    h("nav", { "aria-label": "Jejak halaman", class: "crumb" }, h("a", { href: "#/" }, "Beranda"), " / ", meta.title),
    h("h1", {}, meta.title),
    id === "m4" ? eduBanner() : null,
    h("p", { class: "lead" }, meta.goal),
    h(
      "ol",
      { class: "levels" },
      ...LEVELS.map((l) => {
        const content = getLevel(id, l);
        const unlocked = store.isUnlocked(id, l, reqOf);
        const frac = store.fraction(id, l, reqOf(l));
        const done = store.isComplete(id, l, reqOf(l));
        const status = !content ? "Belum tersedia" : !unlocked ? "🔒 Terkunci: selesaikan level sebelumnya" : done ? "✅ Selesai" : "Terbuka";
        const inner = [h("strong", {}, LEVEL_LABEL[l]), h("span", { class: "status" }, status), content && unlocked ? bar(frac) : null];
        return h("li", { class: unlocked && content ? "lv open" : "lv locked" }, content && unlocked ? h("a", { href: `#/modul/${id}/${l}` }, ...inner) : h("div", {}, ...inner));
      }),
    ),
  );
}

/** Level yang sudah punya visual 3D sendiri (ruang level tiga zona). Level lain memakai tata letak teks biasa. */
export function levelSceneId(m: ModuleId, l: LevelId): string | null {
  const id = `lv-${m}-${l}`;
  return ["lv-m1-pemula", "lv-m2-pemula", "lv-m1-menengah", "lv-m2-menengah", "lv-m3-pemula", "lv-m3-menengah", "lv-m2-mahir", "lv-m2-expert", "lv-m3-mahir", "lv-m3-expert", "lv-m1-mahir", "lv-m1-expert", "lv-m4-pemula", "lv-m4-menengah", "lv-m4-mahir", "lv-m4-expert"].includes(id) ? id : null;
}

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
const widgetQueue: (() => void)[] = [];
let widgetPump = false;
function pumpWidgets(): void {
  const job = widgetQueue.shift();
  job?.();
  if (widgetQueue.length) setTimeout(pumpWidgets, 0);
  else widgetPump = false;
}
function deferredWidget(s: LevelContent["sections"][number], keep?: Map<string, HTMLElement>, scope?: Scope): HTMLElement {
  const slot = h("div", { class: "widget widget-slot", "aria-busy": "true" }, h("p", { class: "note" }, "Menyiapkan alat interaktif…"));
  widgetQueue.push(() => {
    if (!slot.isConnected) return; // halaman sudah ditinggalkan atau digambar ulang sebelum giliran widget ini
    const w = scoped(scope, s);
    if (w && keep) keep.set(s.id, w);
    if (w) slot.replaceWith(w);
    else slot.remove();
  });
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
    h("section", { "aria-labelledby": "latihan" }, h("h2", { id: "latihan" }, "Latihan"), ...c.exercises.map((x) => checkItem(x.text, !!prog.exercises[x.id], (v) => { store.setExercise(m, l, x.id, v); rerender(); }, "Sudah saya kerjakan"))),
    h("section", { "aria-labelledby": "cek" }, h("h2", { id: "cek" }, "Saya sudah bisa menjelaskan…"), h("p", { class: "note" }, "Centang hanya jika Anda benar-benar bisa menjelaskannya dengan kata-kata sendiri, tanpa melihat teks."), ...c.checklist.map((x) => checkItem(x.text, !!prog.checklist[x.id], (v) => { store.setChecklist(m, l, x.id, v); rerender(); }))),
    quizEl(store, c),
    h("section", {}, h("h2", {}, "Sumber primer"), h("ul", {}, ...c.sources.map((s) => h("li", {}, h("a", { href: s.url, target: "_blank", rel: "noopener noreferrer" }, s.label))))),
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
const scoped = (scope: Scope | undefined, s: LevelContent["sections"][number]) => (scope ? withScope(scope, () => widgetEl(s)) : widgetEl(s));

function sectionEl(s: LevelContent["sections"][number], cache: { widgets: Map<string, HTMLElement>; scope: Scope } | undefined, defer: boolean): HTMLElement {
  const keep = cache?.widgets;
  const kept = s.widget ? keep?.get(s.id) : undefined;
  const widget = kept ?? (s.widget && defer ? deferredWidget(s, keep, cache?.scope) : scoped(cache?.scope, s));
  if (!kept && !defer && widget && keep && s.widget) keep.set(s.id, widget);
  return h("section", { id: s.id }, h("h2", {}, s.title), trusted(s.html), widget, s.behindTheScenes ? behind(s.title.replace(/^\d+\.\s*/, ""), trusted(s.behindTheScenes)) : null);
}

function widgetEl(s: LevelContent["sections"][number]): HTMLElement | null {
  return (
    s.widget === "hash" ? hashWidget() : s.widget === "block" ? blockWidget() : s.widget === "wallet" ? walletFlowWidget() : s.widget === "mnemonic-lab" ? mnemonicLabWidget() : s.widget === "pow" ? powWidget() : s.widget === "target" ? targetWidget() : s.widget === "merkle" ? merkleWidget() : s.widget === "chain" ? chainWidget() : s.widget === "hd" ? hdExplorerWidget() : s.widget === "watch" ? watchOnlyWidget() : s.widget === "curve" ? curveWidget() : s.widget === "ecdsa" ? ecdsaWidget() : s.widget === "nonce" ? nonceWidget() : s.widget === "encoding" ? encodingWidget() : s.widget === "passphrase" ? passphraseWidget() : s.widget === "multisig-psbt" ? multisigPsbtWidget() : s.widget === "schnorr" ? schnorrWidget() : s.widget === "taproot" ? taprootWidget() : s.widget === "descriptor" ? descriptorWidget() : s.widget === "utxoplay" ? utxoPlayWidget() : s.widget === "addresswatch" ? addressWatchWidget() : s.widget === "txdecoder" ? txDecoderWidget() : s.widget === "txbuilder" ? txBuilderWidget(walletPorts) : s.widget === "txsize" ? txSizeWidget() : s.widget === "feemarket" ? feeMarketWidget() : s.widget === "coinselect" ? coinSelectWidget() : s.widget === "rbfcpfp" ? rbfCpfpLabWidget() : s.widget === "txstatus" ? txStatusWidget() : s.widget === "msstudio" ? multisigStudioWidget(walletPorts, nodePorts) : s.widget === "sighashlab" ? sighashLabWidget() : s.widget === "nodelab" ? nodeWidget(nodePorts) : s.widget === "stalesim" ? staleSimWidget() : s.widget === "forkrace" ? forkRaceWidget() : s.widget === "attack51" ? attackWidget() : s.widget === "retarget" ? retargetWidget() : s.widget === "halving" ? halvingWidget() : s.widget === "selfish" ? selfishWidget() : s.widget === "dust" ? dustWidget() : s.widget === "throughput" ? throughputWidget() : s.widget === "channel" ? channelWidget() : s.widget === "pricechart" ? priceChartWidget() : s.widget === "dca" ? dcaWidget() : s.widget === "pipeline" ? pipelineWidget() : s.widget === "liveprice" ? livePriceWidget() : s.widget === "fxchart" ? fxChartWidget() : s.widget === "compare" ? compareWidget() : s.widget === "returns" ? returnsWidget() : s.widget === "risk" ? riskWidget() : s.widget === "correlation" ? correlationWidget() : s.widget === "backtest" ? backtestWidget() : s.widget === "costs" ? costsWidget() : s.widget === "montecarlo" ? monteCarloWidget() : s.widget === "sensitivity" ? sensitivityWidget() : s.widget === "overfit" ? overfitWidget() : s.widget === "onchain" ? onchainWidget() : null
  );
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

export function glossaryPage(prefill = ""): HTMLElement {
  const input = h("input", { type: "search", id: "cari", placeholder: "Cari istilah…", autocomplete: "off", value: prefill }) as HTMLInputElement;
  const list = h("dl", { class: "gloss" });
  const draw = () => {
    const q = input.value.trim().toLowerCase();
    list.replaceChildren(
      ...GLOSSARY.filter((g) => !q || g.term.toLowerCase().includes(q) || g.definition.toLowerCase().includes(q)).flatMap((g) => [h("dt", {}, g.term), h("dd", {}, g.definition)]),
    );
  };
  input.addEventListener("input", draw);
  draw();
  return h("div", {}, h("h1", {}, "Glosarium"), h("label", { for: "cari" }, "Cari", input), list);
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
  return h("div", {}, ...head, capstoneWidget(journeyPorts, cap));
}

export function securityPage(store: ProgressStore, cap?: CapstoneStore): HTMLElement {
  return h(
    "div",
    {},
    h("h1", {}, "Keamanan dan batasan"),
    trusted(`
      <ul>
        <li><b>Hanya jaringan uji</b> (testnet4/signet/regtest). Tidak ada mainnet dan tidak ada dana nyata.</li>
        <li><b>Kunci dan seed hanya ada di memori tab Anda.</b> Tidak dikirim ke server, tidak ditulis ke log, tidak ditaruh di URL.</li>
        <li><b>Progres belajar</b> disimpan di localStorage browser ini. Menghapus data situs menghapus progres.</li>
        <li><b>Bukan saran investasi.</b> Semua simulasi harga bersifat edukatif.</li>
        <li><b>Kode kripto di sini untuk belajar</b> dan belum diaudit sebagai produk dompet.</li>
      </ul>`),
    h("h2", {}, "Data progres"),
    h("button", { type: "button", class: "ghost", onclick: () => { if (confirm("Hapus semua progres belajar di browser ini?")) { store.reset(); cap?.reset(); location.hash = "#/"; location.reload(); } } }, "Hapus semua progres"),
  );
}

/** Wajib di setiap halaman Modul 4: hasilnya simulasi edukatif, bukan saran investasi. */
export function eduBanner(): HTMLElement {
  return h("p", { class: "banner-inline", role: "note", id: "m4-edu" }, h("b", {}, "Simulasi edukatif. "), EDU_BANNER);
}

export function notFound(msg = "Halaman tidak ditemukan."): HTMLElement {
  return h("div", {}, h("h1", {}, msg), h("a", { href: "#/" }, "Kembali ke beranda"));
}
