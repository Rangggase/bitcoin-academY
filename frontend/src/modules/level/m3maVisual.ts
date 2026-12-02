// Visual Modul 3 Mahir: perjalanan transaksi dari mempool ke blok, sebagai SIMULASI skala kecil yang selalu berlabel.
// Mempool = awan partikel yang diurutkan menurut fee rate; menambang menarik blok proyeksi pertama ke rantai;
// konfirmasi = blok yang menumpuk di atas transaksi Anda. RBF dan CPFP memakai aturan nyata dari core/rbfcpfp.
// Tidak ada kunci, jaringan, atau siaran di sini. Data jaringan sungguhan ada di widget Materi (estimasi fee, status).
import { statusBadge } from "../../components/ui";
import { INCREMENTAL_RELAY_NEW, blocksToMinutes } from "../../core/rbfcpfp";
import type { MempoolView } from "../../three/data/levelViews";
import {
  CHILD_VSIZE, SIM_BLOCK_VSIZE, type SimState, type Traffic, YOUR_VSIZE, broadcast, childPaysForParent, confirmations, mine, newSim, project,
  projectionIndex, replaceByFee, setTraffic, units, yourTx,
} from "../../three/data/mempoolSim";
import type { Stage } from "../../three/stage";
import { fill, h } from "../../ui/dom";
import { type LevelVisual, placeLabels } from "./levelRoom";

const NS = "http://www.w3.org/2000/svg";
const ROOM = "lv-m3-mahir";
const STACK = 7;
const f1 = (n: number) => (Math.round(n * 10) / 10).toLocaleString("id-ID");
const fmt = (n: number) => n.toLocaleString("id-ID");

export function mempoolView(s: SimState): MempoolView {
  const proj = projectionIndex(s.mempool);
  const eff = new Map<string, number>();
  for (const u of units(s.mempool)) for (const id of u.ids) eff.set(id, u.rate);
  const tip = s.chain.length - 1;
  const yi = s.yoursHeight === null ? -1 : s.chain.findIndex((b) => b.height === s.yoursHeight);
  // Satu blok di bawah blok Anda sebagai konteks, lalu blok-blok yang menumpuk di atasnya; selain itu blok terakhir.
  const start = yi >= 0 && tip - (yi - 1) < STACK ? Math.max(0, yi - 1) : Math.max(0, tip - STACK + 1);
  const lastReplaced = s.replaced.length ? s.replaced[s.replaced.length - 1] : null;
  return {
    kind: "mempool",
    txs: s.mempool.map((t) => ({ id: t.id, rate: t.fee / t.vsize, eff: eff.get(t.id) ?? t.fee / t.vsize, kind: t.kind, parent: t.parent, proj: proj.get(t.id) ?? -1 })),
    thresholds: project(s.mempool).map((b) => b.minRate),
    chain: s.chain.slice(start).map((b) => ({ height: b.height, n: b.n, yours: b.yours })),
    yoursHeight: s.yoursHeight,
    lastMined: s.lastMined ? { height: s.lastMined.height, ids: s.lastMined.ids } : null,
    replaced: lastReplaced && s.rbf?.ok ? { id: lastReplaced, rate: s.rbf.fromRate } : null,
    evicted: s.evicted,
  };
}

