// Visual Modul 1 Menengah: menambang header sungguhan (SHA-256 ganda atas header 80 byte) per frame dengan odometer
// nonce, cincin 64 nibble hash, dan pohon Merkle 3D dengan jalur bukti. Akar Merkle masuk ke header: mengubah transaksi
// membuat nonce yang sudah ditemukan tidak berlaku lagi.
import { bytesToHex } from "@noble/hashes/utils.js";
import { icon } from "../../components/icon";
import { statusBadge } from "../../components/ui";
import { buildMerkle, merkleProof, txidFromText, verifyProof } from "../../core/merkle";
import { type Header, bitsToTarget, blockHash, expectedAttempts, leadingZeroBits, meetsTarget, mineRange, serializeHeader, targetHex, zeroBitsToCompact } from "../../core/pow";
import type { MineView } from "../../three/data/levelViews";
import { odometerDigits, proofHighlights, treeLayout } from "../../three/data/mineMerkle";
import type { Stage } from "../../three/stage";
import { fill, h } from "../../ui/dom";
import { type LevelVisual, placeLabels } from "./levelRoom";

const NS = "http://www.w3.org/2000/svg";
const short = (s: string) => `${s.slice(0, 8)}…${s.slice(-6)}`;
const fmt = (n: number) => n.toLocaleString("id-ID");
const PREV = txidFromText("blok sebelumnya (contoh edukatif)");
const TIME = 1_767_225_600; // 1 Jan 2026 UTC, tetap agar demo deterministik
const DEFAULT_TXS = ["Coinbase: hadiah penambang", "Alice → Bob 0,5", "Bob → Carol 0,2", "Carol → Dave 0,1", "Dave → Erin 0,05"];
const BITS = [8, 12, 16, 20];

