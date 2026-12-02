// Visual Modul 3 Expert: PSBT sebagai DOKUMEN yang berpindah antar penanda tangan dan mengumpulkan tanda tangan.
// Sumber data: jembatan publik studioSession (Studio PSBT multisig di Materi). Berkas ini tidak pernah melihat kunci
// privat: hanya hash glif dari kunci publik, ringkasan transaksi, status tanda tangan, dan txid. Visual tidak pernah
// menyiarkan: tombol "Tinjau siaran" hanya meminta Studio membuka modal konfirmasi dua langkah miliknya.
import { statusBadge } from "../../components/ui";
import { glyphFromHash } from "../../design/glyph";
import { type DocLayout, docLayout } from "../../three/data/docFlow";
import type { StudioView } from "../../three/data/levelViews";
import type { Stage } from "../../three/stage";
import { fill, h } from "../../ui/dom";
import { type StudioCommand, type StudioPublic, resetStudio, sendStudioCommand, studioSnapshot, subscribeStudio } from "../../ui/studioSession";
import { type LevelVisual, placeLabels } from "./levelRoom";

const NS = "http://www.w3.org/2000/svg";
const ROOM = "lv-m3-expert";
const fmt = (n: number) => n.toLocaleString("id-ID");
const short = (s: string, n = 10) => (s.length > n * 2 + 1 ? `${s.slice(0, n)}…${s.slice(-8)}` : s);

const ROLES: { at: StudioPublic["stage"]; role: string; text: string }[] = [
  { at: "tersusun", role: "1–2. Creator + Updater", text: "menyusun transaksi tak bertanda tangan, lalu menambahkan UTXO dan witnessScript" },
  { at: "tersusun", role: "3. Signer", text: "tiap penanda tangan menerima SALINAN dan menandatanganinya dengan kuncinya sendiri" },
  { at: "digabung", role: "4. Combiner", text: "mengumpulkan tanda tangan sebagian dari semua salinan ke satu dokumen" },
  { at: "final", role: "5–6. Finalizer + Extractor", text: "menyusun witness akhir dari m tanda tangan, lalu mengekstrak transaksi" },
  { at: "tersiar", role: "Siaran (opsional)", text: "hanya ke node regtest lokal Anda, hanya lewat layar konfirmasi dua langkah" },
];
const RANK: Record<StudioPublic["stage"], number> = { kosong: 0, kunci: 1, tersusun: 2, digabung: 3, final: 4, tersiar: 5 };

/** Tampilan publik untuk ruang 3D, dari snapshot jembatan. */
export function studioView(s: StudioPublic | null): StudioView {
  return {
    kind: "studio",
    m: s?.m ?? 2,
    stage: s?.stage ?? "kosong",
    signers: (s?.signers ?? []).map((k) => ({ n: k.n, glyph: k.glyph, scriptIndex: k.scriptIndex, signed: k.signed, inCombined: k.inCombined, used: k.used })),
    combinedValid: s?.combined ? s.combined.valid : null,
    mode: s?.mode ?? "sim",
    canReview: !!s?.gate?.allowed && s.stage === "final",
  };
}

/** Langkah berikutnya yang masuk akal untuk tombol "Langkah berikut". Tidak pernah menyiarkan. */
export function nextStep(s: StudioPublic | null): { label: string; cmd: StudioCommand } | null {
  if (!s) return null;
  const signed = s.signers.filter((k) => k.signed).length;
  if (s.stage === "kunci") return { label: "Creator + Updater: susun PSBT", cmd: { kind: "build" } };
  if (s.stage === "tersusun") {
    if (signed === 0) { const k = s.signers[0]; return { label: `Kirim salinan ke penanda tangan ${k.n}`, cmd: { kind: "sign", n: k.n } }; }
    if (signed < s.m) { const k = s.signers.find((x) => !x.signed)!; return { label: `Kirim salinan ke penanda tangan ${k.n}`, cmd: { kind: "sign", n: k.n } }; }
    return { label: `Combiner: kumpulkan ${signed} salinan`, cmd: { kind: "combine" } };
  }
  if (s.stage === "digabung") {
    if (s.combined && s.combined.valid && s.combined.sigs >= s.m) return { label: "Finalizer + Extractor", cmd: { kind: "finalize" } };
    const k = s.signers.find((x) => !x.signed);
    return k ? { label: `Kirim salinan ke penanda tangan ${k.n}`, cmd: { kind: "sign", n: k.n } } : null;
  }
  return null;
}

