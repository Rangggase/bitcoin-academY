// Visual Modul 1 Mahir: konsensus dan jaringan. Mode "Jaringan" = SIMULASI enam node (selalu berlabel): mempool tiap
// node, propagasi blok dengan jeda, fork, dan reorg menurut aturan kerja terbanyak + first-seen (three/data/netSim).
// Mode "Halving" = aturan subsidi nyata dari core/consensus (GetBlockSubsidy), bukan simulasi.
// Tidak ada kunci dan tidak ada jaringan di sini.
import { statusBadge } from "../../components/ui";
import { HALVING_INTERVAL, MAX_SUPPLY_SAT, blockSubsidy, formatBtc, issuedThrough } from "../../core/consensus";
import type { NetView } from "../../three/data/levelViews";
import { type NetSim, NODE_LABEL, RING, type NetNodeId, forkNow, netStats, newNet, step } from "../../three/data/netSim";
import { netView } from "../../three/data/netView";
import type { Stage } from "../../three/stage";
import { fill, h, headRow } from "../../ui/dom";
import { type LevelVisual, placeLabels } from "./levelRoom";

const NS = "http://www.w3.org/2000/svg";
const ROOM = "lv-m1-mahir";
const STEP_MS = 650;
/**
 * Putaran otomatis ("Jalankan") dijeda di langkah ini. Simulasi menyimpan seluruh pohon blok dan daftar transaksi
 * tiap node, jadi memori dan waktu per langkah tumbuh terus selama berjalan (terukur di CPU penuh: ±0,1 MB dan
 * +0,6 ms per 1.000 langkah; bagian 17 tahap 5). 2.000 langkah = ±22 menit berjalan.
 */
export const RUN_MAX_TICKS = 2000;
const SEED = 21;
const MAX_HEIGHT = 2_099_999;
const fmt = (n: number) => n.toLocaleString("id-ID");
const btc = (sat: bigint) => formatBtc(sat);
/** Tanggal halving yang sudah terjadi (lihat Materi bagian 5). Yang berikutnya hanya bisa diperkirakan. */
const HALVINGS: Record<number, string> = { 210_000: "28 Nov 2012", 420_000: "9 Jul 2016", 630_000: "11 Mei 2020", 840_000: "20 Apr 2024" };