export function m1mVisual(stage: Stage): LevelVisual {
  let txs = [...DEFAULT_TXS];
  let selected = 1;
  let mode: "mining" | "merkle" = "mining";
  let zeroBits = 16;
  let nonce = 0;
  let lastHash = "";
  let found: { nonce: number; hash: string; attempts: number; ms: number } | null = null;
  let mining = false;
  let attempts = 0;
  let t0 = 0;
  let raf = 0;
  let chunk = 2000;

  const tree = () => buildMerkle(txs.map(txidFromText));
  const header = (n: number): Header => ({ version: 0x20000000, prevHash: PREV, merkleRoot: tree().root, time: TIME, bits: zeroBitsToCompact(zeroBits), nonce: n });
  const target = () => bitsToTarget(zeroBitsToCompact(zeroBits));
  const reduced = () => document.documentElement.hasAttribute("data-reduced") || matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---------- Kendali ----------
  const modeBtns = (["mining", "merkle"] as const).map((m) => {
    const b = h("button", { type: "button", class: "ghost hud-btn", "aria-pressed": "false" }, m === "mining" ? "Mining" : "Pohon Merkle");
    b.addEventListener("click", () => { mode = m; render(); });
    return b;
  });
  const odo = h("div", { class: "odometer", role: "img", "aria-label": "Nonce" }, ...Array.from({ length: 10 }, () => h("span", { class: "odo-digit" }, h("span", { class: "odo-strip" }, ..."0123456789".split("").map((d) => h("span", {}, d))))));
  const bitsSel = h("select", { id: "m1m-bits", "aria-label": "Tingkat kesulitan" }, ...BITS.map((b) => h("option", { value: String(b), selected: b === zeroBits }, `${b} bit nol (≈ ${fmt(2 ** b)} percobaan)`))) as HTMLSelectElement;
  bitsSel.addEventListener("change", () => { stop(); zeroBits = Number(bitsSel.value); found = null; render(); });
  const startBtn = h("button", { type: "button", class: "btn primary" }, icon("cube"), h("span", {}, "Mulai menambang"));
  const stopBtn = h("button", { type: "button", class: "btn ghost" }, "Berhenti");
  startBtn.addEventListener("click", start);
  stopBtn.addEventListener("click", () => { stop(); render(); });
  const miningStats = h("p", { class: "note lr-status", "aria-live": "polite" });
  const miningCtl = h("div", { class: "lr-mode" }, h("p", { class: "hud-label" }, "Nonce"), odo, h("label", { for: "m1m-bits", class: "lr-label" }, "Syarat target"), bitsSel, h("div", { class: "row" }, startBtn, stopBtn), miningStats);

  const txBtns = h("div", { class: "row", role: "group", "aria-label": "Pilih transaksi untuk dibuktikan" });
  const txIn = h("input", { type: "text", id: "m1m-tx", autocomplete: "off", spellcheck: false }) as HTMLInputElement;
  txIn.addEventListener("input", () => { txs[selected] = txIn.value; onTreeChange(); });
  const addBtn = h("button", { type: "button", class: "btn ghost" }, "+ Transaksi");
  const delBtn = h("button", { type: "button", class: "btn ghost" }, "− Transaksi");
  addBtn.addEventListener("click", () => { if (txs.length < 8) { txs.push(`Transaksi baru ${txs.length}`); onTreeChange(); } });
  delBtn.addEventListener("click", () => { if (txs.length > 1) { txs.pop(); selected = Math.min(selected, txs.length - 1); onTreeChange(); } });
  const merkleStats = h("p", { class: "note lr-status", "aria-live": "polite" });
  const merkleCtl = h("div", { class: "lr-mode" }, txBtns, h("label", { for: "m1m-tx", class: "lr-label" }, "Isi transaksi terpilih"), txIn, h("div", { class: "row" }, addBtn, delBtn), merkleStats);

  const controls = h("div", { class: "lr-controls panel" }, h("div", { class: "row", role: "group", "aria-label": "Bagian visual" }, ...modeBtns), miningCtl, merkleCtl);
  const data = h("div", { "aria-live": "polite" });
  const fallback = h("div", { class: "lr-fallback" });
  const labels = h("div", { class: "lr-labels", "aria-hidden": "true" });

  // ---------- Mining sungguhan, dipotong per frame ----------
  function start() {
    if (mining) return;
    found = null;
    mining = true;
    attempts = 0;
    nonce = 0;
    t0 = performance.now();
    chunk = 2000;
    const step = () => {
      if (!mining) return;
      const s = performance.now();
      const r = mineRange(header(0), target(), nonce, chunk);
      attempts += r.attempts;
      if (r.nonce !== null && r.hash !== null) {
        nonce = r.nonce;
        lastHash = r.hash;
        found = { nonce: r.nonce, hash: r.hash, attempts, ms: performance.now() - t0 };
        mining = false;
        render();
        return;
      }
      nonce += r.attempts;
      lastHash = blockHash(header(nonce - 1)); // hash percobaan terakhir untuk cincin dan odometer
      const took = performance.now() - s;
      chunk = Math.max(200, Math.min(40000, Math.round(chunk * (took > 0 ? 8 / took : 2)))); // ±8 ms per frame
      // Tiap frame: hanya odometer, cincin hash, dan statistik. Zona Data/pohon cukup 4× per detik (hemat DOM).
      if (performance.now() - lastFull > 250) render(); else renderLight();
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  }
  function stop() {
    mining = false;
    cancelAnimationFrame(raf);
  }
  function onTreeChange() {
    if (found) { lastHash = blockHash(header(found.nonce)); }
    render();
  }

  // ---------- Gambar ----------
  function view(): MineView {
    const t = tree();
    const hash = lastHash || blockHash(header(nonce));
    return { kind: "mine", mode, hash, zeroBits, meets: meetsTarget(hash, target()), mining, tree: { levels: t.levels, duplicated: t.duplicated, root: t.root }, selected };
  }
  function setOdometer(n: number) {
    odometerDigits(n).forEach((d, i) => { (odo.children[i].firstElementChild as HTMLElement).style.transform = `translateY(${-d * 10}%)`; });
    odo.setAttribute("aria-label", `Nonce ${fmt(n)}`);
  }

  let lastFull = 0;
  function renderLight() {
    stage.levelView("lv-m1-menengah", view());
    setOdometer(nonce);
    const rate = attempts && (performance.now() - t0) > 0 ? Math.round(attempts / ((performance.now() - t0) / 1000)) : 0;
    miningStats.textContent = `Menambang… ${fmt(attempts)} percobaan (${fmt(rate)}/detik). Rata-rata dibutuhkan ≈ ${fmt(Math.round(expectedAttempts(target())))}.`;
  }

  function render() {
    lastFull = performance.now();
    const v = view();
    stage.levelView("lv-m1-menengah", v);
    modeBtns.forEach((b, i) => b.setAttribute("aria-pressed", String(["mining", "merkle"][i] === mode)));
    miningCtl.hidden = mode !== "mining";
    merkleCtl.hidden = mode !== "merkle";
    odo.classList.toggle("odo-instant", reduced() || mining);
    setOdometer(found ? found.nonce : nonce);
    startBtn.toggleAttribute("disabled", mining);
    stopBtn.toggleAttribute("disabled", !mining);
    bitsSel.toggleAttribute("disabled", mining);
    const rate = attempts && (performance.now() - t0) > 0 ? Math.round(attempts / ((performance.now() - t0) / 1000)) : 0;
    miningStats.textContent = mining
      ? `Menambang… ${fmt(attempts)} percobaan (${fmt(rate)}/detik). Rata-rata dibutuhkan ≈ ${fmt(Math.round(expectedAttempts(target())))}.`
      : found && v.meets ? `Ditemukan setelah ${fmt(found.attempts)} percobaan (${(found.ms / 1000).toFixed(2)} dtk): hash memenuhi target. Kubus menyala oranye.`
      : found ? "Transaksi berubah → akar Merkle dan header berubah → nonce ini tidak lagi menghasilkan hash yang memenuhi target. Tambang ulang."
      : `Belum ada nonce yang memenuhi syarat ${zeroBits} bit nol. Tekan Mulai.`;

    const t = tree();
    fill(txBtns, ...txs.map((_, i) => {
      const b = h("button", { type: "button", class: `ghost hud-btn${i === selected ? " on" : ""}`, "aria-pressed": String(i === selected) }, `tx${i}`);
      b.addEventListener("click", () => { selected = i; render(); });
      return b;
    }));
    if (document.activeElement !== txIn) txIn.value = txs[selected];
    addBtn.toggleAttribute("disabled", txs.length >= 8);
    delBtn.toggleAttribute("disabled", txs.length <= 1);
    const proof = merkleProof(t, selected);
    const ver = verifyProof(t.levels[0][selected], proof, t.root);
    merkleStats.textContent = `Bukti untuk tx${selected}: ${proof.length} hash saudara (bukan ${txs.length} transaksi). Hasil verifikasi: ${ver.ok ? "cocok dengan akar ✔" : "TIDAK cocok ✘"}.`;

    // Zona Data
    const hd = header(found ? found.nonce : nonce);
    if (mode === "mining") {
      fill(data,
        h("h2", { class: "lr-sub" }, "Header yang ditambang"),
        statusBadge(v.meets ? "ok" : "danger", v.meets ? "Memenuhi target" : "Belum memenuhi"),
        h("table", { class: "kv" }, h("tbody", {},
          h("tr", {}, h("th", { scope: "row" }, "Versi"), h("td", { class: "mono" }, "0x20000000")),
          h("tr", {}, h("th", { scope: "row" }, "Hash sebelumnya"), h("td", {}, h("code", { class: "hex" }, PREV))),
          h("tr", {}, h("th", { scope: "row" }, "Akar Merkle"), h("td", {}, h("code", { class: "hex" }, t.root))),
          h("tr", {}, h("th", { scope: "row" }, "Waktu"), h("td", { class: "mono" }, new Date(TIME * 1000).toISOString().replace(".000Z", " UTC").replace("T", " "))),
          h("tr", {}, h("th", { scope: "row" }, "Bits"), h("td", { class: "mono" }, `0x${zeroBitsToCompact(zeroBits).toString(16)}`)),
          h("tr", {}, h("th", { scope: "row" }, "Nonce"), h("td", { class: "mono" }, fmt(hd.nonce))))),
        h("p", { class: "hud-label" }, "Hash (SHA-256 ganda, ditampilkan terbalik)"), h("code", { class: "hex" }, v.hash),
        h("p", { class: "note" }, `${leadingZeroBits(v.hash)} bit nol di depan; dibutuhkan ≥ ${zeroBits}.`),
        h("details", { class: "behind" }, h("summary", {}, "Header 80 byte (hex) dan target"), h("code", { class: "hex" }, bytesToHex(serializeHeader(hd))), h("p", { class: "note" }, "Target:"), h("code", { class: "hex" }, targetHex(target()))),
        h("p", { class: "note" }, "Penyederhanaan: hash sebelumnya dan waktu adalah contoh tetap; target jauh lebih mudah daripada Bitcoin sungguhan."));
    } else {
      fill(data,
        h("h2", { class: "lr-sub" }, `Bukti Merkle untuk tx${selected}`),
        statusBadge(ver.ok ? "ok" : "danger", ver.ok ? "Cocok dengan akar" : "Tidak cocok"),
        h("ol", { class: "lr-stage-list" }, ...proof.map((p, k) => h("li", {}, `Level ${k}: saudara di ${p.side === "left" ? "kiri" : "kanan"} `, h("code", {}, short(p.sibling))))),
        h("p", { class: "hud-label" }, "Jalur hash (daun → akar)"),
        h("ol", { class: "lr-stage-list" }, ...ver.path.map((x) => h("li", {}, h("code", {}, short(x))))),
        h("p", { class: "hud-label" }, "Akar Merkle"), h("code", { class: "hex" }, t.root),
        h("h2", { class: "lr-sub" }, "Transaksi (txid)"),
        h("ol", { class: "lr-stage-list" }, ...txs.map((x, i) => h("li", { class: i === selected ? "on" : "" }, `${x} · `, h("code", {}, short(t.levels[0][i]))))),
        t.duplicated.some(Boolean) ? h("p", { class: "note" }, "Ada level berjumlah ganjil: elemen terakhir dipasangkan dengan dirinya sendiri (digambar transparan), sesuai aturan Bitcoin.") : null);
    }

    // Ilustrasi 2D
    const nodes = treeLayout(t, 30, 34);
    const hl = proofHighlights(t, selected);
    const role = (l: number, i: number, dup: boolean) => hl.find((x) => x.level === l && x.index === i && x.duplicate === dup)?.role;
    const minX = Math.min(...nodes.map((n) => n.x)), maxY = Math.max(...nodes.map((n) => n.y));
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", `${minX - 20} -10 ${Math.max(...nodes.map((n) => n.x)) - minX + 40} ${maxY + 40}`);
    svg.setAttribute("class", "fallback-svg");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", `Ilustrasi pohon Merkle ${txs.length} transaksi; jalur bukti tx${selected} disorot. ${v.meets ? "Header memenuhi target." : "Header belum memenuhi target."}`);
    for (const n of nodes) {
      const r = document.createElementNS(NS, "rect");
      const ro = role(n.level, n.index, n.duplicate);
      for (const [k, val] of [["x", n.x - 8], ["y", maxY - n.y + 8], ["width", 16], ["height", 16], ["class", `fb-block${ro === "saudara" ? " fb-new" : ro ? " fb-path" : ""}${n.duplicate ? " fb-dup" : ""}`]] as const) r.setAttribute(k, String(val));
      svg.append(r);
    }
    fill(fallback, svg);
  }

  // Label 3D
  const headTag = h("span", { class: "lr-tag" });
  const rootTag = h("span", { class: "lr-tag" }, "Akar Merkle → header");
  const leafTags = Array.from({ length: 8 }, () => h("span", { class: "lr-tag lr-field" }));
  labels.append(headTag, rootTag, ...leafTags);
  let sig = "";
  stage.onAnchors((a) => {
    let nx = `${mode}|${txs.length}|${selected}|${found?.nonce}|${mining}|`;
    for (const [k, p] of a) nx += `${k}:${Math.round(p.x)},${Math.round(p.y)},${p.visible}|`;
    if (nx === sig) return;
    sig = nx;
    headTag.textContent = `Header · ${view().meets ? "✔ memenuhi target" : "✘ belum"}`;
    const items: { el: HTMLElement; x: number; y: number; visible: boolean }[] = [];
    const ph = a.get("header"), pr = a.get("root");
    items.push({ el: headTag, x: ph?.x ?? 0, y: ph?.y ?? 0, visible: !!ph?.visible });
    items.push({ el: rootTag, x: pr?.x ?? 0, y: pr?.y ?? 0, visible: !!pr?.visible && mode === "merkle" });
    leafTags.forEach((el, i) => {
      const p = a.get(`leaf:${i}`);
      el.textContent = i < txs.length ? `tx${i}` : "";
      items.push({ el, x: p?.x ?? 0, y: (p?.y ?? 0) + 26, visible: i < txs.length && !!p?.visible && mode === "merkle" });
    });
    placeLabels(items);
  });
  stage.onPick((key) => {
    if (key === "header") { mode = "mining"; render(); }
    else if (key.startsWith("leaf:")) { selected = Number(key.slice(5)); mode = "merkle"; render(); }
  });

  render();
  return {
    controls, fallback, data, labels,
    description: "Visual 3D: kiri, kubus header blok yang sedang ditambang, dikelilingi 64 batang yang tingginya sama dengan 64 digit heksadesimal hash percobaan terakhir; batang terdepan yang wajib nol berwarna hijau bila nol dan merah bila tidak; kubus menyala oranye bila hash memenuhi target. Kanan, pohon Merkle transaksi: jalur bukti transaksi terpilih menyala cyan, hash saudara yang menjadi bukti berwarna oranye, node duplikat transparan; garis oranye menghubungkan akar Merkle ke header. Semua nilai ada di zona Data.",
    dispose: () => stop(),
  };
}
