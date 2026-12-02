// Visual Modul 2 Expert: "brankas". Multisig m-dari-3 sebagai tiga kunci yang mengunci satu brankas, dan Schnorr/Taproot
// sebagai penggabungan kunci (P + t·G = Q). Sumber data: jembatan publik vaultSession (widget multisig + PSBT dan
// widget Taproot di Materi). Berkas ini tidak pernah melihat kunci privat: hanya kunci publik, hash glif, alamat, dan
// hasil verifikasi. Tidak ada jaringan dan tidak ada siaran.
import { statusBadge } from "../../components/ui";
import { glyphFromHash } from "../../design/glyph";
import type { VaultView } from "../../three/data/levelViews";
import { type VaultLayout, vaultLayout } from "../../three/data/vault";
import type { Stage } from "../../three/stage";
import { fill, h } from "../../ui/dom";
import { type MsCommand, type MsPublic, type TapPublic, type VaultPublic, type Who, resetVault, sendMsCommand, sendTapCommand, subscribeVault, vaultSnapshot } from "../../ui/vaultSession";
import { type LevelVisual, placeLabels } from "./levelRoom";

const NS = "http://www.w3.org/2000/svg";
const ROOM = "lv-m2-expert";
const WHO: Who[] = ["Alice", "Bob", "Carol"];
const short = (s: string, n = 8) => (s.length > n * 2 + 1 ? `${s.slice(0, n)}…${s.slice(-6)}` : s);

const ROLES: { stage: MsPublic["stage"]; role: string; text: string }[] = [
  { stage: "dibuat", role: "1. Creator", text: "membuat PSBT dari transaksi tak bertanda tangan" },
  { stage: "diperbarui", role: "2. Updater", text: "menambahkan UTXO dan witnessScript" },
  { stage: "diperbarui", role: "3. Signer", text: "tiap penanda tangan menandatangani salinannya sendiri" },
  { stage: "digabung", role: "4. Combiner", text: "menggabungkan tanda tangan sebagian" },
  { stage: "final", role: "5–6. Finalizer + Extractor", text: "menyusun witness akhir lalu mengekstrak transaksi" },
];
const STAGE_RANK: Record<MsPublic["stage"], number> = { kosong: 0, dibuat: 1, diperbarui: 2, digabung: 3, final: 4 };

/** Tampilan publik untuk ruang 3D, dari snapshot jembatan. */
export function vaultView(s: VaultPublic, mode: VaultView["mode"], path: VaultView["path"]): VaultView {
  const ms = s.ms;
  return {
    kind: "vault",
    mode,
    m: ms?.m ?? 2,
    stage: ms?.stage ?? "kosong",
    tampered: ms?.tampered ?? false,
    keys: (ms?.signers ?? []).map((k) => ({ who: k.who, glyph: k.glyph, scriptIndex: k.scriptIndex, signed: k.signed, valid: k.sigValid, inCombined: k.inCombined, used: !!ms?.final?.sigsUsed.includes(k.who) })),
    tap: s.tap ? { withTree: s.tap.withTree, glyphP: s.tap.glyphP, glyphQ: s.tap.glyphQ, ok: path === "skrip" && s.tap.withTree ? !!s.tap.scriptPathOk : s.tap.keyPathOk } : null,
    path: s.tap?.withTree ? path : "kunci",
  };
}

