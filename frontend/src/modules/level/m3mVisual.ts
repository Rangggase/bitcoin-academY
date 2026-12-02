// Visual Modul 3 Menengah: "mesin transaksi". Koin terpilih ditarik ke mesin, dilebur menjadi output (penerima) dan
// kembalian; fee terlihat sebagai serpihan yang menuju penambang. Zona Data memperlihatkan hex transaksi mentah dengan
// setiap field berwarna; menyorot satu field menyorot objek 3D-nya, dan sebaliknya.
// Sumber data: jembatan publik txSession (pembuat transaksi di Materi). Berkas ini tidak pernah melihat kunci, dan
// TIDAK bisa menyiarkan: tombol "Tinjau dan siarkan" hanya meminta pembuat transaksi membuka layar konfirmasi.
import { hexToBytes } from "@noble/hashes/utils.js";
import { statusBadge } from "../../components/ui";
import { type Group, type Segment, annotateTx } from "../../core/txannotate";
import { fmtSat } from "../../core/utxo";
import type { MachineState, MachineView } from "../../three/data/levelViews";
import { conserved } from "../../three/data/txMachine";
import type { Stage } from "../../three/stage";
import { fill, h } from "../../ui/dom";
import { type TxCommand, type TxPublic, resetTx, sendTxCommand, subscribeTx, txSnapshot } from "../../ui/txSession";
import { type LevelVisual, placeLabels } from "./levelRoom";

const NS = "http://www.w3.org/2000/svg";
const ROOM = "lv-m3-menengah";
const MAX_WALLET = 12; // koin dompet yang digambar (sisanya tetap ada di daftar Materi)
const GROUP_LABEL: Record<Group, string> = { version: "Versi", marker: "Marker/flag SegWit", count: "Jumlah", input: "Input", output: "Output", witness: "Witness", locktime: "Locktime" };

/** Ref objek 3D untuk satu segmen hex: "in:<i>" (input & witness-nya) atau "out:<i>". */
export function segmentRef(label: string): string | null {
  const m = /^(Input|Output|Witness input) (\d+)/.exec(label);
  if (!m) return null;
  return `${m[1] === "Output" ? "out" : "in"}:${m[2]}`;
}

/** Keadaan mesin dari snapshot publik pembuat transaksi. */
export function machineState(s: TxPublic): MachineState {
  if (s.published) return "tersiar";
  if (s.result) return s.result.tampered || s.result.valid.some((v) => !v) ? "tidak-valid" : "tersusun";
  if (s.error) return "gagal";
  return s.coins.some((c) => c.selected) ? "siap" : "kosong";
}

export function machineView(s: TxPublic, focus: string | null): MachineView {
  const r = s.result;
  const inputs = r ? r.inputs : s.coins.filter((c) => c.selected).map((c) => ({ id: c.id, txid: c.txid, value: c.value }));
  const used = new Set(inputs.map((c) => c.id));
  return {
    kind: "machine",
    state: machineState(s),
    wallet: s.coins.filter((c) => !used.has(c.id)).slice(0, MAX_WALLET).map((c) => ({ id: c.id, value: c.value, usable: c.usable, txid: c.txid })),
    inputs,
    outs: r ? r.outs.map((o) => ({ role: o.role, value: o.value })) : [],
    fee: r ? r.fee : null,
    buildKey: r ? r.wtxid : null,
    focus,
  };
}

const STATE_TEXT: Record<MachineState, string> = {
  kosong: "Pilih koin (input) untuk dimasukkan ke mesin.",
  siap: "Koin terpilih menunggu di antrean. Tekan “Susun dan tandatangani”.",
  tersusun: "Koin input dilebur habis. Keluar koin baru: penerima dan kembalian. Selisihnya, fee, menjadi serpihan untuk penambang.",
  gagal: "Mesin menolak: transaksi tidak bisa disusun.",
  "tidak-valid": "Tanda tangan TIDAK valid: node akan menolak transaksi ini.",
  tersiar: "Transaksi sudah disiarkan ke jaringan uji (0 konfirmasi sampai masuk blok).",
};