export function m3maVisual(stage: Stage): LevelVisual {
  let sim = newSim(7, "normal");
  let timer: number | null = null;
  let note: string | null = null;

  const num = (id: string, v: number, step = "0.1") => h("input", { type: "number", id, value: String(v), min: "1", max: "200", step, inputmode: "decimal" }) as HTMLInputElement;
  const rateIn = num("m3ma-rate", 2);
  const sigIn = h("input", { type: "checkbox", id: "m3ma-signal", checked: true }) as HTMLInputElement;
  const send = h("button", { type: "button", class: "btn", id: "m3ma-send" }, "Masukkan transaksi Anda ke mempool");
  const mineB = h("button", { type: "button", class: "btn ghost", id: "m3ma-mine" }, "Tambang blok berikutnya");
  const auto = h("button", { type: "button", class: "btn ghost", id: "m3ma-auto", "aria-pressed": "false" }, "Tambang otomatis");
  const traffic = h("select", { id: "m3ma-traffic" }, h("option", { value: "sepi" }, "Sepi"), h("option", { value: "normal", selected: true }, "Normal"), h("option", { value: "sibuk" }, "Sibuk")) as HTMLSelectElement;
  const reset = h("button", { type: "button", class: "btn ghost", id: "m3ma-reset" }, "Ulang");
  const rbfIn = num("m3ma-rbf-rate", 12);
  const fullIn = h("input", { type: "checkbox", id: "m3ma-full", checked: true }) as HTMLInputElement;
  const rbfB = h("button", { type: "button", class: "ghost hud-btn", id: "m3ma-rbf" }, "Ganti dengan fee lebih tinggi (RBF)");
  const cpfpIn = num("m3ma-cpfp-rate", 25);
  const cpfpB = h("button", { type: "button", class: "ghost hud-btn", id: "m3ma-cpfp" }, "Anak membayar induk (CPFP)");
  const status = h("p", { class: "note lr-status", "aria-live": "polite", id: "m3ma-status" });

  const act = (fn: () => void) => { note = null; fn(); render(); };
  send.addEventListener("click", () => act(() => { const r = Number(rateIn.value); if (!(r >= 1 && r <= 200)) { note = "Fee rate harus 1 … 200 sat/vB."; return; } sim = broadcast(sim, r, sigIn.checked); }));
  mineB.addEventListener("click", () => act(() => { sim = mine(sim); }));
  auto.addEventListener("click", () => { if (timer !== null) stop(); else timer = window.setInterval(() => { sim = mine(sim); if (confirmations(sim) >= 6) stop(); render(); }, 1800); render(); });
  traffic.addEventListener("change", () => act(() => { sim = setTraffic(sim, traffic.value as Traffic); }));
  reset.addEventListener("click", () => act(() => { stop(); sim = newSim(7, traffic.value as Traffic); }));
  rbfB.addEventListener("click", () => act(() => { const r = Number(rbfIn.value); if (!(r >= 1 && r <= 200)) { note = "Fee rate pengganti harus 1 … 200 sat/vB."; return; } sim = replaceByFee(sim, r, fullIn.checked); }));
  cpfpB.addEventListener("click", () => act(() => { const r = Number(cpfpIn.value); if (!(r >= 1 && r <= 200)) { note = "Target paket harus 1 … 200 sat/vB."; return; } sim = childPaysForParent(sim, r); }));
  function stop() { if (timer !== null) { clearInterval(timer); timer = null; } }

  const sendCtl = h("div", {},
    h("div", { class: "row" }, h("label", { for: "m3ma-rate", class: "lr-label" }, "Fee rate Anda (sat/vB)", rateIn), h("label", { class: "check" }, sigIn, h("span", {}, "Sinyal RBF"))),
    h("div", { class: "row" }, send));
  const fixCtl = h("div", {},
    h("div", { class: "row" }, h("label", { for: "m3ma-rbf-rate", class: "lr-label" }, "Fee rate pengganti", rbfIn), h("label", { class: "check" }, fullIn, h("span", {}, "Node full-RBF")), rbfB),
    h("div", { class: "row" }, h("label", { for: "m3ma-cpfp-rate", class: "lr-label" }, "Target paket (sat/vB)", cpfpIn), cpfpB));
  const controls = h("div", { class: "lr-controls panel" },
    h("div", { class: "row" }, statusBadge("simulasi", "SIMULASI: mempool skala kecil, bukan data jaringan")),
    sendCtl, fixCtl,
    h("div", { class: "row" }, mineB, auto, h("label", { for: "m3ma-traffic", class: "lr-label" }, "Lalu lintas", traffic), reset),
    status);
  const data = h("div");
  const fallback = h("div", { class: "lr-fallback" });
  const labels = h("div", { class: "lr-labels", "aria-hidden": "true" });

  let ver = 0;
  function render() {
    ver++;
    const v = mempoolView(sim);
    stage.levelView(ROOM, v);
    const y = yourTx(sim);
    const conf = confirmations(sim);
    const waiting = !!y;
    sendCtl.style.display = waiting ? "none" : "";
    fixCtl.style.display = waiting ? "" : "none";
    cpfpB.toggleAttribute("disabled", !y || sim.mempool.some((t) => t.parent === y.id));
    auto.textContent = timer !== null ? "Hentikan" : "Tambang otomatis";
    auto.setAttribute("aria-pressed", String(timer !== null));
    send.textContent = conf > 0 ? "Kirim transaksi baru ke mempool" : "Masukkan transaksi Anda ke mempool";
    fill(status, note ?? statusText(v));
    status.classList.toggle("bad", !!note || (!!sim.rbf && !sim.rbf.ok));
    renderData(v);
    fill(fallback, fallbackSvg(v));
  }

  function statusText(v: MempoolView): string {
    const y = yourTx(sim);
    const conf = confirmations(sim);
    if (sim.rbf && !sim.rbf.ok) return `RBF ditolak: ${sim.rbf.rules.filter((r) => !r.ok).map((r) => r.text).join(" ")}`;
    if (y) {
      const p = v.txs.find((t) => t.id === y.id)!.proj;
      const pre = sim.rbf?.ok ? `Diganti: ${f1(sim.rbf.fromRate)} → ${f1(sim.rbf.toRate)} sat/vB. ` : sim.cpfp ? `Paket CPFP ${f1(sim.cpfp.pkgRate)} sat/vB. ` : "";
      return pre + (p < 0 ? "Di bawah semua blok proyeksi: bisa menunggu lama. Coba RBF atau CPFP." : `Di mempool (0 konfirmasi). Proyeksi: blok +${p + 1} (≈ ${blocksToMinutes(p)} menit bila blok tiap 10 menit).`);
    }
    if (conf > 0) return `Masuk blok ${fmt(sim.yoursHeight!)}. ${conf} konfirmasi: ${conf >= 6 ? "6 atau lebih, umumnya dianggap final." : "setiap blok baru di atasnya menambah satu."}`;
    return "Pilih fee rate, lalu masukkan transaksi Anda ke mempool. Penambang memilih fee rate tertinggi dulu.";
  }

  function renderData(v: MempoolView) {
    const y = yourTx(sim);
    const conf = confirmations(sim);
    const proj = project(sim.mempool);
    const yp = y ? v.txs.find((t) => t.id === y.id)!.proj : -1;
    fill(data,
      h("h2", { class: "lr-sub" }, "Transaksi Anda (SIMULASI)"),
      h("table", { class: "kv" }, h("tbody", {},
        h("tr", {}, h("th", { scope: "row" }, "Status"), h("td", { id: "m3ma-state" }, y ? (yp < 0 ? "mempool · di luar blok proyeksi" : `mempool · blok proyeksi +${yp + 1}`) : conf > 0 ? `terkonfirmasi · ${conf} konfirmasi` : "belum disiarkan")),
        y ? h("tr", {}, h("th", { scope: "row" }, "Fee"), h("td", { class: "mono" }, `${fmt(y.fee)} sat = ${f1(y.fee / y.vsize)} sat/vB × ${y.vsize} vB`)) : null,
        y ? h("tr", {}, h("th", { scope: "row" }, "Sinyal RBF"), h("td", {}, y.signals ? "ya" : "tidak")) : null)),
      sim.cpfp ? h("div", { id: "m3ma-cpfp-data" },
        h("h2", { class: "lr-sub" }, "CPFP: paket induk + anak"),
        h("p", { class: "note mono" }, `fee anak = ⌈${f1(sim.cpfp.target)} × (${YOUR_VSIZE} + ${CHILD_VSIZE})⌉ − ${fmt(sim.cpfp.parentFee)} = ${fmt(sim.cpfp.childFee)} sat (${f1(sim.cpfp.childRate)} sat/vB)`),
        h("p", { class: "note mono" }, `fee rate paket = (${fmt(sim.cpfp.parentFee)} + ${fmt(sim.cpfp.childFee)}) / (${YOUR_VSIZE} + ${CHILD_VSIZE}) = ${f1(sim.cpfp.pkgRate)} sat/vB`),
        h("p", { class: "note" }, "Penambang menilai induk dan anak bersama (fee rate leluhur), jadi induk ikut naik ke tinggi paket di awan partikel.")) : null,
      sim.rbf ? h("div", { id: "m3ma-rbf-data" },
        h("h2", { class: "lr-sub" }, `RBF: ${sim.rbf.ok ? "diterima" : "ditolak"}`),
        h("ul", { class: "lr-rules" }, ...sim.rbf.rules.map((r) => h("li", { class: r.ok ? "" : "result bad" }, `${r.ok ? "✔" : "✘"} ${r.text}`))),
        h("p", { class: "note" }, `Incremental relay ${String(INCREMENTAL_RELAY_NEW).replace(".", ",")} sat/vB (bawaan Bitcoin Core 30+). Penggantian juga mengusir keturunan transaksi asli, termasuk anak CPFP.`)) : null,
      h("h2", { class: "lr-sub" }, "Blok proyeksi"),
      h("table", { class: "lr-table grid", id: "m3ma-proj" },
        h("thead", {}, h("tr", {}, ...["Blok", "Fee rate", "Transaksi", "vbyte"].map((x) => h("th", { scope: "col" }, x)))),
        h("tbody", {}, ...proj.map((b, i) => h("tr", { class: i === yp ? "on" : "" }, h("td", {}, `+${i + 1}`), h("td", { class: "mono" }, `${f1(b.minRate)}–${f1(b.maxRate)}`), h("td", { class: "mono" }, fmt(b.n)), h("td", { class: "mono" }, fmt(b.vsize)))))),
      h("p", { class: "note" }, `Skala SIMULASI: satu blok memuat ${fmt(SIM_BLOCK_VSIZE)} vbyte (±${Math.round(SIM_BLOCK_VSIZE / 180)} transaksi). Blok asli ±1.000.000 vbyte dan memuat ribuan transaksi. Mempool SIMULASI dibatasi 8 blok: bila penuh, transaksi bertarif terendah dibuang (di node sungguhan transaksi Anda pun bisa terbuang; di sini sengaja tidak). Estimasi fee dan status transaksi dari jaringan uji sungguhan ada di Materi bagian 2 dan 5.`),
      h("h2", { class: "lr-sub" }, "Rantai (SIMULASI)"),
      h("ul", { class: "lr-rules", id: "m3ma-chain" }, ...sim.chain.slice(-7).reverse().map((b) => h("li", {}, `Blok ${fmt(b.height)} · ${fmt(b.n)} transaksi${b.n ? ` · ${f1(b.minRate)}–${f1(b.maxRate)} sat/vB` : ""}${b.yours ? " · transaksi Anda" : ""}`))));
  }

  function fallbackSvg(v: MempoolView): SVGSVGElement {
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 480 220");
    svg.setAttribute("class", "fallback-svg");
    svg.setAttribute("role", "img");
    const y = yourTx(sim);
    const conf = confirmations(sim);
    const yp = y ? v.txs.find((t) => t.id === y.id)!.proj : -1;
    svg.setAttribute("aria-label", `Ilustrasi SIMULASI mempool: ${v.txs.length} transaksi menunggu dalam ${v.thresholds.length} blok proyeksi. ${y ? (yp < 0 ? "Transaksi Anda di luar blok proyeksi." : `Transaksi Anda di blok proyeksi +${yp + 1}.`) : conf ? `Transaksi Anda terkonfirmasi, ${conf} konfirmasi.` : "Transaksi Anda belum disiarkan."}`);
    const add = (tag: string, attrs: Record<string, string | number>, text?: string) => {
      const el = document.createElementNS(NS, tag);
      for (const [k, val] of Object.entries(attrs)) el.setAttribute(k, String(val));
      if (text) el.textContent = text;
      svg.append(el);
    };
    v.thresholds.forEach((r, i) => {
      add("rect", { x: 20 + i * 52, y: 40, width: 44, height: 130, class: `fb-block${i === yp ? " fb-path" : ""}` });
      add("text", { x: 42 + i * 52, y: 190, "text-anchor": "middle", class: "fb-text" }, `+${i + 1}`);
      add("text", { x: 42 + i * 52, y: 32, "text-anchor": "middle", class: "fb-text" }, `≥${f1(r)}`);
    });
    v.chain.forEach((b, i) => add("rect", { x: 400, y: 190 - (i + 1) * 24, width: 40, height: 20, class: `fb-block${b.yours ? " fb-secret" : ""}` }));
    add("text", { x: 420, y: 210, "text-anchor": "middle", class: "fb-text" }, conf ? `${conf} konf.` : "rantai");
    return svg;
  }

  // ---------- Label 3D ----------
  const tags = new Map<string, HTMLElement>();
  const tag = (k: string) => { let el = tags.get(k); if (!el) { el = h("span", { class: "lr-tag" }); tags.set(k, el); labels.append(el); } return el; };
  let sig = "";
  stage.onAnchors((a) => {
    let nx = `${ver}|`;
    for (const [k, p] of a) nx += `${k}:${Math.round(p.x)},${Math.round(p.y)},${p.visible}|`;
    if (nx === sig) return;
    sig = nx;
    const v = mempoolView(sim);
    const y = yourTx(sim);
    const conf = confirmations(sim);
    const items: { el: HTMLElement; x: number; y: number; visible: boolean }[] = [];
    const used = new Set<string>();
    for (const [k, p] of a) {
      let text = "", on = false, bad = false, secret = false;
      if (k.startsWith("ax:")) text = `${k.slice(3)} sat/vB`;
      else if (k.startsWith("band:")) { const i = Number(k.slice(5)); text = `Blok +${i + 1} ≥ ${f1(v.thresholds[i])}`; on = i === 0; }
      else if (k === "anda" && y) { const t = v.txs.find((x) => x.id === y.id)!; text = sim.cpfp ? `Paket Anda · ${f1(t.eff)} sat/vB` : `Transaksi Anda · ${f1(t.rate)} sat/vB`; secret = true; }
      else if (k === "anak" && sim.cpfp) text = `Anak (CPFP) · ${f1(sim.cpfp.childRate)} sat/vB`;
      else if (k === "ganti") { text = "Diganti (RBF)"; bad = true; }
      else if (k === "blk-anda") { text = `Blok ${fmt(sim.yoursHeight ?? 0)} · transaksi Anda`; secret = true; }
      else if (k === "tip") { text = conf > 0 ? `${conf} konfirmasi` : `Blok ${fmt(sim.chain[sim.chain.length - 1].height)}`; on = conf >= 6; }
      else continue;
      const el = tag(k);
      used.add(k);
      if (el.textContent !== text) el.textContent = text;
      el.classList.toggle("on", on);
      el.classList.toggle("bad", bad);
      el.classList.toggle("secret", secret);
      items.push({ el, x: p.x, y: p.y, visible: p.visible });
    }
    for (const [k, el] of tags) if (!used.has(k)) el.hidden = true;
    placeLabels(items);
  });
  stage.onPick((key) => { if (key.startsWith("blk:") || key === "anda") { note = null; render(); } });

  render();
  return {
    controls, fallback, data, labels,
    description: "Visual 3D SIMULASI: mempool sebagai awan partikel. Tinggi partikel menunjukkan fee rate (skala logaritmik, 1 sampai 200 sat/vB) dan warnanya menunjukkan blok proyeksi tempat ia akan masuk; oranye berarti blok berikutnya. Garis horizontal menandai batas fee tiap blok proyeksi. Transaksi Anda adalah oktahedron oranye besar. Menambang menerbangkan partikel blok berikutnya ke tumpukan blok di kanan; blok yang memuat transaksi Anda bertepi oranye dan setiap blok baru menumpuk di atasnya sebagai konfirmasi. RBF memudarkan transaksi lama berwarna merah dan memunculkan pengganti yang lebih tinggi; CPFP menambahkan transaksi anak yang terhubung garis dan mengangkat induknya ke fee rate paket.",
    dispose: () => stop(),
  };
}