/** Langkah PSBT berikutnya yang masuk akal untuk tombol "Langkah berikut". */
export function nextRole(ms: MsPublic): { label: string; cmd: MsCommand } | null {
  const signed = ms.signers.filter((k) => k.signed).length;
  if (ms.stage === "kosong") return { label: "1. Creator", cmd: { kind: "creator" } };
  if (ms.stage === "dibuat") return { label: "2. Updater", cmd: { kind: "updater" } };
  if (ms.stage === "diperbarui") return signed ? { label: `4. Combiner (${signed} tanda tangan)`, cmd: { kind: "combine" } } : null;
  if (ms.stage === "digabung") return { label: "5. Finalizer", cmd: { kind: "finalize" } };
  return null;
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

export function m2xVisual(stage: Stage): LevelVisual {
  let mode: VaultView["mode"] = "multisig";
  let path: VaultView["path"] = "kunci";
  let note: string | null = null;

  const ms = (c: MsCommand) => { note = sendMsCommand(c) ? null : "Widget multisig belum termuat. Buka Materi bagian 1."; if (note) render(); };

  // ---------- Kendali ----------
  const tog = (label: string, id: string, on: () => void) => { const b = h("button", { type: "button", class: "ghost hud-btn", id, "aria-pressed": "false" }, label); b.addEventListener("click", () => { on(); render(); }); return b; };
  const modeMs = tog("Multisig m-dari-3", "m2x-mode-ms", () => { mode = "multisig"; });
  const modeTap = tog("Schnorr & Taproot", "m2x-mode-tap", () => { mode = "taproot"; });
  const badges = h("div", { class: "row" });

  const mSel = h("select", { id: "m2x-m" }, ...[1, 2, 3].map((v) => h("option", { value: String(v) }, `${v}-dari-3`))) as HTMLSelectElement;
  mSel.addEventListener("change", () => ms({ kind: "m", m: Number(mSel.value) }));
  const quick = h("button", { type: "button", class: "btn ghost", id: "m2x-quick" }, "Coba cepat");
  quick.addEventListener("click", () => ms({ kind: "quick" }));
  const reset = h("button", { type: "button", class: "btn ghost", id: "m2x-reset" }, "Reset");
  reset.addEventListener("click", () => ms({ kind: "reset" }));
  const next = h("button", { type: "button", class: "btn", id: "m2x-next" }, "Langkah berikut");
  next.addEventListener("click", () => { const s = vaultSnapshot().ms; const r = s && nextRole(s); if (r) ms(r.cmd); });
  const signBtns = WHO.map((w) => {
    const b = h("button", { type: "button", class: "ghost hud-btn", id: `m2x-sign-${w}` }, `${w} menandatangani`);
    b.addEventListener("click", () => ms({ kind: "sign", who: w }));
    return b;
  });
  const tamperIn = h("input", { type: "checkbox", id: "m2x-tamper" }) as HTMLInputElement;
  tamperIn.addEventListener("change", () => ms({ kind: "tamper", on: tamperIn.checked }));
  const msCtl = h("div", {},
    h("div", { class: "row" }, h("label", { for: "m2x-m", class: "lr-label" }, "Skema", mSel), quick, reset),
    h("div", { class: "row", role: "group", "aria-label": "Penanda tangan" }, ...signBtns),
    h("div", { class: "row" }, next),
    h("label", { class: "check" }, tamperIn, h("span", {}, "Ubah jumlah output setelah ditandatangani")));

  const treeIn = h("input", { type: "checkbox", id: "m2x-tree", checked: true }) as HTMLInputElement;
  treeIn.addEventListener("change", () => { if (!sendTapCommand({ kind: "tree", on: treeIn.checked })) { note = "Widget Taproot belum termuat. Buka Materi bagian 4."; render(); } });
  const pathKey = tog("Jalur kunci", "m2x-path-kunci", () => { path = "kunci"; });
  const pathScript = tog("Jalur skrip (daun A)", "m2x-path-skrip", () => { path = "skrip"; });
  const tapCtl = h("div", {},
    h("label", { class: "check" }, treeIn, h("span", {}, "Pohon skrip (dua daun)")),
    h("div", { class: "row", role: "group", "aria-label": "Cara membelanjakan" }, pathKey, pathScript));

  const status = h("p", { class: "note lr-status", "aria-live": "polite", id: "m2x-status" });
  const controls = h("div", { class: "lr-controls panel" }, badges, h("div", { class: "row", role: "group", "aria-label": "Mode" }, modeMs, modeTap), msCtl, tapCtl, status);
  const data = h("div");
  const fallback = h("div", { class: "lr-fallback" });
  const labels = h("div", { class: "lr-labels", "aria-hidden": "true" });

  // ---------- Gambar ----------
  let ver = 0;
  function render() {
    ver++;
    const s = vaultSnapshot();
    const v = vaultView(s, mode, path);
    stage.levelView(ROOM, v);
    const lay = vaultLayout(v);
    for (const [b, on] of [[modeMs, mode === "multisig"], [modeTap, mode === "taproot"], [pathKey, v.path === "kunci"], [pathScript, v.path === "skrip"]] as const) { b.setAttribute("aria-pressed", String(on)); b.classList.toggle("on", on); }
    msCtl.style.display = mode === "multisig" ? "" : "none";
    tapCtl.style.display = mode === "taproot" ? "" : "none";
    fill(badges,
      statusBadge("simulasi", "Kunci acak di memori tab · UTXO TIRUAN · tanpa siaran"),
      mode === "taproot" ? statusBadge("ilustrasi", "ILUSTRASI: garis kunci → P (MuSig2)") : null);

    const m = s.ms;
    if (m) {
      mSel.value = String(m.m);
      const nr = nextRole(m);
      next.textContent = nr ? `Langkah berikut: ${nr.label}` : m.stage === "final" ? "Selesai: transaksi siap (tidak disiarkan)" : "Pilih penanda tangan dulu";
      next.toggleAttribute("disabled", !nr);
      for (const [i, b] of signBtns.entries()) {
        const k = m.signers[i];
        const can = m.stage === "diperbarui" && !k.signed;
        b.toggleAttribute("disabled", !can);
        b.setAttribute("aria-pressed", String(k.signed));
        b.classList.toggle("on", k.signed);
      }
      tamperIn.checked = m.tampered;
      tamperIn.disabled = m.stage === "kosong";
    }
    for (const el of [mSel, quick, reset]) el.toggleAttribute("disabled", !m);
    if (!m) for (const el of [next, ...signBtns]) el.setAttribute("disabled", "");
    pathScript.toggleAttribute("disabled", !s.tap?.withTree);
    treeIn.checked = s.tap?.withTree ?? true;
    fill(status, note ?? (mode === "multisig" ? msStatus(m, lay) : tapStatus(s.tap, v.path)));
    status.classList.toggle("bad", mode === "multisig" ? lay.lock === "rusak" || m?.message?.ok === false : !!s.tap && !v.tap!.ok);
    renderData(s, v, lay);
    fill(fallback, fallbackSvg(s, v, lay));
  }

  function msStatus(m: MsPublic | null, lay: VaultLayout): string {
    if (!m) return "Widget multisig belum termuat.";
    if (m.message && !m.message.ok) return `Ditolak: ${m.message.text}`;
    if (lay.lock === "rusak") return "Jumlah output diubah setelah ditandatangani: tanda tangan tidak cocok lagi, lubang kunci merah, brankas tetap terkunci.";
    if (lay.open) return `Brankas terbuka: ${m.final!.sigsUsed.join(" + ")} cukup untuk ${m.m}-dari-3. Transaksi lengkap, belum disiarkan.`;
    if (m.stage === "kosong") return `Brankas ${m.m}-dari-3 terkunci. Mulai dengan Creator, atau “Coba cepat”.`;
    if (m.stage === "dibuat") return "PSBT dibuat. Updater menambahkan UTXO tiruan dan witnessScript.";
    if (m.stage === "diperbarui") return `Siapa pun ${m.m} dari 3 boleh menandatangani; masing-masing di salinannya sendiri (kunci privat tidak berpindah).`;
    if (m.stage === "digabung") return lay.lock === "siap" ? "Tanda tangan sudah di lubang kunci. Finalizer menyusun witness." : `Baru ${lay.slots.filter((x) => x.filled).length} dari ${m.m} lubang terisi: Finalizer akan menolak.`;
    return m.message?.text ?? "";
  }
  function tapStatus(t: TapPublic | null, p: VaultView["path"]): string {
    if (!t) return "Widget Taproot belum termuat.";
    if (!t.withTree) return "Tanpa pohon skrip: t = H(P), Q = P + t·G. Hanya jalur kunci yang ada.";
    return p === "skrip"
      ? `Jalur skrip: ungkap daun A + control block (${t.controlBlockBytes} byte). Daun B tetap rahasia. ${t.scriptPathOk ? "Valid ✔" : "TIDAK valid ✘"}`
      : `Jalur kunci: satu tanda tangan Schnorr 64 byte untuk Q. Pohon skrip tidak terungkap. ${t.keyPathOk ? "Valid ✔" : "TIDAK valid ✘"}`;
  }

  function renderData(s: VaultPublic, v: VaultView, lay: VaultLayout) {
    if (mode === "multisig") {
      const m = s.ms;
      if (!m) { fill(data, h("p", { class: "note" }, "Widget multisig (Materi bagian 1) belum termuat.")); return; }
      const keyState = (w: Who) => {
        const k = m.signers.find((x) => x.who === w)!;
        const p = lay.keys.find((x) => x.who === w)!;
        if (!k.signed) return "belum";
        const ok = k.sigValid === false ? " ✘ tidak cocok" : " ✔";
        return p.state === "slot" ? `di lubang ${p.slot! + 1}${ok}` : p.state === "cadangan" ? `cadangan (tidak dipakai)${ok}` : `tanda tangan sebagian${ok}`;
      };
      fill(data,
        h("h2", { class: "lr-sub" }, `Brankas ${m.m}-dari-3 (P2WSH)`),
        h("table", { class: "lr-table grid" },
          h("thead", {}, h("tr", {}, ...["Kunci", "Glif", "Kunci publik", "Urutan skrip", "Status"].map((x) => h("th", { scope: "col" }, x)))),
          h("tbody", {}, ...m.signers.map((k) => h("tr", { class: k.signed ? "on" : "" },
            h("td", {}, k.who), h("td", {}, glyphSvg(k.glyph, 28, `Glif kunci publik ${k.who}`)), h("td", {}, h("code", {}, short(k.pubkey))), h("td", { class: "mono" }, String(k.scriptIndex + 1)), h("td", { id: `m2x-st-${k.who}` }, keyState(k.who)))))),
        h("p", { class: "note" }, "Glif = SHA-256 kunci PUBLIK. Urutan kunci di skrip mengikuti BIP67 (diurutkan), bukan urutan nama; Finalizer menaruh tanda tangan menurut urutan ini."),
        h("table", { class: "kv" }, h("tbody", {},
          h("tr", {}, h("th", { scope: "row" }, "Alamat P2WSH"), h("td", {}, h("code", { class: "hex" }, m.address))),
          h("tr", {}, h("th", { scope: "row" }, "witnessScript"), h("td", {}, h("code", { class: "hex", id: "m2x-asm" }, m.scriptAsm), h("br", {}), h("small", {}, `${m.scriptBytes} byte`))))),
        h("h2", { class: "lr-sub" }, "Peran PSBT (BIP174)"),
        h("ol", { class: "lr-roles", id: "m2x-roles" }, ...ROLES.map((r) => {
          const done = STAGE_RANK[m.stage] >= STAGE_RANK[r.stage] && !(r.role.startsWith("3") && !m.signers.some((k) => k.signed));
          return h("li", { class: done ? "done" : "" }, h("b", {}, r.role), `: ${r.text} ${done ? "✓" : ""}`);
        })),
        m.message ? h("p", { class: m.message.ok ? "note" : "result bad" }, m.message.text) : null,
        m.final ? h("div", { id: "m2x-final" },
          h("h2", { class: "lr-sub" }, "Witness akhir"),
          h("p", { class: "note mono" }, ["‹kosong›", ...m.final.sigsUsed.map((w) => `sig ${w}`), `witnessScript (${m.scriptBytes} B)`].join(" · ")),
          h("p", { class: "note" }, "Item kosong pertama wajib karena bug off-by-one OP_CHECKMULTISIG. Saat dibelanjakan, skrip dan SEMUA kunci publik terungkap di rantai."),
          h("table", { class: "kv" }, h("tbody", {},
            h("tr", {}, h("th", { scope: "row" }, "txid"), h("td", {}, h("code", { class: "hex" }, m.final.txid))),
            h("tr", {}, h("th", { scope: "row" }, "Ukuran"), h("td", { class: "mono" }, `${m.final.vsize} vB · ${m.final.weight} WU`)),
            h("tr", {}, h("th", { scope: "row" }, "Bandingkan"), h("td", { class: "mono", id: "m2x-compare" }, `Jalur kunci Taproot (1 tanda tangan 64 B): ${m.p2trKeyPathVsize} vB`)))),
          h("p", { class: "note" }, "Perbandingan dihitung dari transaksi yang sama dengan witness satu tanda tangan Schnorr. Jalur kunci butuh satu kunci gabungan dari penanda tangan yang sepakat (mis. MuSig2), lihat mode Schnorr & Taproot."))
          : null,
        h("p", { class: "note" }, "Transaksi ini memakai UTXO TIRUAN dan tidak pernah disiarkan."));
      return;
    }
    const t = s.tap;
    if (!t) { fill(data, h("p", { class: "note" }, "Widget Taproot (Materi bagian 4) belum termuat.")); return; }
    fill(data,
      h("h2", { class: "lr-sub" }, "Penggabungan kunci Taproot (BIP341)"),
      h("table", { class: "kv" }, h("tbody", {},
        h("tr", {}, h("th", { scope: "row" }, "P (kunci internal)"), h("td", {}, h("code", { class: "hex" }, t.internal))),
        t.root ? h("tr", {}, h("th", { scope: "row" }, "Akar Merkle"), h("td", {}, h("code", { class: "hex" }, t.root))) : null,
        h("tr", {}, h("th", { scope: "row" }, "t (tweak)"), h("td", {}, h("code", { class: "hex" }, t.tweak), h("br", {}), h("small", {}, t.root ? "TaggedHash(“TapTweak”, P ‖ akar)" : "TaggedHash(“TapTweak”, P)"))),
        h("tr", {}, h("th", { scope: "row" }, "Q = P + t·G"), h("td", {}, h("code", { class: "hex", id: "m2x-q" }, t.outputKey), h("br", {}), h("small", {}, `paritas ${t.parity}`))),
        h("tr", {}, h("th", { scope: "row" }, "Alamat"), h("td", {}, h("code", { class: "hex" }, t.address))))),
      h("p", { class: "note" }, "Di rantai hanya Q (di dalam alamat tb1p…) yang tampak. P, akar Merkle, dan daun-daun tetap tersembunyi sampai dibelanjakan."),
      h("h2", { class: "lr-sub" }, "Dua cara membelanjakan"),
      h("table", { class: "lr-table grid" },
        h("thead", {}, h("tr", {}, ...["Jalur", "Witness", "Terungkap", "Valid"].map((x) => h("th", { scope: "col" }, x)))),
        h("tbody", {},
          h("tr", { class: v.path === "kunci" ? "on" : "" }, h("td", {}, "Kunci"), h("td", {}, "1 item: tanda tangan 64 B"), h("td", {}, "tidak ada skrip"), h("td", {}, t.keyPathOk ? "✔" : "✘")),
          t.withTree ? h("tr", { class: v.path === "skrip" ? "on" : "" }, h("td", {}, "Skrip (daun A)"), h("td", {}, `3 item: tanda tangan 64 B + skrip ${t.leafScriptBytes} B + control block ${t.controlBlockBytes} B`), h("td", {}, "daun A saja; daun B rahasia"), h("td", {}, t.scriptPathOk ? "✔" : "✘")) : null)),
      h("h2", { class: "lr-sub" }, "Schnorr: mengapa kunci bisa digabung"),
      h("p", { class: "note" }, "Tanda tangan Schnorr s = k + e·d bersifat linear. Karena itu kunci beberapa orang bisa digabung menjadi satu kunci, dan tanda tangan parsial mereka dijumlahkan menjadi satu tanda tangan 64 byte (MuSig2, BIP327)."),
      h("p", { class: "note", id: "m2x-musig" }, statusBadge("ilustrasi", "ILUSTRASI"), " Garis putus-putus dari tiga kunci ke P hanya ilustrasi. Di MuSig2 kunci gabungan = a₁·P₁ + a₂·P₂ + a₃·P₃ dengan koefisien a dari hash daftar kunci (bukan penjumlahan biasa, untuk mencegah serangan rogue-key). Widget Taproot di Materi memakai satu kunci acak sebagai P; nilainya tidak dihitung dari kunci Alice, Bob, dan Carol."));
  }

  function fallbackSvg(s: VaultPublic, v: VaultView, lay: VaultLayout): SVGSVGElement {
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
    if (v.mode === "multisig") {
      svg.setAttribute("aria-label", `Ilustrasi brankas ${v.m}-dari-3: ${lay.slots.filter((x) => x.filled).length} dari ${v.m} lubang kunci terisi; ${lay.open ? "pintu terbuka" : lay.lock === "rusak" ? "tanda tangan tidak cocok, pintu terkunci" : "pintu terkunci"}.`);
      add("circle", { cx: 330, cy: 110, r: 80, class: `fb-block${lay.lock === "rusak" ? " fb-bad" : lay.open ? " fb-path" : ""}` });
      add("text", { x: 330, y: 30 - 6 + 2, "text-anchor": "middle", class: "fb-text" }, `${v.m}-dari-3`);
      lay.slots.forEach((sl, i) => {
        const x = 330 + (i - (v.m - 1) / 2) * 46;
        add("circle", { cx: x, cy: 112, r: 14, class: `fb-seg ${sl.bad ? "fb-bad" : sl.filled ? "fb-selesai" : "fb-terkunci"}` });
      });
      lay.keys.forEach((k, i) => {
        const y = 45 + i * 65;
        const cls = k.bad ? "fb-bad" : k.state === "diam" ? "fb-terkunci" : k.state === "cadangan" ? "fb-terbuka" : "fb-selesai";
        add("circle", { cx: 50, cy: y, r: 18, class: `fb-seg ${cls}` });
        add("text", { x: 50, y: y + 34, "text-anchor": "middle", class: "fb-text" }, `${k.who}${k.state === "diam" ? "" : " ✍"}`);
        if (k.state === "slot") add("line", { x1: 70, y1: y, x2: 330 + (k.slot! - (v.m - 1) / 2) * 46 - 16, y2: 112, class: `fb-seg ${cls}` });
      });
      if (lay.open) add("text", { x: 330, y: 160, "text-anchor": "middle", class: "fb-text" }, "terbuka");
      return svg;
    }
    const t = s.tap;
    svg.setAttribute("aria-label", `Ilustrasi Taproot: kunci internal P dan ${t?.withTree ? "akar Merkle dari dua daun" : "tanpa pohon skrip"} di-hash menjadi tweak t; Q = P + t·G. Jalur ${v.path}.`);
    const node = (x: number, y: number, r: number, cls: string, label: string) => { add("circle", { cx: x, cy: y, r, class: `fb-seg ${cls}` }); add("text", { x, y: y + 4, "text-anchor": "middle", class: "fb-text" }, label); };
    add("line", { x1: 100, y1: 60, x2: 380, y2: 60, class: `fb-seg ${v.path === "kunci" ? "fb-secret" : "fb-terbuka"}` });
    add("line", { x1: 100, y1: 60, x2: 240, y2: 120, class: "fb-seg fb-terbuka" });
    add("line", { x1: 240, y1: 120, x2: 380, y2: 60, class: "fb-seg fb-secret" });
    node(100, 60, 22, "fb-selesai", "P");
    node(380, 60, 28, "fb-secret", "Q");
    node(240, 120, 14, "fb-secret", "t");
    if (t?.withTree) {
      add("line", { x1: 240, y1: 160, x2: 240, y2: 134, class: `fb-seg ${v.path === "skrip" ? "fb-selesai" : "fb-terbuka"}` });
      add("line", { x1: 190, y1: 200, x2: 240, y2: 160, class: `fb-seg ${v.path === "skrip" ? "fb-selesai" : "fb-terbuka"}` });
      add("line", { x1: 290, y1: 200, x2: 240, y2: 160, class: "fb-seg fb-terbuka" });
      node(240, 160, 10, "fb-terbuka", "");
      node(190, 200, 14, v.path === "skrip" ? "fb-selesai" : "fb-terbuka", "A");
      node(290, 200, 14, v.path === "skrip" ? "fb-terkunci" : "fb-terbuka", "B");
    }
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
    const s = vaultSnapshot();
    const v = vaultView(s, mode, path);
    const lay = vaultLayout(v);
    const items: { el: HTMLElement; x: number; y: number; visible: boolean }[] = [];
    const used = new Set<string>();
    for (const [k, p] of a) {
      let text = "", bad = false, on = false, warn = false;
      if (k.startsWith("key:")) {
        const who = k.slice(4) as Who;
        const kp = lay.keys.find((x) => x.who === who);
        text = who;
        if (v.mode === "multisig" && kp) { bad = kp.bad; on = kp.state === "slot"; if (kp.state === "tanda-tangan") text = `${who} ✍`; if (kp.state === "cadangan") text = `${who} · cadangan`; }
      } else if (k === "lock") { text = lay.lock === "terbuka" ? `${v.m}-dari-3 · terbuka` : lay.lock === "rusak" ? `${v.m}-dari-3 · tanda tangan tidak cocok` : `${v.m}-dari-3 · terkunci`; bad = lay.lock === "rusak"; on = lay.open; }
      else if (k === "inside") text = "Transaksi final (tidak disiarkan)";
      else if (k === "P") text = "P · kunci internal";
      else if (k === "Q") { text = "Q = P + t·G · di rantai"; on = true; bad = !!v.tap && !v.tap.ok; }
      else if (k === "t") text = v.tap?.withTree ? "t = H(P ‖ akar)" : "t = H(P)";
      else if (k === "root") text = "akar Merkle";
      else if (k === "A") { text = v.path === "skrip" ? "daun A · diungkap" : "daun A"; on = v.path === "skrip"; }
      else if (k === "B") text = v.path === "skrip" ? "daun B · rahasia" : "daun B";
      else if (k === "musig") { text = "ILUSTRASI · MuSig2"; warn = true; }
      else continue;
      const el = tag(k);
      used.add(k);
      if (el.textContent !== text) el.textContent = text;
      el.classList.toggle("on", on);
      el.classList.toggle("bad", bad);
      el.classList.toggle("secret", warn);
      items.push({ el, x: p.x, y: p.y, visible: p.visible });
    }
    for (const [k, el] of tags) if (!used.has(k)) el.hidden = true;
    placeLabels(items);
  });
  stage.onPick((key) => {
    const s = vaultSnapshot();
    if (mode === "multisig") {
      if (key.startsWith("key:")) ms({ kind: "sign", who: key.slice(4) as Who });
      else if (key === "door" && s.ms) { const r = nextRole(s.ms); if (r) ms(r.cmd); }
    } else if (key === "A" && s.tap?.withTree) { path = "skrip"; render(); }
    else if (key === "P" || key === "Q") { path = "kunci"; render(); }
  });

  let queued = false;
  const unsub = subscribeVault(() => {
    note = null;
    if (queued) return;
    queued = true;
    queueMicrotask(() => { queued = false; render(); });
  });
  render();
  return {
    controls, fallback, data, labels,
    description: "Visual 3D: brankas. Mode multisig: tiga kunci (Alice, Bob, Carol) di kiri, masing-masing bertanda glif dari kunci publiknya, dan satu pintu brankas bundar dengan m lubang kunci. Menandatangani memberi kunci token oranye (tanda tangan sebagian); Combiner memasukkan kunci ke lubang menurut urutan skrip; Finalizer dengan tanda tangan valid memutar kunci dan pintu berayun terbuka. Tanda tangan yang tidak cocok membuat lubang merah. Mode Schnorr & Taproot: tiga kunci menunjuk ke kunci internal P (ilustrasi MuSig2); P dan akar Merkle dari daun A dan B di-hash menjadi tweak t, lalu P + t·G = Q, satu-satunya kunci yang tampak di rantai. Jalur skrip menyorot daun A; daun B tetap gelap (rahasia).",
    dispose: () => { unsub(); resetVault(); },
  };
}