export function m3mVisual(stage: Stage): LevelVisual {
  let focus: string | null = null;
  let note: string | null = null; // pesan sesaat dari kendali (mis. pembuat transaksi belum ada)

  const send = (c: TxCommand) => {
    note = sendTxCommand(c) ? null : "Pembuat transaksi belum termuat. Buka Materi bagian 3.";
    if (note) render();
  };

  // ---------- Kendali ----------
  const badges = h("div", { class: "row" });
  const demo = h("button", { type: "button", class: "btn ghost", id: "m3m-demo" }, "Coba cepat: dompet uji + koin SIMULASI");
  demo.addEventListener("click", () => send({ kind: "demo" }));
  const coinRow = h("div", { class: "row lr-coin-row", role: "group", "aria-label": "Pilih koin input" });
  const auto = h("button", { type: "button", class: "btn ghost", id: "m3m-auto" }, "Pilih otomatis");
  auto.addEventListener("click", () => send({ kind: "auto" }));
  const build = h("button", { type: "button", class: "btn", id: "m3m-build" }, "Susun dan tandatangani");
  build.addEventListener("click", () => send({ kind: "build" }));
  const review = h("button", { type: "button", class: "btn ghost", id: "m3m-review" }, "Tinjau dan siarkan…");
  review.addEventListener("click", () => send({ kind: "review" }));
  const status = h("p", { class: "note lr-status", "aria-live": "polite", id: "m3m-status" });
  const controls = h("div", { class: "lr-controls panel" }, badges, h("div", { class: "row" }, demo), coinRow, h("div", { class: "row" }, auto, build, review), status);
  const data = h("div");
  const fallback = h("div", { class: "lr-fallback" });
  const labels = h("div", { class: "lr-labels", "aria-hidden": "true" });

  const setFocus = (k: string | null) => {
    if (focus === k) return;
    focus = k;
    ver++;
    stage.levelView(ROOM, machineView(txSnapshot(), focus));
    paintFocus();
  };

  // ---------- Hex berwarna (dibangun ulang hanya bila transaksinya berubah) ----------
  let hexKey = "";
  const hexBox = h("div", { class: "txview" });
  const focusBtns = h("div", { class: "row", role: "group", "aria-label": "Sorot bagian transaksi" });
  function buildHex(hex: string, s: TxPublic) {
    let segs: Segment[] = [];
    try { segs = annotateTx(hexToBytes(hex)); } catch { fill(hexBox, h("p", { class: "result bad" }, "Hex transaksi tidak bisa diurai.")); return; }
    const present = [...new Set(segs.map((x) => x.group))];
    const spans = segs.map((x) => {
      const ref = segmentRef(x.label);
      const sp = h("span", { class: `seg seg-${x.group}`, title: `${x.label}: ${x.note}`, ...(ref ? { "data-ref": ref } : {}) }, x.hex);
      if (ref) {
        sp.addEventListener("mouseenter", () => setFocus(ref));
        sp.addEventListener("mouseleave", () => setFocus(null));
      }
      return sp;
    });
    fill(hexBox,
      h("div", { class: "legend", "aria-label": "Legenda warna" }, ...present.map((g) => h("span", { class: `lg seg-${g}` }, GROUP_LABEL[g]))),
      h("p", { class: "hexblock", id: "m3m-hex", "aria-label": "Hex transaksi bertanda tangan, berwarna per field" }, ...spans));
    const r = s.result!;
    const btn = (ref: string, text: string) => {
      const b = h("button", { type: "button", class: "ghost hud-btn", "data-ref": ref, "aria-pressed": "false" }, text);
      b.addEventListener("click", () => setFocus(focus === ref ? null : ref));
      return b;
    };
    fill(focusBtns,
      ...r.inputs.map((c, i) => btn(`in:${i}`, `Input ${i} · ${fmtSat(c.value)}`)),
      ...r.outs.map((o, i) => btn(`out:${i}`, `Output ${i} · ${o.role === "change" ? "kembalian" : "penerima"}`)),
      btn("fee", `Fee · ${fmtSat(r.fee)}`));
  }
  function paintFocus() {
    for (const el of hexBox.querySelectorAll<HTMLElement>("[data-ref]")) el.classList.toggle("hl", el.dataset.ref === focus);
    for (const el of focusBtns.querySelectorAll<HTMLElement>("[data-ref]")) { el.setAttribute("aria-pressed", String(el.dataset.ref === focus)); el.classList.toggle("on", el.dataset.ref === focus); }
    hexBox.classList.toggle("focusing", !!focus && focus !== "fee" && focus !== "mesin");
  }

  // ---------- Gambar ----------
  let rowSig = "";
  function render() {
    const s = txSnapshot();
    const r = s.result;
    if (!r) focus = null; // sorotan hanya bermakna untuk transaksi yang tersusun
    const v = machineView(s, focus);
    stage.levelView(ROOM, v);

    fill(badges,
      s.network ? statusBadge("nyata", `Jaringan uji · ${s.network}`) : null,
      s.simulated ? statusBadge("simulasi", "SIMULASI: koin contoh, tidak bisa disiarkan") : null,
      !s.hasWallet ? h("span", { class: "note" }, "Belum ada dompet uji.") : null);

    // Tombol koin dibangun ulang hanya bila daftar koin berubah (fokus keyboard tidak hilang).
    const sig = s.coins.map((c) => `${c.id}:${c.usable}`).join("|");
    if (sig !== rowSig) {
      rowSig = sig;
      fill(coinRow, ...s.coins.map((c, i) => {
        const b = h("button", { type: "button", class: "ghost hud-btn", "data-coin": c.id, ...(c.usable ? {} : { disabled: true, title: "Belum terkonfirmasi: belum bisa dipakai" }) }, `#${i + 1} · ${fmtSat(c.value)}`);
        b.addEventListener("click", () => send({ kind: "toggle", id: c.id }));
        return b;
      }));
    }
    for (const c of s.coins) {
      const b = coinRow.querySelector<HTMLElement>(`[data-coin="${CSS.escape(c.id)}"]`);
      b?.setAttribute("aria-pressed", String(c.selected));
      b?.classList.toggle("on", c.selected);
    }
    coinRow.hidden = !s.coins.length;
    const anySel = s.coins.some((c) => c.selected);
    auto.toggleAttribute("disabled", !s.coins.length);
    build.toggleAttribute("disabled", !anySel || s.sending);
    const canReview = !!r && s.preGate.allowed && !s.sending && !s.published;
    review.toggleAttribute("disabled", !canReview);
    review.textContent = `Tinjau dan siarkan${s.network ? ` ke ${s.network}` : ""}…`;
    const why = r && !canReview && !s.published ? (s.preGate.reasons[0] ?? null) : null;
    fill(status, note ?? (s.error ? `Mesin menolak: ${s.error}` : STATE_TEXT[v.state]), why ? h("span", { class: "lr-why" }, ` Siaran: ${why}`) : null);
    status.classList.toggle("bad", !!s.error || v.state === "tidak-valid");

    renderData(s, v);
    fill(fallback, fallbackSvg(v));
  }

  function renderData(s: TxPublic, v: MachineView) {
    const r = s.result;
    if (!r) {
      hexKey = "";
      fill(data,
        h("h2", { class: "lr-sub" }, "Transaksi"),
        h("p", { class: "note" }, s.error ? `Belum tersusun: ${s.error}` : "Belum ada transaksi tersusun. Pilih koin lalu tekan “Susun dan tandatangani”, atau pakai “Coba cepat”."),
        v.inputs.length ? h("p", { class: "note mono" }, `Antrean input: ${v.inputs.map((c) => fmtSat(c.value)).join(" + ")} = ${fmtSat(v.inputs.reduce((a, c) => a + c.value, 0))} sat`) : null,
        safety());
      return;
    }
    if (hexKey !== r.wtxid) { hexKey = r.wtxid; buildHex(r.hex, s); }
    const ok = conserved(v);
    const allValid = r.valid.length > 0 && r.valid.every(Boolean) && !r.tampered;
    fill(data,
      h("h2", { class: "lr-sub" }, "Transaksi"),
      statusBadge(allValid ? "ok" : "danger", allValid ? "Tanda tangan valid" : "Tanda tangan TIDAK valid"),
      s.simulated ? statusBadge("simulasi", "Koin SIMULASI") : null,
      h("table", { class: "kv" }, h("tbody", {},
        h("tr", {}, h("th", { scope: "row" }, "Input"), h("td", { class: "mono" }, `${r.inputs.map((c) => fmtSat(c.value)).join(" + ")} = ${fmtSat(r.inputTotal)} sat`)),
        ...r.outs.map((o, i) => h("tr", {}, h("th", { scope: "row" }, `Output ${i}`), h("td", {}, h("span", { class: "mono" }, `${fmtSat(o.value)} sat · ${o.role === "change" ? "kembalian (milik Anda)" : "penerima"}`), h("br", {}), h("code", { class: "hex" }, o.address)))),
        h("tr", {}, h("th", { scope: "row" }, "Fee"), h("td", { class: "mono" }, `${fmtSat(r.fee)} sat · ${r.feeRate.toFixed(2).replace(".", ",")} sat/vB`)),
        h("tr", {}, h("th", { scope: "row" }, "Ukuran"), h("td", { class: "mono" }, `${fmtSat(r.vsize)} vB · ${fmtSat(r.weight)} WU · ${fmtSat(r.size)} byte`)))),
      h("p", { class: `note mono${ok ? "" : " result bad"}`, id: "m3m-sum" }, `${fmtSat(r.inputTotal)} = ${r.outs.map((o) => fmtSat(o.value)).join(" + ")} + ${fmtSat(r.fee)} (fee) ${ok ? "✓" : "✗"}`),
      h("p", { class: "note" }, "Fee tidak punya output sendiri: ia adalah selisih input − output, diambil penambang yang memasukkan transaksi ke blok."),
      r.changeAbsorbed ? h("p", { class: "note" }, `Kembalian ${fmtSat(r.changeAbsorbed)} sat terlalu kecil (debu), jadi ikut menjadi fee.`) : null,
      r.belowMinRelay ? h("p", { class: "result bad" }, "Fee di bawah batas relay minimum: node kemungkinan menolak.") : null,
      h("h2", { class: "lr-sub" }, "Verifikasi tanda tangan (lokal)"),
      h("ul", {}, ...r.valid.map((ok2, i) => h("li", { class: ok2 ? "" : "result bad" }, `Input ${i}: ${ok2 ? "valid" : "TIDAK valid"}`))),
      r.tampered ? h("p", { class: "result bad" }, "Tanda tangan sengaja dirusak (latihan). Mesin menandai output merah: transaksi ini akan ditolak node.") : null,
      h("h2", { class: "lr-sub" }, "Raw transaction (hex)"),
      h("p", { class: "note" }, "Sorot satu bagian untuk melihat objeknya di mesin. Arahkan kursor ke hex untuk penjelasan field."),
      focusBtns,
      hexBox,
      h("table", { class: "kv" }, h("tbody", {},
        h("tr", {}, h("th", { scope: "row" }, "txid"), h("td", {}, h("code", { class: "hex", id: "m3m-txid" }, r.txid))),
        h("tr", {}, h("th", { scope: "row" }, "wtxid"), h("td", {}, h("code", { class: "hex" }, r.wtxid))))),
      h("p", { class: "note" }, "txid tidak memuat witness (tanda tangan), jadi tidak berubah walau witness diganti; wtxid memuatnya."),
      s.published ? h("div", {}, h("p", { class: "result ok" }, `Tersiar. txid ${s.published.txid}`), s.published.url ? h("p", {}, h("a", { href: s.published.url, target: "_blank", rel: "noopener noreferrer" }, "Lihat di explorer ↗")) : null) : null,
      safety());
    paintFocus();
  }

  const safety = () => h("p", { class: "note" }, "Hanya jaringan uji. Visual ini tidak pernah menyiarkan: “Tinjau dan siarkan” membuka layar konfirmasi, dan siaran baru terjadi setelah Anda mencentang “Saya mengerti ini jaringan uji”, mengetik kata konfirmasi, lalu menekan Siarkan.");

  function fallbackSvg(v: MachineView): SVGSVGElement {
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 480 220");
    svg.setAttribute("class", "fallback-svg");
    svg.setAttribute("role", "img");
    const built = v.state === "tersusun" || v.state === "tidak-valid" || v.state === "tersiar";
    svg.setAttribute("aria-label", `Ilustrasi mesin transaksi: ${v.inputs.length} koin input${v.inputs.length ? ` (${v.inputs.map((c) => fmtSat(c.value)).join(", ")} sat)` : ""}${built ? ` menjadi ${v.outs.map((o) => `${o.role === "change" ? "kembalian" : "penerima"} ${fmtSat(o.value)} sat`).join(", ")}; fee ${fmtSat(v.fee ?? 0)} sat ke penambang` : ""}.`);
    const add = (tag: string, attrs: Record<string, string | number>, text?: string) => {
      const el = document.createElementNS(NS, tag);
      for (const [k, val] of Object.entries(attrs)) el.setAttribute(k, String(val));
      if (text) el.textContent = text;
      svg.append(el);
    };
    const col = (n: number, i: number) => 125 + (i - (n - 1) / 2) * Math.min(70, 180 / Math.max(1, n));
    v.inputs.forEach((c, i) => {
      add("circle", { cx: 60, cy: col(v.inputs.length, i), r: 20, class: "fb-block fb-path" });
      add("text", { x: 60, y: col(v.inputs.length, i) + 4, "text-anchor": "middle", class: "fb-text" }, fmtSat(c.value));
    });
    add("rect", { x: 190, y: 90, width: 80, height: 70, class: `fb-block${v.state === "gagal" || v.state === "tidak-valid" ? " fb-bad" : ""}` });
    add("text", { x: 230, y: 129, "text-anchor": "middle", class: "fb-text" }, "mesin");
    add("line", { x1: 90, y1: 125, x2: 186, y2: 125, class: "fb-seg fb-terbuka" });
    add("line", { x1: 274, y1: 125, x2: 384, y2: 125, class: "fb-seg fb-terbuka" });
    add("line", { x1: 230, y1: 88, x2: 230, y2: 46, class: "fb-seg fb-secret" });
    add("rect", { x: 180, y: 12, width: 100, height: 30, class: "fb-block fb-secret" });
    add("text", { x: 230, y: 31, "text-anchor": "middle", class: "fb-text" }, v.fee !== null ? `fee ${fmtSat(v.fee)}` : "penambang");
    v.outs.forEach((o, i) => {
      add("circle", { cx: 410, cy: col(v.outs.length, i), r: 22, class: `fb-block${v.state === "tidak-valid" ? " fb-bad" : " fb-path"}` });
      add("text", { x: 410, y: col(v.outs.length, i) + 4, "text-anchor": "middle", class: "fb-text" }, fmtSat(o.value));
      add("text", { x: 410, y: col(v.outs.length, i) + 36, "text-anchor": "middle", class: "fb-text" }, o.role === "change" ? "kembalian" : "penerima");
    });
    return svg;
  }

  // ---------- Label 3D ----------
  const tags = new Map<string, HTMLElement>();
  const tag = (k: string) => { let el = tags.get(k); if (!el) { el = h("span", { class: "lr-tag" }); tags.set(k, el); labels.append(el); } return el; };
  let sig = "";
  let ver = 0;
  stage.onAnchors((a) => {
    let nx = `${ver}|`;
    for (const [k, p] of a) nx += `${k}:${Math.round(p.x)},${Math.round(p.y)},${p.visible}|`;
    if (nx === sig) return;
    sig = nx;
    const s = txSnapshot();
    const v = machineView(s, focus);
    const firstWallet = v.wallet[0] ? `w:${v.wallet[0].id}` : null;
    const items: { el: HTMLElement; x: number; y: number; visible: boolean }[] = [];
    const used = new Set<string>();
    for (const [k, p] of a) {
      let text = "", bad = false;
      if (k === "mesin") { text = v.state === "gagal" ? "Mesin: ditolak" : "Mesin transaksi"; bad = v.state === "gagal"; }
      else if (k === "fee") text = v.fee !== null ? `Fee ${fmtSat(v.fee)} sat → penambang` : "Penambang";
      else if (k.startsWith("in:")) { text = `Input ${k.slice(3)}`; if ((v.state === "tersusun" || v.state === "tidak-valid" || v.state === "tersiar") && focus !== k) continue; }
      else if (k.startsWith("out:")) { const o = v.outs[Number(k.slice(4))]; if (!o) continue; text = o.role === "change" ? "Kembalian" : "Penerima"; bad = v.state === "tidak-valid"; }
      else if (k === firstWallet) text = "Dompet";
      else continue;
      const el = tag(k);
      used.add(k);
      if (el.textContent !== text) el.textContent = text;
      el.classList.toggle("on", focus === k);
      el.classList.toggle("bad", bad);
      el.classList.toggle("secret", k === "fee");
      items.push({ el, x: p.x, y: p.y, visible: p.visible });
    }
    for (const [k, el] of tags) if (!used.has(k)) el.hidden = true;
    placeLabels(items);
  });
  stage.onPick((key) => {
    if (key.startsWith("w:")) send({ kind: "toggle", id: key.slice(2) });
    else if (key.startsWith("in:") && !txSnapshot().result) { const c = machineView(txSnapshot(), null).inputs[Number(key.slice(3))]; if (c) send({ kind: "toggle", id: c.id }); }
    else setFocus(focus === key ? null : key);
  });

  // Satu aksi di pembuat transaksi bisa memancarkan beberapa snapshot berturut-turut: gambar sekali saja.
  let queued = false;
  const unsub = subscribeTx(() => {
    ver++;
    if (queued) return;
    queued = true;
    queueMicrotask(() => { queued = false; render(); });
  });
  render();
  return {
    controls, fallback, data, labels,
    description: "Visual 3D: mesin transaksi. Koin dompet di kiri; koin yang dipilih sebagai input antre di depan mesin. Setelah transaksi disusun, koin input ditarik masuk dan dilebur habis (inti mesin berpendar), lalu koin baru keluar di kanan: penerima dan kembalian. Fee bukan koin: ia digambar sebagai serpihan yang terbang ke penambang di atas mesin. Tanda tangan tidak valid membuat output bertepi merah. Zona Data memuat hex transaksi mentah berwarna per field; menyorot satu bagian menyorot objeknya di mesin.",
    dispose: () => { unsub(); resetTx(); }, // meninggalkan level: pembuat transaksi (dan dompetnya) ikut dibuang
  };
}