export function m3xVisual(stage: Stage): LevelVisual {
  let note: string | null = null;
  const cmd = (c: StudioCommand) => { note = sendStudioCommand(c) ? null : "Studio PSBT belum termuat. Buka Materi bagian 1."; if (note) render(); };

  // ---------- Kendali ----------
  const badges = h("div", { class: "row" });
  const keysBtn = h("button", { type: "button", class: "btn", id: "m3x-keys" }, "Buat 3 kunci uji (di memori tab)");
  keysBtn.addEventListener("click", () => cmd({ kind: "keys" }));
  const mSel = h("select", { id: "m3x-m" }, ...[1, 2, 3].map((v) => h("option", { value: String(v) }, `${v}-dari-3`))) as HTMLSelectElement;
  mSel.addEventListener("change", () => cmd({ kind: "m", m: Number(mSel.value) }));
  const quick = h("button", { type: "button", class: "btn ghost", id: "m3x-quick" }, "Coba cepat");
  quick.addEventListener("click", () => cmd({ kind: "quick" }));
  const build = h("button", { type: "button", class: "btn ghost", id: "m3x-build" }, "Susun ulang PSBT");
  build.addEventListener("click", () => cmd({ kind: "build" }));
  const next = h("button", { type: "button", class: "btn", id: "m3x-next" }, "Langkah berikut");
  next.addEventListener("click", () => { const r = nextStep(studioSnapshot()); if (r) cmd(r.cmd); });
  const signBtns = [1, 2, 3].map((n) => {
    const b = h("button", { type: "button", class: "ghost hud-btn", id: `m3x-sign-${n}` }, `Penanda tangan ${n}`);
    b.addEventListener("click", () => cmd({ kind: "sign", n }));
    return b;
  });
  const combine = h("button", { type: "button", class: "ghost hud-btn", id: "m3x-combine" }, "Combiner");
  combine.addEventListener("click", () => cmd({ kind: "combine" }));
  const finalize = h("button", { type: "button", class: "ghost hud-btn", id: "m3x-final" }, "Finalizer");
  finalize.addEventListener("click", () => cmd({ kind: "finalize" }));
  const review = h("button", { type: "button", class: "ghost hud-btn", id: "m3x-review" }, "Tinjau siaran…");
  review.addEventListener("click", () => { const s = studioSnapshot(); if (s?.gate?.allowed && s.stage === "final") cmd({ kind: "review" }); });
  const reviewNote = h("p", { class: "note", id: "m3x-review-note" });
  const flowCtl = h("div", {},
    h("div", { class: "row" }, h("label", { for: "m3x-m", class: "lr-label" }, "Skema", mSel), quick, build),
    h("div", { class: "row", role: "group", "aria-label": "Penanda tangan (masing-masing menandatangani salinannya sendiri)" }, ...signBtns),
    h("div", { class: "row", role: "group", "aria-label": "Peran PSBT dan siaran" }, combine, finalize, review),
    h("div", { class: "row" }, next), reviewNote);

  const status = h("p", { class: "note lr-status", "aria-live": "polite", id: "m3x-status" });
  const controls = h("div", { class: "lr-controls panel" }, badges, keysBtn, flowCtl, status);
  const data = h("div");
  const fallback = h("div", { class: "lr-fallback" });
  const labels = h("div", { class: "lr-labels", "aria-hidden": "true" });

  // ---------- Gambar ----------
  let ver = 0;
  function render() {
    ver++;
    const s = studioSnapshot();
    const v = studioView(s);
    stage.levelView(ROOM, v);
    const lay = docLayout(v);
    fill(badges,
      statusBadge("simulasi", s?.mode === "node" ? "Kunci acak di memori tab · node regtest LOKAL" : "Kunci acak di memori tab · koin TIRUAN · tanpa siaran"));
    keysBtn.style.display = s ? "none" : ""; // .btn memakai display sendiri, atribut hidden saja tidak cukup
    flowCtl.style.display = s ? "" : "none";
    if (s) {
      mSel.value = String(s.m);
      const nr = nextStep(s);
      next.textContent = nr ? `Langkah berikut: ${nr.label}` : s.stage === "final" ? "Selesai: transaksi lengkap" : s.stage === "tersiar" ? "Tersiar ke node regtest lokal" : "Langkah berikut";
      next.toggleAttribute("disabled", !nr);
      const r = RANK[s.stage];
      for (const [i, b] of signBtns.entries()) {
        const k = s.signers[i];
        b.toggleAttribute("disabled", !(r >= 2 && r < 4 && !k.signed));
        b.setAttribute("aria-pressed", String(k.signed));
        b.classList.toggle("on", k.signed);
        b.textContent = k.signed ? `Penanda tangan ${k.n} ✍` : `Penanda tangan ${k.n}`;
      }
      const signed = s.signers.filter((k) => k.signed).length;
      combine.toggleAttribute("disabled", !(r >= 2 && r < 4 && signed > 0));
      finalize.toggleAttribute("disabled", !(s.stage === "digabung" && !!s.combined?.valid && (s.combined?.sigs ?? 0) >= s.m));
      build.toggleAttribute("disabled", r < 1);
      const canReview = !!s.gate?.allowed && s.stage === "final";
      review.toggleAttribute("disabled", !canReview);
      fill(reviewNote, s.stage === "tersiar" ? "Sudah tersiar ke node regtest lokal." : s.mode === "sim" ? "Mode simulasi tidak menyiarkan apa pun. Siaran hanya ke node regtest lokal (pilih mode di Materi)." : canReview ? "Tombol ini hanya membuka layar konfirmasi Studio: centang “Saya mengerti ini jaringan uji”, ketik kata konfirmasi, lalu Siarkan." : s.stage === "final" ? `Siaran terkunci: ${s.gate?.reasons[0] ?? ""}` : "Siaran tersedia setelah transaksi final, hanya ke node regtest lokal.");
    }
    fill(status, note ?? statusText(s, lay));
    status.classList.toggle("bad", !!s?.error || s?.combined?.valid === false);
    renderData(s, lay);
    fill(fallback, fallbackSvg(s, lay));
  }

  function statusText(s: StudioPublic | null, lay: DocLayout): string {
    if (!s) return "Studio PSBT (Materi bagian 1) belum membuat kunci. Mulai dengan “Buat 3 kunci uji”.";
    if (s.error) return `Ditolak: ${s.error}`;
    const signed = s.signers.filter((k) => k.signed).length;
    if (s.stage === "kunci") return `Tiga kunci uji siap (${s.m}-dari-3). Creator menyusun PSBT dulu.`;
    if (s.stage === "tersusun") return signed === 0 ? "Dokumen induk siap di Creator. Tiap penanda tangan menerima SALINAN sendiri; kunci privat tidak pernah berpindah." : `${signed} salinan sudah dicap. ${signed >= s.m ? "Cukup untuk ambang: kirim ke Combiner." : `Butuh ${s.m - signed} lagi.`}`;
    if (s.stage === "digabung") {
      const g = lay.docs.find((d) => d.id === "gabungan");
      const filled = g ? g.stamps.filter((x) => x.state !== "kosong").length : 0;
      return s.combined?.valid === false ? "Dokumen gabungan memuat tanda tangan yang tidak valid: Finalizer akan menolak." : filled >= s.m ? `Dokumen gabungan memuat ${filled} cap. Finalizer menyegel ${s.m} cap pertama (urutan skrip).` : `Baru ${filled} dari ${s.m} cap: Finalizer akan menolak. Tambah salinan bertanda tangan lalu gabungkan lagi.`;
    }
    if (s.stage === "final") return `Transaksi final: ${s.final!.vsize} vB, txid ${short(s.final!.txid)}. ${s.mode === "sim" ? "Koin tiruan, tidak disiarkan." : "Belum disiarkan."}`;
    return `Tersiar ke node regtest lokal: txid ${short(s.published ?? "")}.`;
  }

  function renderData(s: StudioPublic | null, lay: DocLayout) {
    if (!s) { fill(data, h("p", { class: "note" }, "Studio PSBT (Materi bagian 1) belum membuat kunci uji. Data muncul di sini setelah itu.")); return; }
    const r = RANK[s.stage];
    const docRow = (id: string, label: string) => {
      const d = lay.docs.find((x) => x.id === id);
      if (!d) return null;
      const caps = d.stamps.map((x) => (x.n === null ? "□" : `${x.state === "bad" ? "✘" : x.state === "cadangan" ? "◌" : "●"}${x.n}`)).join(" ") || "tanpa cap";
      return h("tr", { class: d.dim ? "" : "on" }, h("td", {}, label), h("td", {}, stationName(d.station)), h("td", { class: "mono" }, caps));
    };
    fill(data,
      h("h2", { class: "lr-sub" }, `Dokumen PSBT · ${s.m}-dari-3 P2WSH`),
      h("table", { class: "lr-table grid", id: "m3x-docs" },
        h("thead", {}, h("tr", {}, ...["Dokumen", "Di mana", "Cap"].map((x) => h("th", { scope: "col" }, x)))),
        h("tbody", {}, ...[docRow("induk", "Induk (tanpa tanda tangan)"), ...[1, 2, 3].map((n) => docRow(`salinan-${n}`, `Salinan ${n}`)), docRow("gabungan", "Gabungan"), docRow("final", "Transaksi final")].filter(Boolean) as HTMLElement[])),
      lay.docs.length === 0 ? h("p", { class: "note" }, "Belum ada dokumen: susun PSBT dulu.") : null,
      h("p", { class: "note" }, "● = tanda tangan sebagian valid, ◌ = cadangan (tidak dipakai Finalizer), □ = slot kosong, ✘ = tidak valid. Cap diurutkan menurut urutan kunci di skrip (BIP67), bukan urutan penanda tangan."),
      h("h2", { class: "lr-sub" }, "Penanda tangan"),
      h("table", { class: "lr-table grid" },
        h("thead", {}, h("tr", {}, ...["Penanda tangan", "Glif", "Urutan skrip", "Status"].map((x) => h("th", { scope: "col" }, x)))),
        h("tbody", {}, ...s.signers.map((k) => h("tr", { class: k.signed ? "on" : "" },
          h("td", {}, String(k.n)), h("td", {}, glyphSvg(k.glyph, 28, `Glif kunci publik penanda tangan ${k.n}`)), h("td", { class: "mono" }, String(k.scriptIndex + 1)),
          h("td", { id: `m3x-st-${k.n}` }, k.used ? "dipakai di witness" : k.inCombined ? "di dokumen gabungan" : k.signed ? "salinan bertanda tangan" : "belum"))))),
      h("p", { class: "note" }, "Glif = SHA-256 kunci PUBLIK. Yang berpindah hanya dokumen PSBT; kunci privat tetap di memori tab dan tidak pernah masuk ke dokumen, visual, maupun URL."),
      h("h2", { class: "lr-sub" }, "Peran PSBT (BIP174)"),
      h("ol", { class: "lr-roles", id: "m3x-roles" }, ...ROLES.map((x) => {
        const done = x.role.startsWith("3") ? s.signers.some((k) => k.signed) : r >= RANK[x.at];
        return h("li", { class: done ? "done" : "" }, h("b", {}, x.role), `: ${x.text} ${done ? "✓" : ""}`);
      })),
      s.summary ? h("table", { class: "kv", id: "m3x-summary" }, h("tbody", {},
        h("tr", {}, h("th", { scope: "row" }, "Tujuan"), h("td", {}, h("code", { class: "hex" }, s.summary.dest))),
        h("tr", {}, h("th", { scope: "row" }, "Jumlah"), h("td", { class: "mono" }, `${fmt(s.summary.amount)} sat`)),
        h("tr", {}, h("th", { scope: "row" }, "Fee"), h("td", { class: "mono" }, `${fmt(s.summary.fee)} sat`)),
        h("tr", {}, h("th", { scope: "row" }, "Kembalian (ke multisig)"), h("td", { class: "mono" }, `${fmt(s.summary.change)} sat`)))) : null,
      s.final ? h("table", { class: "kv", id: "m3x-final" }, h("tbody", {},
        h("tr", {}, h("th", { scope: "row" }, "txid"), h("td", {}, h("code", { class: "hex" }, s.final.txid))),
        h("tr", {}, h("th", { scope: "row" }, "Ukuran"), h("td", { class: "mono" }, `${s.final.vsize} vB · ${s.final.weight} WU (perkiraan sebelum tanda tangan ≤ ${s.summary?.vsizeEst ?? "?"} vB)`)))) : null,
      s.final && s.gate && !s.gate.allowed ? h("div", { id: "m3x-gate" }, h("h2", { class: "lr-sub" }, "Mengapa siaran terkunci"), h("ul", { class: "note" }, ...s.gate.reasons.map((x) => h("li", {}, x)))) : null,
      h("p", { class: "note" }, s.mode === "sim" ? "Mode simulasi: UTXO TIRUAN, transaksi tersusun dan ditandatangani sungguhan tetapi tidak ada di jaringan mana pun." : "Mode node regtest: koin regtest tidak bernilai, dan siaran hanya ke node lokal Anda lewat layar konfirmasi."));
  }

  function stationName(id: string): string {
    return id === "creator" ? "Creator + Updater" : id === "combiner" ? "Combiner" : id === "final" ? "Finalizer + Extractor" : id === "node" ? "Node regtest lokal" : `Penanda tangan ${id.slice(1)}`;
  }

  function fallbackSvg(s: StudioPublic | null, lay: DocLayout): SVGSVGElement {
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 480 220");
    svg.setAttribute("class", "fallback-svg");
    svg.setAttribute("role", "img");
    const add = (tag: string, attrs: Record<string, string | number>, text?: string) => {
      const el = document.createElementNS(NS, tag);
      for (const [k, val] of Object.entries(attrs)) el.setAttribute(k, String(val));
      if (text) el.textContent = text;
      svg.append(el);
    };
    const g = lay.docs.find((d) => d.id === "gabungan");
    svg.setAttribute("aria-label", s ? `Ilustrasi alur PSBT ${s.m}-dari-3: ${lay.docs.length} dokumen; ${s.signers.filter((k) => k.signed).length} salinan bertanda tangan; ${g ? `dokumen gabungan dengan ${g.stamps.filter((x) => x.state !== "kosong").length} cap` : "belum digabung"}; ${s.stage === "final" ? "transaksi final" : s.stage === "tersiar" ? "tersiar ke node lokal" : "belum final"}.` : "Ilustrasi alur PSBT: belum ada kunci uji.");
    const P: Record<string, [number, number]> = { creator: [50, 110], s1: [170, 40], s2: [170, 110], s3: [170, 180], combiner: [290, 110], final: [400, 70], node: [400, 170] };
    for (const k of lay.links) add("line", { x1: P[k.a][0], y1: P[k.a][1], x2: P[k.b][0], y2: P[k.b][1], class: `fb-seg ${k.on ? "fb-selesai" : "fb-terbuka"}` });
    for (const [id, [x, y]] of Object.entries(P)) {
      add("circle", { cx: x, cy: y, r: 24, class: `fb-seg ${lay.active.includes(id as never) ? "fb-selesai" : "fb-terkunci"}` });
      add("text", { x, y: y + 38, "text-anchor": "middle", class: "fb-text" }, id === "creator" ? "Creator" : id === "combiner" ? "Combiner" : id === "final" ? "Final" : id === "node" ? "Node" : `TT ${id.slice(1)}`);
    }
    for (const d of lay.docs) {
      const [x, y] = P[d.station];
      add("rect", { x: x - 10, y: y - 14, width: 20, height: 26, class: `fb-block${d.kind === "final" ? " fb-path" : ""}`, opacity: d.dim ? 0.4 : 1 });
      if (d.stamps.length) add("text", { x, y: y + 4, "text-anchor": "middle", class: "fb-text" }, String(d.stamps.filter((x2) => x2.n !== null).length));
    }
    return svg;
  }

  function glyphSvg(hash: string, size: number, label: string): SVGSVGElement {
    const svg = document.createElementNS(NS, "svg");
    for (const [k, v] of [["viewBox", "0 0 100 100"], ["width", String(size)], ["height", String(size)], ["class", "glyph"], ["role", "img"], ["aria-label", label]]) svg.setAttribute(k, v);
    const ring = document.createElementNS(NS, "circle");
    for (const [k, v] of [["cx", "50"], ["cy", "50"], ["r", "48"], ["class", "glyph-ring"]]) ring.setAttribute(k, v);
    const p = document.createElementNS(NS, "path");
    p.setAttribute("d", glyphFromHash(hash).path);
    p.setAttribute("class", "glyph-shape");
    svg.append(ring, p);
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
    const s = studioSnapshot();
    const v = studioView(s);
    const lay = docLayout(v);
    const items: { el: HTMLElement; x: number; y: number; visible: boolean }[] = [];
    const used = new Set<string>();
    for (const [k, p] of a) {
      let text = "", bad = false, on = false, warn = false;
      if (k.startsWith("st:")) {
        const id = k.slice(3);
        on = lay.active.includes(id as never);
        if (id === "creator") text = "Creator + Updater";
        else if (id === "combiner") {
          const g = lay.docs.find((d) => d.id === "gabungan");
          const filled = g ? g.stamps.filter((x) => x.state !== "kosong").length : 0;
          text = !g ? "Combiner" : v.combinedValid === false ? "Combiner · cap tidak valid" : `Combiner · ${Math.min(filled, v.m)}/${v.m} cap`;
          bad = !!g && (v.combinedValid === false || filled < v.m);
          on = on && !bad;
        }
        else if (id === "final") text = "Finalizer + Extractor";
        else if (id === "node") { text = v.stage === "tersiar" ? "Node regtest · tersiar" : v.mode === "sim" ? "Node · tidak dipakai (SIMULASI)" : v.canReview ? "Node regtest · tinjau dulu" : "Node regtest · terkunci"; warn = v.mode === "node" && v.stage !== "tersiar"; }
        else {
          const kk = v.signers.find((x) => x.n === Number(id.slice(1)));
          text = `Signer ${id.slice(1)}${kk?.signed ? " ✍" : ""}`; // nama peran BIP174, pendek agar tidak bertabrakan
        }
      } else continue;
      const el = tag(k);
      used.add(k);
      if (el.textContent !== text) el.textContent = text;
      el.classList.toggle("on", on);
      el.classList.toggle("bad", bad);
      el.classList.toggle("secret", warn);
      el.hidden = false;
      items.push({ el, x: p.x, y: p.y, visible: p.visible });
    }
    for (const [k, el] of tags) if (!used.has(k)) el.hidden = true;
    placeLabels(items);
  });
  stage.onPick((key) => {
    const s = studioSnapshot();
    if (!s || !key.startsWith("st:")) return;
    const id = key.slice(3);
    if (id === "creator") cmd({ kind: "build" });
    else if (id === "combiner") cmd({ kind: "combine" });
    else if (id === "final") cmd({ kind: "finalize" });
    else if (id === "node") { if (s.gate?.allowed && s.stage === "final") cmd({ kind: "review" }); }
    else if (/^s[1-3]$/.test(id)) cmd({ kind: "sign", n: Number(id.slice(1)) });
  });

  let queued = false;
  const unsub = subscribeStudio(() => {
    note = null;
    if (queued) return;
    queued = true;
    queueMicrotask(() => { queued = false; render(); });
  });
  render();
  return {
    controls, fallback, data, labels,
    description: "Visual 3D: PSBT sebagai dokumen. Di kiri, stasiun Creator + Updater menyusun dokumen induk tanpa tanda tangan. Di tengah, tiga stasiun penanda tangan, masing-masing bertanda glif dari kunci publiknya. Saat penanda tangan dipilih, salinan dokumen terbang dari induk ke stasiunnya dan mendapat satu cap oranye bertanda glif kunci publiknya; kunci privat tidak pernah berpindah. Combiner mengumpulkan cap dari semua salinan ke satu dokumen gabungan dengan slot sebanyak ambang m. Finalizer + Extractor menyegel m cap menjadi transaksi bertepi oranye. Heksagon di kanan bawah adalah node regtest lokal: siaran hanya lewat layar konfirmasi dua langkah, dan di mode simulasi tidak pernah terjadi.",
    dispose: () => { unsub(); resetStudio(); },
  };
}
