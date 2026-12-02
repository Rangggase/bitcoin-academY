// Visual Modul 2 Mahir: kurva eliptik sebagai ILUSTRASI. Bidang kecil mod 17 (bisa digambar titik demi titik) dan
// bilangan real (intuisi garis–perpotongan–pantulan). Penjumlahan titik dan perkalian skalar k·G dijalankan langkah demi
// langkah. Tidak ada kunci di sini: hanya kurva mainan publik. Kurva asli secp256k1 ada di Materi (bagian 1B).
import { statusBadge } from "../../components/ui";
import {
  ADD_STEPS, REAL_PRESETS, TOY, type TPt, X_MIN, addStepText, fmtPt, realAdd, realPreset, realY, toyAdd, toyMul, toyOrder, toyPoints,
} from "../../three/data/curveViz";
import type { CurveView } from "../../three/data/levelViews";
import type { Stage } from "../../three/stage";
import { fill, h } from "../../ui/dom";
import { type LevelVisual, placeLabels } from "./levelRoom";

const NS = "http://www.w3.org/2000/svg";
const ROOM = "lv-m2-mahir";
const PTS = toyPoints();
const ORDER = toyOrder(TOY.g);
const f2 = (n: number) => n.toLocaleString("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtR = (p: { x: number; y: number } | null) => (p === null ? "O" : `(${f2(p.x)}; ${f2(p.y)})`);
const presetLabel = (id: string) => { const p = REAL_PRESETS.find((q) => q.id === id)!; return `${id} · x = ${f2(p.x)}, cabang ${p.up ? "atas" : "bawah"}`; };

/** Kelipatan akumulator (m pada m·G) sebelum dan sesudah setiap langkah double-and-add. */
export function mulMultiples(k: number): { before: number; after: number }[] {
  let m = 0;
  return toyMul(k).map((s) => { const before = m; m = s.op === "gandakan" ? m * 2 : m + 1; return { before, after: m }; });
}

export function m2maVisual(stage: Stage): LevelVisual {
  let field: CurveView["field"] = "mod";
  let op: CurveView["op"] = "add";
  let P: TPt = { x: 1, y: 5 }, Q: TPt = { x: 2, y: 10 }; // mod 17
  let rP = "A", rQ = "B"; // real
  let k = 5;
  let step = ADD_STEPS - 1;
  let pickNext: "P" | "Q" = "P";
  let timer: number | null = null;

  // ---------- Kendali ----------
  const tog = (label: string, on: () => void) => { const b = h("button", { type: "button", class: "ghost hud-btn", "aria-pressed": "false" }, label); b.addEventListener("click", () => { stop(); on(); render(); }); return b; };
  const fMod = tog("Bidang mod 17", () => { field = "mod"; step = ADD_STEPS - 1; });
  const fReal = tog("Bilangan real (intuisi)", () => { field = "real"; op = "add"; step = ADD_STEPS - 1; });
  const oAdd = tog("P + Q", () => { op = "add"; step = ADD_STEPS - 1; });
  const oMul = tog("k·G", () => { op = "mul"; step = 0; });
  const selP = h("select", { id: "m2ma-p" }) as HTMLSelectElement;
  const selQ = h("select", { id: "m2ma-q" }) as HTMLSelectElement;
  const kIn = h("input", { type: "number", id: "m2ma-k", min: "1", max: String(ORDER), step: "1", value: String(k), inputmode: "numeric" }) as HTMLInputElement;
  const onSel = () => {
    stop();
    if (field === "mod") { const g = (s: HTMLSelectElement): TPt => (s.value === "O" ? null : PTS[Number(s.value)]); P = g(selP); Q = g(selQ); }
    else { rP = selP.value; rQ = selQ.value; }
    step = ADD_STEPS - 1;
    render();
  };
  selP.addEventListener("change", onSel);
  selQ.addEventListener("change", onSel);
  kIn.addEventListener("input", () => { stop(); const n = Math.round(Number(kIn.value)); if (n >= 1 && n <= ORDER) { k = n; step = 0; render(); } else status.textContent = `k harus 1 … ${ORDER}.`; });
  const addCtl = h("div", { class: "grid2" }, h("label", { for: "m2ma-p", class: "lr-label" }, "Titik P", selP), h("label", { for: "m2ma-q", class: "lr-label" }, "Titik Q", selQ));
  const mulCtl = h("div", {}, h("label", { for: "m2ma-k", class: "lr-label" }, `Skalar k (1 … ${ORDER})`, kIn));
  const prev = h("button", { type: "button", class: "btn ghost", id: "m2ma-prev" }, "◀ Langkah");
  const next = h("button", { type: "button", class: "btn ghost", id: "m2ma-next" }, "Langkah ▶");
  const play = h("button", { type: "button", class: "btn", id: "m2ma-play" }, "Putar dari awal");
  prev.addEventListener("click", () => { stop(); step = Math.max(0, step - 1); render(); });
  next.addEventListener("click", () => { stop(); step = Math.min(lastStep(), step + 1); render(); });
  play.addEventListener("click", () => {
    if (timer !== null) { stop(); render(); return; }
    step = 0;
    render();
    timer = window.setInterval(() => { if (step >= lastStep()) { stop(); render(); return; } step++; render(); }, op === "mul" ? 2100 : 1100);
    render();
  });
  const status = h("p", { class: "note lr-status", "aria-live": "polite", id: "m2ma-status" });
  const controls = h("div", { class: "lr-controls panel" },
    h("div", { class: "row" }, statusBadge("ilustrasi", "ILUSTRASI: kurva mainan, bukan secp256k1 256-bit")),
    h("div", { class: "row", role: "group", "aria-label": "Bidang bilangan" }, fMod, fReal),
    h("div", { class: "row", role: "group", "aria-label": "Operasi" }, oAdd, oMul),
    addCtl, mulCtl,
    h("div", { class: "row" }, prev, next, play),
    status);
  const data = h("div");
  const fallback = h("div", { class: "lr-fallback" });
  const labels = h("div", { class: "lr-labels", "aria-hidden": "true" });

  function stop() { if (timer !== null) { clearInterval(timer); timer = null; } }
  const lastStep = () => (op === "mul" && field === "mod" ? toyMul(k).length - 1 : ADD_STEPS - 1);
  const realP = () => realPreset(rP), realQ = () => realPreset(rQ);

  const view = (): CurveView => field === "real"
    ? { kind: "curve", field, op: "add", P: realP(), Q: realQ(), k, step }
    : { kind: "curve", field, op, P, Q, k, step };

  // ---------- Gambar ----------
  let optSig = "";
  let ver = 0;
  function render() {
    ver++;
    stage.levelView(ROOM, view());
    for (const [b, on] of [[fMod, field === "mod"], [fReal, field === "real"], [oAdd, op === "add"], [oMul, op === "mul"]] as const) { b.setAttribute("aria-pressed", String(on)); b.classList.toggle("on", on); }
    oMul.toggleAttribute("disabled", field === "real");
    oMul.title = field === "real" ? "Kelipatan di bilangan real cepat keluar layar; k·G dihitung di bidang mod 17." : "";
    const sig = field;
    if (sig !== optSig) {
      optSig = sig;
      const opts = () => field === "mod"
        ? [h("option", { value: "O" }, "O (tak hingga)"), ...PTS.map((p, i) => h("option", { value: String(i) }, `(${p.x}, ${p.y})`))]
        : REAL_PRESETS.map((p) => h("option", { value: p.id }, presetLabel(p.id)));
      fill(selP, ...opts());
      fill(selQ, ...opts());
    }
    const idx = (p: TPt) => (p === null ? "O" : String(PTS.findIndex((q) => q.x === p.x && q.y === p.y)));
    selP.value = field === "mod" ? idx(P) : rP;
    selQ.value = field === "mod" ? idx(Q) : rQ;
    addCtl.style.display = op === "mul" && field === "mod" ? "none" : ""; // .grid2 menimpa [hidden]
    mulCtl.style.display = op === "mul" && field === "mod" ? "" : "none";
    prev.toggleAttribute("disabled", step <= 0);
    next.toggleAttribute("disabled", step >= lastStep());
    play.textContent = timer !== null ? "Hentikan" : "Putar dari awal";
    status.textContent = statusText();
    renderData();
    fill(fallback, fallbackSvg());
  }

  function statusText(): string {
    if (field === "mod" && op === "mul") {
      const s = toyMul(k)[step], m = mulMultiples(k)[step];
      return `Langkah ${step + 1}/${lastStep() + 1} (bit ${s.bit}): ${s.op === "gandakan" ? `gandakan ${m.before}·G → ${m.after}·G` : `tambah G: ${m.before}·G + G = ${m.after}·G`}.`;
    }
    const kind = field === "mod" ? toyAdd(P, Q).kind : realAdd(realP(), realQ()).kind;
    return `Langkah ${step + 1}/${ADD_STEPS}: ${addStepText(kind, step)}`;
  }

  function renderData() {
    const parts: (Node | null)[] = [];
    if (field === "mod") {
      const a = op === "mul" ? toyMul(k)[step].add : toyAdd(P, Q);
      const [p1, q1] = op === "mul" ? [toyMul(k)[step].before, toyMul(k)[step].op === "gandakan" ? toyMul(k)[step].before : TOY.g] : [P, Q];
      parts.push(h("h2", { class: "lr-sub" }, op === "mul" ? `Langkah ${step + 1}: ${toyMul(k)[step].op}` : "P + Q di bidang mod 17"));
      if (a.lambda !== null && p1 && q1) {
        const dbl = a.kind === "double";
        parts.push(h("table", { class: "kv" }, h("tbody", {},
          h("tr", {}, h("th", { scope: "row" }, "λ"), h("td", { class: "mono" }, dbl ? `3·${p1.x}² / (2·${p1.y}) mod 17 = ${a.lambda}` : `(${q1.y} − ${p1.y}) / (${q1.x} − ${p1.x}) mod 17 = ${a.lambda}`)),
          h("tr", {}, h("th", { scope: "row" }, "x₃"), h("td", { class: "mono" }, `λ² − x₁ − x₂ = ${a.lambda}² − ${p1.x} − ${q1.x} mod 17 = ${a.result!.x}`)),
          h("tr", {}, h("th", { scope: "row" }, "y₃"), h("td", { class: "mono" }, `λ·(x₁ − x₃) − y₁ = ${a.lambda}·(${p1.x} − ${a.result!.x}) − ${p1.y} mod 17 = ${a.result!.y}`)),
          h("tr", {}, h("th", { scope: "row" }, "−R"), h("td", { class: "mono" }, `${fmtPt(a.third)} (perpotongan ketiga)`)),
          h("tr", {}, h("th", { scope: "row" }, "R"), h("td", { class: "mono", id: "m2ma-r" }, `${fmtPt(a.result)} = ${fmtPt(p1)} + ${fmtPt(q1)}`)))),
          h("p", { class: "note mono" }, `Cek: ${a.result!.y}² mod 17 = ${(a.result!.y ** 2) % 17}; ${a.result!.x}³ + 7 mod 17 = ${(a.result!.x ** 3 + 7) % 17} ✓`),
          h("p", { class: "note" }, `“Dibagi” berarti dikali invers modular. Garis y = ${a.lambda}x + ${a.intercept} (mod 17) “membungkus”: saat melewati 17 ia muncul lagi dari bawah, karena itu tampak sebagai beberapa potongan sejajar.`));
      } else parts.push(h("p", { class: "result", id: "m2ma-r" }, a.kind === "invers" ? `${fmtPt(p1)} + ${fmtPt(q1)} = O: garis tegak tidak punya titik ketiga.` : `Hasil: ${fmtPt(a.result)} (O adalah identitas).`));
      if (op === "mul") {
        const steps = toyMul(k), mm = mulMultiples(k);
        parts.push(
          h("h2", { class: "lr-sub" }, `k = ${k} = ${k.toString(2)}₂: double-and-add`),
          h("div", { class: "table-scroll", tabindex: "0", role: "group", "aria-label": "Langkah double-and-add" }, h("table", { class: "grid lr-table" },
            h("thead", {}, h("tr", {}, ...["#", "Bit", "Operasi", "Akumulator"].map((t) => h("th", { scope: "col" }, t)))),
            h("tbody", {}, ...steps.map((s, i) => h("tr", { class: i === step ? "on" : "", ...(i === step ? { "aria-current": "step" } : {}) }, h("td", { class: "mono" }, String(i + 1)), h("td", { class: "mono" }, String(s.bit)), h("td", {}, s.op), h("td", { class: "mono" }, `${mm[i].after}·G = ${fmtPt(s.acc)}`)))))),
          h("p", { class: "note" }, `Setiap bit k: gandakan akumulator, lalu tambah G bila bitnya 1 (cara yang sama dengan Materi bagian 1B). ${steps.length} operasi untuk k = ${k}; pada secp256k1 sekitar 256 + 128 operasi untuk kunci 256-bit.`));
      }
      let acc: TPt = null;
      const mult: string[] = [];
      for (let i = 1; i <= ORDER; i++) { acc = toyAdd(acc, TOY.g).result; mult.push(`${i}·G = ${fmtPt(acc)}`); }
      parts.push(h("h2", { class: "lr-sub" }, `Kelipatan G = (1, 5): orde ${ORDER}`), h("p", { class: "note mono" }, mult.join(" · ")),
        h("p", { class: "note" }, `Kurva mainan ini punya ${PTS.length} titik + O. Setelah ${ORDER}·G kembali ke O dan siklus berulang.`));
    } else {
      const a = realAdd(realP(), realQ()), p1 = realP()!, q1 = realQ()!;
      parts.push(h("h2", { class: "lr-sub" }, "P + Q di bilangan real"));
      if (a.lambda !== null) {
        parts.push(h("table", { class: "kv" }, h("tbody", {},
          h("tr", {}, h("th", { scope: "row" }, "P, Q"), h("td", { class: "mono" }, `${fmtR(p1)}, ${fmtR(q1)}`)),
          h("tr", {}, h("th", { scope: "row" }, "λ"), h("td", { class: "mono" }, `${a.kind === "double" ? "3x²/2y" : "Δy/Δx"} = ${f2(a.lambda)}`)),
          h("tr", {}, h("th", { scope: "row" }, "−R"), h("td", { class: "mono" }, fmtR(a.third))),
          h("tr", {}, h("th", { scope: "row" }, "R"), h("td", { class: "mono", id: "m2ma-r" }, fmtR(a.result))))),
          a.result!.x > 3.5 || Math.abs(a.result!.y) > 5 ? h("p", { class: "note" }, "R berada di luar jendela gambar (kurva terus naik ke kanan).") : null);
      } else parts.push(h("p", { class: "result", id: "m2ma-r" }, "P + (−P) = O: garis tegak."));
      parts.push(h("p", { class: "note" }, "Rumusnya sama dengan bidang mod 17, hanya tanpa “mod”. Bilangan real dipakai untuk intuisi bentuk; kriptografi memakai bidang berhingga karena di sana nilainya tepat dan tidak bisa “dibaca” dari bentuk kurva."));
    }
    parts.push(
      h("h2", { class: "lr-sub" }, "Mainan vs asli"),
      h("p", { class: "note" }, "secp256k1 memakai rumus yang sama (y² = x³ + 7) atas bilangan prima p sekitar 2²⁵⁶. Kisi 17 × 17 di sini akan menjadi kisi 2²⁵⁶ × 2²⁵⁶: tidak mungkin digambar. Karena itu gambar ini ILUSTRASI; perhitungan k·G pada kurva asli ada di Materi bagian 1B dan dicocokkan dengan pustaka teraudit."));
    fill(data, ...parts);
  }

  function fallbackSvg(): SVGSVGElement {
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("class", "fallback-svg");
    svg.setAttribute("role", "img");
    const add = (tag: string, attrs: Record<string, string | number>, text?: string) => { const el = document.createElementNS(NS, tag); for (const [a, v] of Object.entries(attrs)) el.setAttribute(a, String(v)); if (text) el.textContent = text; svg.append(el); return el; };
    if (field === "mod") {
      const a = op === "mul" ? toyMul(k)[step].add : toyAdd(P, Q);
      const [p1, q1] = op === "mul" ? [toyMul(k)[step].before, toyMul(k)[step].op === "gandakan" ? toyMul(k)[step].before : TOY.g] : [P, Q];
      svg.setAttribute("viewBox", "-1 -1 19 19");
      svg.setAttribute("aria-label", `Ilustrasi kurva y² = x³ + 7 mod 17: ${fmtPt(p1)} + ${fmtPt(q1)} = ${fmtPt(a.result)}.`);
      const Y = (y: number) => 16 - y;
      for (const p of PTS) add("circle", { cx: p.x, cy: Y(p.y), r: 0.22, class: "fb-block" });
      if (a.lambda !== null) for (let x = 0; x < 17; x++) add("circle", { cx: x, cy: Y((((a.lambda * x + a.intercept!) % 17) + 17) % 17), r: 0.12, class: "fb-seg fb-secret" });
      const mark = (p: TPt, cls: string, t: string) => { if (!p) return; add("circle", { cx: p.x, cy: Y(p.y), r: 0.45, class: `fb-seg ${cls}` }); add("text", { x: p.x + 0.55, y: Y(p.y) - 0.4, class: "fb-text", "font-size": 0.9 }, t); };
      mark(p1, "fb-path", "P"); mark(q1, "fb-secret", "Q"); mark(a.third, "fb-secret", "−R"); mark(a.result, "fb-path", "R");
    } else {
      const a = realAdd(realP(), realQ());
      svg.setAttribute("viewBox", "-3 -5 6.5 10");
      svg.setAttribute("aria-label", `Ilustrasi kurva y² = x³ + 7 di bilangan real: ${fmtR(realP())} + ${fmtR(realQ())} = ${fmtR(a.result)}.`);
      let d = "";
      const xMax = Math.cbrt(5 ** 2 - 7);
      for (let i = 60; i >= 0; i--) { const x = X_MIN + (xMax - X_MIN) * (i / 60) ** 2; d += `${d ? "L" : "M"}${x.toFixed(3)} ${(-realY(x)).toFixed(3)}`; }
      for (let i = 1; i <= 60; i++) { const x = X_MIN + (xMax - X_MIN) * (i / 60) ** 2; d += `L${x.toFixed(3)} ${realY(x).toFixed(3)}`; }
      add("path", { d, class: "fb-seg fb-selesai", "stroke-width": 0.06 });
      const mark = (p: { x: number; y: number } | null, cls: string, t: string) => { if (!p) return; add("circle", { cx: p.x, cy: -p.y, r: 0.15, class: `fb-seg ${cls}`, "stroke-width": 0.05 }); add("text", { x: p.x + 0.2, y: -p.y - 0.2, class: "fb-text", "font-size": 0.45 }, t); };
      mark(realP(), "fb-path", "P"); mark(realQ(), "fb-secret", "Q"); mark(a.third, "fb-secret", "−R"); mark(a.result, "fb-path", "R");
    }
    return svg;
  }

  // ---------- Label 3D ----------
  const tags = new Map<string, HTMLElement>();
  const tag = (key: string) => { let el = tags.get(key); if (!el) { el = h("span", { class: "lr-tag" }); tags.set(key, el); labels.append(el); } return el; };
  let sig = "";
  stage.onAnchors((a) => {
    let nx = `${ver}|`;
    for (const [key, p] of a) nx += `${key}:${Math.round(p.x)},${Math.round(p.y)},${p.visible}|`;
    if (nx === sig) return;
    sig = nx;
    const mul = field === "mod" && op === "mul";
    const mm = mul ? mulMultiples(k)[step] : null;
    // kelipatan setiap titik jejak (urutan sama dengan ruang 3D: akumulator bukan-O sebelum langkah ini)
    const trail = mul ? toyMul(k).slice(0, step).flatMap((s, i) => (s.acc ? [mulMultiples(k)[i].after] : [])) : [];
    const items: { el: HTMLElement; x: number; y: number; visible: boolean }[] = [];
    const used = new Set<string>();
    for (const [key, p] of a) {
      let text = "";
      if (key === "P") text = mul ? `${mm!.before}·G` : "P";
      else if (key === "Q") text = mul ? "G" : "Q";
      else if (key === "-R") text = "−R";
      else if (key === "R") text = mul ? `${mm!.after}·G` : "R = P + Q";
      else if (key === "O") text = "O (tak hingga)";
      else if (key === "axis-x") text = field === "mod" ? "x = 0 … 16 (mod 17)" : "x";
      else if (key.startsWith("acc:")) { const m = trail[Number(key.slice(4))]; if (m === undefined) continue; text = `${m}·G`; }
      else continue;
      const el = tag(key);
      used.add(key);
      if (el.textContent !== text) el.textContent = text;
      el.classList.toggle("on", key === "R");
      el.classList.toggle("secret", key === "-R");
      el.classList.toggle("lr-field", key.startsWith("acc:") || key === "axis-x");
      items.push({ el, x: p.x, y: p.y, visible: p.visible });
    }
    for (const [key, el] of tags) if (!used.has(key)) el.hidden = true;
    placeLabels(items);
  });
  stage.onPick((key) => {
    if (op === "mul" && field === "mod") return;
    stop();
    if (key.startsWith("pt:") && field === "mod") {
      const [x, y] = key.slice(3).split(",").map(Number);
      if (pickNext === "P") P = { x, y }; else Q = { x, y };
    } else if (key.startsWith("rp:") && field === "real") {
      if (pickNext === "P") rP = key.slice(3); else rQ = key.slice(3);
    } else return;
    pickNext = pickNext === "P" ? "Q" : "P";
    step = ADD_STEPS - 1;
    render();
  });

  render();
  return {
    controls, fallback, data, labels,
    description: "Visual 3D (ilustrasi): kurva y² = x³ + 7. Di bidang mod 17, titik-titik kurva duduk di kisi 17 kali 17 dan garis membungkus menjadi beberapa potongan. Di bilangan real, kurva digambar sebagai garis lengkung. Penjumlahan titik ditampilkan langkah demi langkah: titik P dan Q, garis yang melewatinya, perpotongan ketiga −R, lalu pantulan menjadi R. Perkalian skalar k·G diputar sebagai rangkaian langkah gandakan dan tambah G, dengan jejak kelipatan yang sudah dilalui. Ini bukan kurva secp256k1 asli yang berukuran 256 bit. Nilai lengkap ada di zona Data.",
    dispose: () => stop(),
  };
}