export function m1maVisual(stage: Stage): LevelVisual {
  let sim: NetSim = newNet(SEED, 2);
  let mode: NetView["mode"] = "jaringan";
  let height = 840_000;
  let timer: number | null = null;
  let note: string | null = null;

  const modeSel = h("select", { id: "m1ma-mode" }, h("option", { value: "jaringan", selected: true }, "Jaringan, fork, dan reorg (SIMULASI)"), h("option", { value: "halving" }, "Halving (aturan konsensus)")) as HTMLSelectElement;
  const stepB = h("button", { type: "button", class: "btn", id: "m1ma-step" }, "Satu langkah");
  const runB = h("button", { type: "button", class: "btn ghost", id: "m1ma-run", "aria-pressed": "false" }, "Jalankan");
  const forkB = h("button", { type: "button", class: "btn ghost", id: "m1ma-fork" }, "Skenario fork: A dan B bersamaan");
  const delaySel = h("select", { id: "m1ma-delay" }, ...[1, 2, 4, 6].map((d) => h("option", { value: String(d), ...(d === 2 ? { selected: true } : {}) }, `${d} langkah`))) as HTMLSelectElement;
  const resetB = h("button", { type: "button", class: "btn ghost", id: "m1ma-reset" }, "Ulang");
  const hIn = h("input", { type: "number", id: "m1ma-height", min: "0", max: String(MAX_HEIGHT), step: "1", value: String(height), inputmode: "numeric" }) as HTMLInputElement;
  const quick = [210_000, 420_000, 630_000, 840_000, 1_050_000].map((x) => {
    const b = h("button", { type: "button", class: "ghost hud-btn", "data-h": String(x) }, fmt(x));
    b.addEventListener("click", () => { height = x; hIn.value = String(x); note = null; render(); });
    return b;
  });
  const status = h("p", { class: "note lr-status", "aria-live": "polite", id: "m1ma-status" });

  const act = (fn: () => void) => { note = null; fn(); render(); };
  const stop = () => { if (timer !== null) { clearInterval(timer); timer = null; } };
  stepB.addEventListener("click", () => act(() => { step(sim); }));
  runB.addEventListener("click", () => {
    if (timer !== null) stop();
    else if (sim.tick < RUN_MAX_TICKS) timer = window.setInterval(() => { step(sim); if (sim.tick >= RUN_MAX_TICKS) stop(); render(); }, STEP_MS);
    render();
  });
  forkB.addEventListener("click", () => act(() => { forkNow(sim); }));
  delaySel.addEventListener("change", () => act(() => { sim.delay = Number(delaySel.value); }));
  resetB.addEventListener("click", () => act(() => { stop(); sim = newNet(SEED, Number(delaySel.value)); }));
  modeSel.addEventListener("change", () => act(() => { stop(); mode = modeSel.value as NetView["mode"]; }));
  hIn.addEventListener("input", () => {
    const v = Number(hIn.value);
    if (!Number.isInteger(v) || v < 0 || v > MAX_HEIGHT) { note = `Tinggi blok harus bilangan bulat 0 … ${fmt(MAX_HEIGHT)}.`; render(); return; }
    note = null; height = v; render();
  });

  const netCtl = h("div", {},
    h("div", { class: "row" }, stepB, runB, resetB),
    h("div", { class: "row" }, forkB),
    h("div", { class: "row" }, h("label", { for: "m1ma-delay", class: "lr-label" }, "Jeda propagasi per sambungan", delaySel)));
  const halvCtl = h("div", {},
    h("div", { class: "row" }, h("label", { for: "m1ma-height", class: "lr-label" }, "Tinggi blok", hIn)),
    h("div", { class: "row" }, ...quick));
  const badge = h("div", { class: "row" });
  const controls = h("div", { class: "lr-controls panel" },
    badge,
    h("div", { class: "row" }, h("label", { for: "m1ma-mode", class: "lr-label" }, "Tampilan", modeSel)),
    netCtl, halvCtl, status);
  const data = h("div");
  const fallback = h("div", { class: "lr-fallback" });
  const labels = h("div", { class: "lr-labels", "aria-hidden": "true" });

  let ver = 0;
  let v: NetView = netView(sim, mode, STEP_MS, height);
  function render() {
    ver++;
    v = netView(sim, mode, STEP_MS, height);
    stage.levelView(ROOM, v);
    const isNet = mode === "jaringan";
    netCtl.style.display = isNet ? "" : "none";
    halvCtl.style.display = isNet ? "none" : "";
    fill(badge, isNet ? statusBadge("simulasi", "SIMULASI: 6 node, waktu dipercepat") : statusBadge("nyata", "Aturan konsensus nyata (GetBlockSubsidy)"));
    runB.textContent = timer !== null ? "Hentikan" : "Jalankan";
    runB.setAttribute("aria-pressed", String(timer !== null));
    runB.disabled = timer === null && sim.tick >= RUN_MAX_TICKS;
    const paused = sim.tick >= RUN_MAX_TICKS ? `Putaran otomatis dijeda di langkah ${fmt(RUN_MAX_TICKS)} agar memori dan CPU tetap ringan; tekan "Ulang" untuk mulai lagi ("Satu langkah" tetap bisa dipakai). ` : "";
    fill(status, note ?? (isNet ? paused + netStatus() : halvStatus()));
    status.classList.toggle("bad", !!note);
    fill(data, ...(isNet ? netData() : halvData()));
    fill(fallback, isNet ? netSvg() : halvSvg());
  }

  // ---------- Jaringan ----------
  function netStatus(): string {
    const r = v.reorg;
    const st = netStats(sim);
    const recent = r && sim.reorgs.length && sim.reorgs[sim.reorgs.length - 1].tick >= sim.tick - 1 && sim.reorgs.some((x) => x.node === "anda" && x.tick >= sim.tick - 1);
    if (recent && r) return `Reorg di Node Anda: ${r.disconnected.join(", ")} dilepas, ${r.connected.join(" → ")} disambung. ${r.returned.length ? `${r.returned.length} transaksi kembali ke mempool.` : "Tidak ada transaksi biasa yang kembali ke mempool."} Coinbase blok yang dilepas hilang.`;
    if (st.split) {
      const groups = new Map<string, string[]>();
      for (const n of v.nodes) groups.set(n.tip, [...(groups.get(n.tip) ?? []), n.label]);
      return `Jaringan terbelah: ${[...groups].map(([t, ns]) => `${ns.join(", ")} di ${t}`).join("; ")}. Masing-masing tetap di blok yang lebih dulu diterima sampai satu cabang lebih berat.`;
    }
    if (sim.tick === 0) return "Tekan Satu langkah atau Jalankan. Transaksi muncul di node acak dan menyebar; penambang sesekali menemukan blok. Coba Skenario fork dengan jeda 4–6 langkah.";
    return `Langkah ${fmt(sim.tick)}. Semua node sepakat di ${sim.nodes.anda.tip} (tinggi ${fmt(sim.blocks[sim.nodes.anda.tip].height)}).`;
  }

  function netData(): HTMLElement[] {
    const st = netStats(sim);
    const reorgs = sim.reorgs.slice(-6).reverse();
    return [
      h("h2", { class: "lr-sub" }, "Node (SIMULASI)"),
      h("table", { class: "lr-table grid", id: "m1ma-nodes" },
        headRow("Node", "Ujung (tinggi)", "Mempool (tx)", "Sepakat dgn Node Anda"),
        h("tbody", {}, ...v.nodes.map((n) => h("tr", { class: n.id === "anda" ? "on" : "" }, h("th", { scope: "row" }, n.label), h("td", { class: "mono" }, `${n.tip} (${fmt(n.height)})`), h("td", { class: "mono" }, fmt(n.mempool.length)), h("td", {}, n.splitSide ? "✘ beda" : "✔"))))),
      h("p", { class: "note" }, `Cincin: Penambang A – Node Anda – Node 1 – Penambang B – Node 2 – Node 3 – kembali ke A. Setiap sambungan butuh ${sim.delay} langkah. Porsi hashrate SIMULASI: A 55%, B 45%; rata-rata satu blok tiap ±7 langkah. Di Bitcoin, blok rata-rata tiap 10 menit dan jeda propagasi hanya hitungan detik, jadi fork jauh lebih jarang daripada di sini.`),
      h("h2", { class: "lr-sub" }, "Pohon blok (8 tinggi terakhir)"),
      h("table", { class: "lr-table grid", id: "m1ma-blocks" },
        headRow("Blok", "Tinggi", "Menurut Node Anda", "Dipegang", "Tx + coinbase"),
        h("tbody", {}, ...[...v.blocks].reverse().map((b) => h("tr", { class: b.status === "stale" ? "bad" : "" }, h("th", { scope: "row", class: "mono" }, b.id), h("td", { class: "mono" }, fmt(b.height)), h("td", {}, b.status === "belum-sampai" ? "belum sampai" : b.status), h("td", { class: "mono" }, `${b.holders}/6`), h("td", { class: "mono" }, b.miner === "genesis" ? "—" : `${b.ntx} + 1`))))),
      h("h2", { class: "lr-sub" }, "Ringkasan"),
      h("table", { class: "kv" }, h("tbody", {},
        h("tr", {}, h("th", { scope: "row" }, "Blok ditambang"), h("td", { class: "mono", id: "m1ma-mined" }, fmt(st.mined))),
        h("tr", {}, h("th", { scope: "row" }, "Blok stale (menurut Node Anda)"), h("td", { class: "mono", id: "m1ma-stale" }, `${fmt(st.stale)}${st.mined ? ` (${(st.stale / st.mined * 100).toFixed(1).replace(".", ",")}%)` : ""}`)),
        h("tr", {}, h("th", { scope: "row" }, "Reorg (semua node)"), h("td", { class: "mono", id: "m1ma-reorgs" }, `${fmt(st.reorgs)}${st.reorgs ? `, terdalam ${st.deepest} blok` : ""}`)))),
      h("h2", { class: "lr-sub" }, "Catatan reorg terakhir"),
      reorgs.length
        ? h("ol", { class: "lr-rules", id: "m1ma-log" }, ...reorgs.map((r) => h("li", {}, `Langkah ${fmt(r.tick)} · ${NODE_LABEL[r.node as NetNodeId]}: lepas ${r.disconnected.join(", ")}, sambung ${r.connected.join(" → ")}. ${r.returned.length ? `Kembali ke mempool: ${r.returned.join(", ")}. ` : ""}Coinbase hilang: ${r.lostCoinbase.map((c) => c.replace("coinbase-", "")).join(", ")}.`)))
        : h("p", { class: "note", id: "m1ma-log" }, "Belum ada reorg."),
    ];
  }

  function netSvg(): SVGSVGElement {
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 480 220");
    svg.setAttribute("class", "fallback-svg");
    svg.setAttribute("role", "img");
    const st = netStats(sim);
    svg.setAttribute("aria-label", `Ilustrasi SIMULASI: enam node dalam cincin. ${st.split ? "Jaringan sedang terbelah." : `Semua node sepakat di ${sim.nodes.anda.tip}.`} Pohon blok: ${v.blocks.filter((b) => b.active).length} blok di rantai aktif Node Anda, ${v.blocks.filter((b) => b.status === "stale").length} stale, ${v.blocks.filter((b) => b.status === "belum-sampai").length} belum sampai.`);
    const add = (tag: string, attrs: Record<string, string | number>, text?: string) => {
      const el = document.createElementNS(NS, tag);
      for (const [k, val] of Object.entries(attrs)) el.setAttribute(k, String(val));
      if (text) el.textContent = text;
      svg.append(el);
    };
    const P = RING.map((_, i) => { const a = Math.PI / 2 - (i * Math.PI * 2) / 6; return [110 + Math.cos(a) * 75, 110 - Math.sin(a) * 75]; });
    P.forEach(([x, y], i) => { const [x2, y2] = P[(i + 1) % 6]; add("line", { x1: x, y1: y, x2, y2, class: "fb-link" }); });
    v.nodes.forEach((n, i) => {
      add("circle", { cx: P[i][0], cy: P[i][1], r: 13, class: `fb-block${n.splitSide ? " fb-bad" : ""}${n.id === "anda" ? " fb-secret" : ""}` });
      add("text", { x: P[i][0], y: P[i][1] + 4, "text-anchor": "middle", class: "fb-text" }, n.id === "anda" ? "Anda" : n.id.toUpperCase());
    });
    const minH = Math.min(...v.blocks.map((b) => b.height));
    for (const b of v.blocks) add("rect", { x: 240 + (b.height - minH) * 28, y: 100 - b.lane * 30, width: 22, height: 22, class: `fb-block${b.status === "stale" ? " fb-bad" : b.status === "belum-sampai" ? " fb-dim" : ""}` });
    return svg;
  }

  // ---------- Halving ----------
  function halvStatus(): string {
    const s = blockSubsidy(height);
    const era = Math.floor(height / HALVING_INTERVAL);
    return `Blok ${fmt(height)}: era ${era} (${era} halving), subsidi ${btc(s)} per blok. Tercetak sampai blok ini (batas atas): ${btc(issuedThrough(height))}.`;
  }

  function halvData(): HTMLElement[] {
    const issued = issuedThrough(height);
    const pct = Number((issued * 1_000_000n) / MAX_SUPPLY_SAT) / 10_000;
    return [
      h("h2", { class: "lr-sub" }, "Tinggi pilihan"),
      h("table", { class: "kv" }, h("tbody", {},
        h("tr", {}, h("th", { scope: "row" }, "Tinggi blok"), h("td", { class: "mono" }, fmt(height))),
        h("tr", {}, h("th", { scope: "row" }, "Halving ke-"), h("td", { class: "mono" }, String(Math.floor(height / HALVING_INTERVAL)))),
        h("tr", {}, h("th", { scope: "row" }, "Subsidi per blok"), h("td", { class: "mono", id: "m1ma-subsidy" }, `${btc(blockSubsidy(height))} = 50 BTC ≫ ${Math.floor(height / HALVING_INTERVAL)}`)),
        h("tr", {}, h("th", { scope: "row" }, "Tercetak sampai blok ini"), h("td", { class: "mono", id: "m1ma-issued" }, `${btc(issued)} (${pct.toLocaleString("id-ID", { maximumFractionDigits: 4 })}% dari ${btc(MAX_SUPPLY_SAT)})`)))),
      h("p", { class: "note" }, "Angka tercetak adalah batas atas teoretis dari aturan subsidi. Pasokan yang benar-benar beredar sedikit lebih kecil (coinbase genesis tidak bisa dibelanjakan, ada penambang yang mengklaim kurang dari haknya)."),
      h("h2", { class: "lr-sub" }, "Era subsidi (10 pertama dari 33)"),
      h("table", { class: "lr-table grid", id: "m1ma-eras" },
        h("thead", {}, h("tr", {}, ...["Era", "Mulai blok", "Subsidi (BTC)", "Kumulatif", "Mulai pada"].map((x) => h("th", { scope: "col" }, x)))),
        h("tbody", {}, ...v.halving.eras.map((e) => h("tr", { class: Math.floor(height / HALVING_INTERVAL) === e.era ? "on" : "" },
          h("th", { scope: "row" }, String(e.era)), h("td", { class: "mono" }, fmt(e.start)), h("td", { class: "mono" }, e.subsidyBtc.toLocaleString("id-ID", { maximumFractionDigits: 8 })),
          h("td", { class: "mono" }, `${e.cumulativePct.toLocaleString("id-ID", { maximumFractionDigits: 4 })}%`),
          h("td", {}, e.era === 0 ? "3 Jan 2009" : HALVINGS[e.start] ?? "perkiraan saja"))))),
      h("p", { class: "note" }, "Era 0 dimulai dari blok genesis (3 Jan 2009). Tanggal era 5 dan seterusnya hanya bisa diperkirakan karena waktu antarblok acak."),
      h("p", { class: "note" }, "Sumbu x di visual adalah tinggi blok (1 kolom = 210.000 blok, ±4 tahun); batang = subsidi per blok (skala linear 0–50 BTC); garis hijau = pasokan kumulatif (0–100% dari batas). Tampilan lurus dari depan supaya tinggi batang bisa dibandingkan apa adanya."),
    ];
  }

  function halvSvg(): SVGSVGElement {
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 480 220");
    svg.setAttribute("class", "fallback-svg");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", `Ilustrasi halving: subsidi per blok turun separuh tiap 210.000 blok, dari 50 BTC. Penanda di blok ${fmt(height)}, subsidi ${btc(blockSubsidy(height))}.`);
    const add = (tag: string, attrs: Record<string, string | number>, text?: string) => {
      const el = document.createElementNS(NS, tag);
      for (const [k, val] of Object.entries(attrs)) el.setAttribute(k, String(val));
      if (text) el.textContent = text;
      svg.append(el);
    };
    v.halving.eras.forEach((e) => {
      const hh = (e.subsidyBtc / 50) * 160;
      add("rect", { x: 20 + e.era * 44, y: 190 - hh, width: 36, height: Math.max(1, hh), class: "fb-block" });
      add("text", { x: 38 + e.era * 44, y: 206, "text-anchor": "middle", class: "fb-text" }, String(e.era));
    });
    const x = 20 + (height / HALVING_INTERVAL) * 44;
    add("line", { x1: x, y1: 20, x2: x, y2: 190, class: "fb-path" });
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
    const items: { el: HTMLElement; x: number; y: number; visible: boolean }[] = [];
    const used = new Set<string>();
    // Urutan = prioritas saat label bertabrakan: reorg dan Node Anda lebih dulu.
    const keys = [...a.keys()].sort((x, y) => (x === "reorg" ? -1 : y === "reorg" ? 1 : 0) || (x === "node:anda" ? -1 : y === "node:anda" ? 1 : 0));
    for (const k of keys) {
      const p = a.get(k)!;
      let text = "", on = false, bad = false, secret = false;
      if (k.startsWith("node:")) {
        const n = v.nodes.find((x) => x.id === k.slice(5));
        if (!n) continue;
        text = `${n.label} · ${n.tip}`;
        bad = n.splitSide; secret = n.id === "anda";
      } else if (k.startsWith("blk:")) {
        const b = v.blocks.find((x) => x.id === k.slice(4));
        if (!b || b.miner === "genesis") continue;
        text = b.status === "aktif" ? `${b.id} · ${b.holders}/6 node` : b.status === "stale" ? `${b.id} · stale` : `${b.id} · belum sampai ke Node Anda`;
        bad = b.status === "stale"; on = b.active && b.holders === 6;
      } else if (k === "reorg" && v.reorg) { text = `Reorg: ${v.reorg.disconnected.join(", ")} dilepas · ${v.reorg.returned.length} tx kembali`; bad = true; }
      else if (k.startsWith("era:")) { const e = v.halving.eras[Number(k.slice(4))]; text = `${e.subsidyBtc.toLocaleString("id-ID", { maximumFractionDigits: 8 })} BTC`; on = e.era === Math.floor(height / HALVING_INTERVAL); }
      else if (k === "sup") text = "Pasokan kumulatif → 100%";
      else if (k === "mark") { text = `Blok ${fmt(height)} · ${btc(blockSubsidy(height))}/blok`; secret = true; }
      else if (k === "axis") text = "Tinggi blok · 1 kolom = 210.000 blok";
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
  stage.onPick((key) => {
    if (key.startsWith("node:")) {
      const n = v.nodes.find((x) => x.id === key.slice(5));
      if (n) { note = null; fill(status, `${n.label}: ujung ${n.tip} (tinggi ${fmt(n.height)}), mempool ${n.mempool.length} transaksi${n.splitSide ? ", berbeda dari Node Anda" : ""}.`); }
    } else if (key.startsWith("blk:")) {
      const b = v.blocks.find((x) => x.id === key.slice(4));
      if (b) fill(status, `Blok ${b.id} di tinggi ${fmt(b.height)}: ${b.status === "aktif" ? "di rantai aktif Node Anda" : b.status === "stale" ? "stale menurut Node Anda" : "belum sampai ke Node Anda"}, dipegang ${b.holders}/6 node.`);
    } else if (key.startsWith("era:")) {
      height = Number(key.slice(4)) * HALVING_INTERVAL; hIn.value = String(height); render();
    }
  });

  render();
  return {
    controls, fallback, data, labels,
    description: "Visual 3D. Mode Jaringan (SIMULASI): enam node dalam cincin dihubungkan garis sambungan; Penambang A di atas, Penambang B di bawah, Node Anda bercincin oranye. Titik-titik kecil di sisi luar tiap node adalah mempool node itu. Kubus kecil yang berjalan di sambungan adalah blok yang sedang menyebar. Di kanan, pohon blok: jalur tengah adalah rantai aktif Node Anda, cabang stale di jalur atas atau bawah bertepi merah. Node yang ujungnya berbeda dari Node Anda berwarna merah. Saat reorg, kubus bergeser antar jalur, cincin merah berdenyut di Node Anda, dan transaksi blok yang dilepas terbang kembali ke mempool Node Anda sebagai titik oranye. Mode Halving: batang subsidi per blok untuk 10 era pertama (50, 25, 12,5 BTC, dan seterusnya), garis hijau pasokan kumulatif, dan penanda oranye di tinggi blok pilihan.",
    dispose: () => stop(),
  };
}
