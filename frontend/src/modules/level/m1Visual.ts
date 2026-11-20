// Visual Modul 1 Pemula: rantai empat blok yang benar-benar ditambang (header 80 byte, 12 bit nol). Pilih blok untuk
// membukanya (exploded view); ubah datanya dan lihat blok itu serta rantai di belakangnya retak; tambang ulang untuk
// memperbaikinya dan lihat berapa percobaan yang dibutuhkan.
import { type DemoBlock, buildChain, headerOf, remine, validateChain } from "../../core/chain";
import { icon } from "../../components/icon";
import { statusBadge } from "../../components/ui";
import { BLOCK_FIELDS, type BlockState, type ChainBlockView, type ChainView, chainStates } from "../../three/data/levelViews";
import type { Stage } from "../../three/stage";
import { fill, h } from "../../ui/dom";
import { type LevelVisual, placeLabels } from "./levelRoom";

const DATAS = ["Genesis: Satoshi memulai", "Alice kirim 1 ke Bob", "Bob kirim 0,5 ke Carol", "Carol kirim 0,2 ke Dave"];
const NS = "http://www.w3.org/2000/svg";
const short = (s: string) => `${s.slice(0, 8)}…${s.slice(-6)}`;
const iso = (t: number) => new Date(t * 1000).toISOString().replace(".000Z", " UTC").replace("T", " ");
const STATE_SHORT: Record<BlockState, string> = { valid: "valid", "rusak-data": "PoW", "rusak-sambungan": "putus", "rusak-leluhur": "leluhur" };
const STATE_TEXT: Record<BlockState, string> = { valid: "Valid", "rusak-data": "Rusak: PoW", "rusak-sambungan": "Rusak: sambungan", "rusak-leluhur": "Tidak sah: leluhur rusak" };

export function m1Visual(stage: Stage): LevelVisual {
  const original = buildChain(DATAS).chain;
  let chain: DemoBlock[] = original.map((b) => ({ ...b }));
  let open: number | null = null;
  let selected = 1;
  let lastAttempts: number | null = null;

  const toView = (): ChainView => {
    const st = validateChain(chain);
    const blocks: ChainBlockView[] = chain.map((b, i) => ({ index: b.index, time: headerOf(b).time, data: b.data, prevHash: b.prevHash, nonce: b.nonce, hash: st[i].hash, powOk: st[i].powOk, linkOk: st[i].linkOk }));
    return { kind: "chain", blocks, open };
  };

  // ---------- Kendali ----------
  const blockBtns = chain.map((_, i) => {
    const b = h("button", { type: "button", class: "ghost hud-btn", "aria-pressed": "false" }, `Blok #${i}`);
    b.addEventListener("click", () => { selected = i; open = open === i ? null : i; render(); });
    return b;
  });
  const dataIn = h("input", { type: "text", id: "m1v-data", autocomplete: "off", spellcheck: false }) as HTMLInputElement;
  dataIn.addEventListener("input", () => { chain[selected].data = dataIn.value; lastAttempts = null; render(); });
  const remineBtn = h("button", { type: "button", class: "btn ghost" }, icon("cube"), h("span", {}, "Tambang ulang sampai akhir"));
  remineBtn.addEventListener("click", () => { lastAttempts = remine(chain, selected, chain.length - 1); render(); });
  const resetBtn = h("button", { type: "button", class: "btn ghost" }, "Kembalikan rantai asli");
  resetBtn.addEventListener("click", () => { chain = original.map((b) => ({ ...b })); lastAttempts = null; render(); });
  const status = h("p", { class: "note lr-status", "aria-live": "polite" });
  const label = h("label", { for: "m1v-data", class: "lr-label" });
  const controls = h("div", { class: "lr-controls panel" },
    h("div", { class: "row", role: "group", "aria-label": "Pilih blok untuk dibuka" }, ...blockBtns),
    label, dataIn, h("div", { class: "row" }, remineBtn, resetBtn), status);

  // ---------- Data ----------
  const data = h("div", { "aria-live": "polite" });
  const fallback = h("div", { class: "lr-fallback" });
  const labels = h("div", { class: "lr-labels", "aria-hidden": "true" });

  function fallbackSvg(v: ChainView): SVGSVGElement {
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 400 120");
    svg.setAttribute("class", "fallback-svg");
    svg.setAttribute("role", "img");
    const states = chainStates(v.blocks);
    svg.setAttribute("aria-label", `Ilustrasi rantai ${v.blocks.length} blok; ${states.filter((s) => s !== "valid").length} blok tidak sah.`);
    v.blocks.forEach((b, i) => {
      const x = 20 + i * 98;
      const bad = states[i] !== "valid";
      const r = document.createElementNS(NS, "rect");
      for (const [k, val] of [["x", x], ["y", 34], ["width", 60], ["height", 52], ["class", bad ? "fb-block fb-bad" : "fb-block"]] as const) r.setAttribute(k, String(val));
      svg.append(r);
      const t = document.createElementNS(NS, "text");
      for (const [k, val] of [["x", x + 30], ["y", 66], ["class", "fb-text"], ["text-anchor", "middle"]] as const) t.setAttribute(k, String(val));
      t.textContent = `#${i} ${bad ? "✘" : "✔"}`;
      svg.append(t);
      if (i > 0) {
        const l = document.createElementNS(NS, "path");
        l.setAttribute("d", b.linkOk ? `M${x - 38} 60 L${x} 60` : `M${x - 38} 60 L${x - 22} 56 M${x - 16} 64 L${x} 60`);
        l.setAttribute("class", b.linkOk ? "fb-link" : "fb-link fb-bad");
        svg.append(l);
      }
    });
    return svg;
  }

  function render() {
    const v = toView();
    stage.levelView("lv-m1-pemula", v);
    blockBtns.forEach((b, i) => { b.setAttribute("aria-pressed", String(open === i)); b.classList.toggle("on", selected === i); });
    label.textContent = `Data blok #${selected}`;
    if (document.activeElement !== dataIn) dataIn.value = chain[selected].data;
    const states = chainStates(v.blocks);
    const bad = v.blocks.filter((_, i) => states[i] !== "valid");
    status.textContent = bad.length
      ? `${bad.length} blok tidak sah (#${bad.map((b) => b.index).join(", #")}). ${lastAttempts === null ? "Tambang ulang untuk memperbaiki." : ""}`
      : lastAttempts !== null ? `Rantai valid lagi setelah ${lastAttempts.toLocaleString("id-ID")} percobaan hash. Itulah biaya mengubah sejarah.` : "Semua blok valid: setiap blok menyimpan hash blok sebelumnya.";
    const sel = v.blocks[selected];
    const st = states[selected];
    fill(data,
      h("table", { class: "grid lr-table" },
        h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "Blok"), h("th", { scope: "col" }, "Status"), h("th", { scope: "col" }, "Hash"))),
        h("tbody", {}, ...v.blocks.map((b, i) => { const s = states[i]; return h("tr", { class: b.index === selected ? "best" : "" }, h("td", {}, `#${b.index}`), h("td", {}, statusBadge(s === "valid" ? "ok" : "danger", STATE_TEXT[s])), h("td", {}, h("code", {}, short(b.hash)))); }))),
      h("h2", { class: "lr-sub" }, `Isi blok #${selected}`),
      h("table", { class: "kv" }, h("tbody", {},
        h("tr", {}, h("th", { scope: "row" }, "Indeks"), h("td", { class: "mono" }, String(sel.index))),
        h("tr", {}, h("th", { scope: "row" }, "Waktu"), h("td", { class: "mono" }, iso(sel.time))),
        h("tr", {}, h("th", { scope: "row" }, "Data"), h("td", {}, sel.data)),
        h("tr", {}, h("th", { scope: "row" }, "Hash sebelumnya"), h("td", {}, h("code", { class: "hex" }, sel.prevHash))),
        h("tr", {}, h("th", { scope: "row" }, "Nonce"), h("td", { class: "mono" }, String(sel.nonce))),
        h("tr", {}, h("th", { scope: "row" }, "Hash blok ini"), h("td", {}, h("code", { class: "hex" }, sel.hash))))),
      h("p", { class: st === "valid" ? "result ok" : "result bad" },
        st === "valid" ? "✔ Hash memenuhi target (diawali 12 bit nol) dan hash sebelumnya cocok."
          : st === "rusak-data" ? "✘ Data berubah, jadi hash berubah dan tidak lagi memenuhi target. Nonce lama tidak berlaku."
          : st === "rusak-sambungan" ? `✘ Hash sebelumnya yang tersimpan di blok ini tidak sama dengan hash blok #${sel.index - 1} sekarang.`
          : "✘ Blok ini sendiri benar, tetapi ada blok rusak di depannya. Node menolak seluruh rantai mulai dari blok rusak pertama."),
      h("p", { class: "note" }, "Penyederhanaan: satu ‘transaksi’ teks per blok (akar Merkle = txid teks itu); target 12 bit nol (±4.096 percobaan) agar instan. Bitcoin memakai target jauh lebih sulit."));
    fill(fallback, fallbackSvg(v));
  }

  // Label 3D: status tiap blok + nama field saat blok dibuka.
  const blockLabels = chain.map(() => h("span", { class: "lr-tag" }));
  const fieldLabels = BLOCK_FIELDS.map((f) => h("span", { class: "lr-tag lr-field" }, f.label));
  labels.append(...blockLabels, ...fieldLabels);
  let sig = "";
  stage.onAnchors((a) => {
    const v = toView();
    let next = `${open}|`;
    for (const [k, p] of a) next += `${k}:${Math.round(p.x)},${Math.round(p.y)},${p.visible}|`;
    const states = chainStates(v.blocks);
    next += states.join(",");
    if (next === sig) return;
    sig = next;
    const items: { el: HTMLElement; x: number; y: number; visible: boolean }[] = [];
    v.blocks.forEach((_, i) => {
      const s = states[i];
      // Label pendek (kolom Visual sempit); keterangan lengkap ada di zona Data.
      blockLabels[i].textContent = `#${i} ${s === "valid" ? "✔ valid" : `✘ ${STATE_SHORT[s]}`}`;
      blockLabels[i].classList.toggle("bad", s !== "valid");
      const p = a.get(`block:${i}`);
      items.push({ el: blockLabels[i], x: p?.x ?? 0, y: (p?.y ?? 0) - (i % 2) * 26, visible: !!p?.visible && open !== i }); // bertingkat agar tidak bertumpuk
    });
    BLOCK_FIELDS.forEach((f, k) => {
      const p = a.get(`field:${f.key}`);
      const b = open !== null ? v.blocks[open] : null;
      const val = !b ? "" : f.key === "index" ? String(b.index) : f.key === "time" ? iso(b.time) : f.key === "data" ? b.data : f.key === "prev" ? short(b.prevHash) : f.key === "nonce" ? String(b.nonce) : short(b.hash);
      fieldLabels[k].textContent = `${f.label}: ${val}`;
      items.push({ el: fieldLabels[k], x: (p?.x ?? 0) + 90, y: (p?.y ?? 0) + 10, visible: !!p?.visible });
    });
    placeLabels(items);
  });
  stage.onPick((key) => {
    if (!key.startsWith("block:")) return;
    const i = Number(key.slice(6));
    selected = i;
    open = open === i ? null : i;
    render();
  });

  render();
  return {
    controls, fallback, data, labels,
    description: "Visual 3D: empat kubus blok berderet, disambung garis yang mewakili ‘hash sebelumnya’. Blok yang dipilih bisa dibuka menjadi enam lapisan: indeks, waktu, data, hash sebelumnya, nonce, dan hash. Blok yang rusak dan sambungan yang putus berwarna merah. Nilai lengkapnya ada di zona Data.",
  };
}
