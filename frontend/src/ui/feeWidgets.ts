// Widget Modul 3 Mahir (tanpa kunci): ukuran transaksi, pasar fee, coin selection, dan pelacak status.
// Hanya data publik (jaringan, txid). Modul ini tidak mengimpor kode kunci (dijaga tes).
import { type FeesData, type TxStatus, ApiError, fetchConfig, fetchFees, fetchTxStatus } from "../net/api";
import { type Comparison, type SelectionParams, type Utxo, compareStrategies } from "../core/coinselect";
import { type MempoolBlock, blocksToMinutes, projectedBlock } from "../core/rbfcpfp";
import { type InputType, type OutputType, INPUT_SPECS, OUTPUT_SPECS, estimateSize, feeFor } from "../core/txsize";
import { confirmationLabel, fmtSat, satToBtc } from "../core/utxo";
import { behind, fill, h } from "./dom";
import { onDispose } from "./lifecycle";
import { txSummary } from "./txview";

const hex = (s: string) => h("code", { class: "hex" }, s);
const num = (id: string, v: number, min = 0, step = 1) => h("input", { type: "number", id, value: String(v), min: String(min), step: String(step), inputmode: "decimal" }) as HTMLInputElement;
const labeled = (id: string, text: string, el: HTMLElement) => h("label", { for: id }, text, el);
const f1 = (n: number) => (Math.round(n * 100) / 100).toLocaleString("id-ID");

// ---------- 1. Ukuran transaksi ----------
export function txSizeWidget(): HTMLElement {
  const inTypes = Object.keys(INPUT_SPECS) as InputType[];
  const outTypes = Object.keys(OUTPUT_SPECS) as OutputType[];
  const inEls = Object.fromEntries(inTypes.map((t) => [t, num(`sz-in-${t}`, t === "p2wpkh" ? 1 : 0)])) as Record<InputType, HTMLInputElement>;
  const outEls = Object.fromEntries(outTypes.map((t) => [t, num(`sz-out-${t}`, t === "p2wpkh" ? 2 : 0)])) as Record<OutputType, HTMLInputElement>;
  const rate = num("sz-rate", 5, 0, 0.1);
  const pasteBox = h("textarea", { id: "sz-hex", rows: "2", autocomplete: "off", spellcheck: false, placeholder: "(opsional) tempel hex transaksi nyata untuk membandingkan ukurannya" }) as HTMLTextAreaElement;
  const out = h("div", { "aria-live": "polite" });

  const draw = () => {
    const ins: Partial<Record<InputType, number>> = Object.fromEntries(inTypes.map((t) => [t, Math.max(0, Math.floor(Number(inEls[t].value) || 0))]));
    const outs: Partial<Record<OutputType, number>> = Object.fromEntries(outTypes.map((t) => [t, Math.max(0, Math.floor(Number(outEls[t].value) || 0))]));
    const r = Math.max(0, Number(rate.value) || 0);
    try {
      const e = estimateSize(ins, outs);
      const cmp = inTypes.map((t) => {
        const n = Object.values(ins).reduce((a, b) => a + (b ?? 0), 0) || 1;
        const s = estimateSize({ [t]: n }, outs);
        return { t, vsize: s.vsize, fee: feeFor(s.vsize, r) };
      });
      const legacy = cmp.find((c) => c.t === "p2pkh")!.fee || 1;
      let real: HTMLElement | null = null;
      const raw = pasteBox.value.trim().toLowerCase();
      if (raw) {
        try {
          const s = txSummary(raw);
          real = h("p", { class: Math.abs(s.vsize - e.vsize) <= Math.max(2, e.vsize * 0.03) ? "result ok" : "result" }, `Transaksi tempelan: ${s.size} byte, ${s.weight} WU, ${s.vsize} vbyte (${s.inputs} input, ${s.outputs} output). Perkiraan di atas: ${e.weight} WU, ${e.vsize} vbyte.`);
        } catch (err) { real = h("p", { class: "result bad" }, `Hex tidak bisa diurai: ${(err as Error).message}`); }
      }
      fill(out,
        h("div", { class: "table-scroll" }, h("table", { class: "grid" }, h("thead", {}, h("tr", {}, ...["Bagian", "Jumlah", "Byte non-witness", "Byte witness", "Bobot (WU)"].map((x) => h("th", {}, x)))),
          h("tbody", {}, ...e.rows.map((x) => h("tr", {}, h("td", {}, x.part), h("td", {}, String(x.count)), h("td", {}, String(x.nonWitness)), h("td", {}, String(x.witness)), h("td", {}, String(x.weight)))),
            h("tr", { class: "total" }, h("td", {}, h("b", {}, "Total")), h("td", {}), h("td", {}, h("b", {}, String(e.nonWitnessBytes))), h("td", {}, h("b", {}, String(e.witnessBytes))), h("td", {}, h("b", {}, String(e.weight))))))),
        h("p", { class: "result" }, `Bobot ${e.weight} WU → vsize = ceil(${e.weight} / 4) = ${e.vsize} vbyte (tepatnya ${e.vsizeExact}). Ukuran penuh ${e.totalBytes} byte. Fee pada ${r} sat/vB = ${fmtSat(feeFor(e.vsize, r))} sat.`),
        h("h3", {}, "Bandingkan jenis input (jumlah input sama, output sama)"),
        h("table", { class: "grid" }, h("thead", {}, h("tr", {}, ...["Jenis input", "vbyte", `Fee @ ${r} sat/vB`, "Hemat vs legacy"].map((x) => h("th", {}, x)))),
          h("tbody", {}, ...cmp.map((c) => h("tr", {}, h("td", {}, INPUT_SPECS[c.t].label), h("td", {}, String(c.vsize)), h("td", {}, `${fmtSat(c.fee)} sat`), h("td", {}, c.t === "p2pkh" ? "-" : `${Math.round((1 - c.fee / legacy) * 100)}%`)))),),
        real,
        behind("cara menghitung", h("p", { class: "note" }, "weight = 4 × byte tanpa witness + byte witness. Witness “didiskon” menjadi ¼. Input: outpoint 36 + panjang scriptSig 1 + scriptSig + sequence 4. Output: nilai 8 + panjang skrip 1 + skrip."),
          h("ul", {}, ...inTypes.map((t) => h("li", {}, `${INPUT_SPECS[t].label}: ${INPUT_SPECS[t].note}`))),
          h("p", { class: "note" }, "Perkiraan memakai tanda tangan ECDSA terbesar (72 byte); yang nyata sering 71 byte (1 WU lebih kecil). Hitungan memakai penghitung 1 byte (≤ 252 input/output).")));
    } catch (err) { fill(out, h("p", { class: "result bad" }, (err as Error).message)); }
  };
  for (const el of [...Object.values(inEls), ...Object.values(outEls), rate, pasteBox]) el.addEventListener("input", draw);
  draw();
  return h("div", { class: "widget", role: "group", "aria-label": "Kalkulator ukuran transaksi" },
    h("p", { class: "note" }, "Atur jumlah input dan output per jenis. Angka awal (1 input P2WPKH, 2 output P2WPKH) = transaksi dari Menengah: 562 WU = 141 vbyte."),
    h("h3", {}, "Input"), h("div", { class: "grid2" }, ...inTypes.map((t) => labeled(`sz-in-${t}`, INPUT_SPECS[t].label, inEls[t]))),
    h("h3", {}, "Output"), h("div", { class: "grid2" }, ...outTypes.map((t) => labeled(`sz-out-${t}`, OUTPUT_SPECS[t].label, outEls[t]))),
    labeled("sz-rate", "Fee rate (sat/vbyte)", rate), labeled("sz-hex", "Bandingkan dengan transaksi nyata", pasteBox), out);
}

// ---------- 2. Pasar fee ----------
function sampleFees(busy: number): FeesData {
  const mult = busy;
  const mins = [60, 32, 18, 11, 7, 4, 2, 1].map((x) => Math.max(0.1, +(x * mult).toFixed(1)));
  return {
    network: "simulasi", network_label: "SIMULASI (bukan jaringan)", recommended_source: "simulasi", fetched_at: "SIMULASI", estimates_by_target: {},
    recommended: { fastest: +(mins[0] * 1.2).toFixed(1), half_hour: mins[2], hour: mins[4], economy: mins[6], minimum: 1 },
    mempool_blocks: mins.map((m, i) => ({ n_tx: 3000 - i * 150, vsize: i < 7 ? 1_000_000 : 400_000, total_fees: 0, fee_min: m, fee_max: +(m * 2.2).toFixed(1), fee_range: [] })),
    simulated: true,
  };
}

export function feeMarketWidget(): HTMLElement {
  let data: FeesData | null = null;
  let netId = "signet";
  let netLabelMap: Record<string, string> = { signet: "Signet (BIP325)" };
  const netSel = h("select", { id: "fm-net", "aria-label": "Jaringan" }, h("option", { value: "signet" }, "Signet (BIP325)")) as HTMLSelectElement;
  const vsizeIn = num("fm-vsize", 141, 1);
  const rateIn = num("fm-rate", 2, 0, 0.1);
  const busy = num("fm-busy", 1, 0.1, 0.1);
  const out = h("div", { "aria-live": "polite" });
  const banner = h("p", { class: "note" }, "Memuat konfigurasi…");
  const load = h("button", { type: "button" }, "Muat estimasi fee dari explorer");
  const sim = h("button", { type: "button", class: "ghost" }, "Mempool sibuk SIMULASI");

  const draw = () => {
    if (!data) { fill(out); return; }
    const d = data;
    const vsize = Math.max(1, Number(vsizeIn.value) || 141);
    const rate = Math.max(0, Number(rateIn.value) || 0);
    const blocks: MempoolBlock[] = d.mempool_blocks;
    const pb = projectedBlock(rate, blocks);
    const rec = d.recommended;
    const rows: [string, number, string][] = [["Tercepat (±blok berikutnya)", rec.fastest, "fastest"], ["±30 menit", rec.half_hour, "half"], ["±1 jam", rec.hour, "hour"], ["Ekonomi", rec.economy, "econ"], ["Minimum", rec.minimum, "min"]];
    fill(out,
      d.simulated ? h("p", { class: "banner-inline" }, "SIMULASI: gambaran mempool yang sibuk, bukan data jaringan. Di jaringan uji fee biasanya serendah minimum karena tidak ada permintaan ekonomi sungguhan.") : h("p", { class: "note" }, `Dibaca dari explorer (${d.network_label}) pada ${d.fetched_at}. Di jaringan uji fee cenderung rendah karena koin tidak bernilai.`),
      h("div", { class: "table-scroll" }, h("table", { class: "grid" }, h("thead", {}, h("tr", {}, ...["Target", "Fee rate (sat/vB)", `Fee untuk ${vsize} vB`].map((x) => h("th", {}, x)))),
        h("tbody", {}, ...rows.map(([name, r]) => h("tr", {}, h("td", {}, name), h("td", {}, f1(r)), h("td", {}, `${fmtSat(feeFor(vsize, r))} sat (${satToBtc(feeFor(vsize, r))} tBTC)`)))))),
      h("h3", {}, "Blok proyeksi di mempool"),
      blocks.length ? h("div", { class: "mblocks" }, ...blocks.map((b, i) => h("div", { class: `mblock ${pb === i ? "hit" : ""}`, title: `${b.n_tx} transaksi` },
        h("b", {}, `Blok +${i + 1}`), h("span", {}, `${f1(b.fee_min)}–${f1(b.fee_max)} sat/vB`), h("span", {}, `${fmtSat(b.n_tx)} tx · ${f1(b.vsize / 1000)} kvB`)))) : h("p", { class: "note" }, "Explorer tidak mengembalikan blok proyeksi."),
      h("h3", {}, "Proyeksi untuk fee rate Anda"),
      h("p", { class: pb === null ? "result bad" : "result ok" }, pb === null
        ? `${rate} sat/vB berada di bawah semua blok proyeksi yang diketahui: kemungkinan menunggu lama (lebih dari ${blocks.length} blok).`
        : `${rate} sat/vB masuk blok proyeksi +${pb + 1} (≈ ${blocksToMinutes(pb)} menit bila blok datang tiap 10 menit).`),
      behind("cara membaca", h("p", { class: "note" }, "Penambang memilih transaksi dari fee rate tertinggi sampai blok penuh (±1.000.000 vbyte). Explorer menyusun “blok proyeksi” dari mempool saat ini; batas bawah fee rate blok itu adalah tarif minimum agar masuk. Proyeksi berubah tiap beberapa detik: blok baru dan transaksi baru menggeser semuanya, dan ia bukan jaminan."),
        h("p", { class: "note" }, `Sumber estimasi: ${d.recommended_source}. Fee = fee rate × vsize; untuk 141 vbyte pada 2 sat/vB = 282 sat.`)));
  };

  const run = async () => {
    fill(out, h("p", { class: "note" }, "Mengambil data…"));
    try { data = await fetchFees(netId); draw(); } catch (e) { data = null; fill(out, h("p", { class: "result bad" }, e instanceof ApiError ? e.message : (e as Error).message)); }
  };
  load.addEventListener("click", () => void run());
  sim.addEventListener("click", () => { data = sampleFees(Number(busy.value) || 1); draw(); });
  netSel.addEventListener("change", () => { netId = netSel.value; });
  for (const el of [vsizeIn, rateIn]) el.addEventListener("input", draw);
  busy.addEventListener("input", () => { if (data?.simulated) { data = sampleFees(Number(busy.value) || 1); draw(); } });
  void (async () => {
    try {
      const cfg = await fetchConfig();
      netId = cfg.network;
      netLabelMap = Object.fromEntries(Object.entries(cfg.networks).filter(([, n]) => n.has_explorer).map(([k, n]) => [k, n.label]));
      netSel.replaceChildren(...Object.entries(netLabelMap).map(([k, l]) => h("option", { value: k, ...(k === netId ? { selected: true } : {}) }, l)));
      banner.textContent = `Jaringan: ${netLabelMap[netId]}. Data fee dibaca dari explorer publik (hanya baca).`;
    } catch (e) { banner.textContent = `${(e as Error).message} Anda tetap bisa memakai simulasi.`; }
  })();
  return h("div", { class: "widget", role: "group", "aria-label": "Estimasi fee dan mempool" },
    banner, labeled("fm-net", "Jaringan", netSel),
    h("div", { class: "grid2" }, labeled("fm-vsize", "Ukuran transaksi (vbyte)", vsizeIn), labeled("fm-rate", "Fee rate Anda (sat/vB)", rateIn)),
    h("div", { class: "row" }, load, sim), labeled("fm-busy", "Tingkat kesibukan simulasi (×)", busy), out);
}

// ---------- 3. Coin selection ----------
export function coinSelectWidget(): HTMLElement {
  const coins = h("input", { type: "text", id: "cs-coins", value: "5000, 12000, 33000, 8000, 60000, 2500, 21000", autocomplete: "off", "aria-describedby": "cs-help" }) as HTMLInputElement;
  const target = num("cs-target", 40000, 1);
  const rate = num("cs-rate", 10, 0, 0.5);
  const lt = num("cs-lt", 5, 0, 0.5);
  const out = h("div", { "aria-live": "polite" });

  const draw = () => {
    const vals = coins.value.split(/[ ,;]+/).map((x) => Number(x)).filter((x) => Number.isFinite(x) && x > 0).map(Math.round);
    if (vals.length === 0) { fill(out, h("p", { class: "result bad" }, "Masukkan nilai koin dalam satoshi, dipisah koma.")); return; }
    const utxos: Utxo[] = vals.map((v, i) => ({ id: `#${i + 1}`, value: v, age: vals.length - i }));
    const p: SelectionParams = { target: Math.max(1, Math.round(Number(target.value) || 1)), feeRate: Math.max(0, Number(rate.value) || 0), longTermFeeRate: Math.max(0, Number(lt.value) || 0), outputsVsize: 31 };
    const cmp: Comparison = compareStrategies(utxos, p, 1);
    const okRes = cmp.results.filter((r) => r.ok);
    const bestWaste = okRes.length ? Math.min(...okRes.map((r) => r.waste)) : 0;
    const bestInputs = okRes.length ? Math.min(...okRes.map((r) => r.nInputs)) : 0;
    fill(out,
      h("div", { class: "table-scroll" }, h("table", { class: "grid" }, h("thead", {}, h("tr", {}, ...["Strategi", "Koin dipilih", "Input", "vsize", "Fee (sat)", "Kembalian", "Waste"].map((x) => h("th", {}, x)))),
        h("tbody", {}, ...cmp.results.map((r) => r.ok
          ? h("tr", { class: r.waste === bestWaste ? "best" : "" }, h("td", {}, r.strategy, r.waste === bestWaste ? " ★" : ""), h("td", {}, r.selected.map((u) => fmtSat(u.value)).join(" + ")), h("td", {}, String(r.nInputs) + (r.nInputs === bestInputs ? " ↓" : "")), h("td", {}, String(r.vsize)), h("td", {}, fmtSat(r.fee)), h("td", {}, r.hasChange ? fmtSat(r.change) : "tanpa kembalian"), h("td", {}, f1(r.waste)))
          : h("tr", { class: "fail" }, h("td", {}, r.strategy), h("td", { colspan: "6" }, r.reason ?? "gagal")))))),
      h("p", { class: "note", id: "cs-help" }, "★ = waste terkecil (paling hemat dalam jangka panjang). ↓ = input paling sedikit. Waste = Σ input × (fee sekarang − fee jangka panjang) + (biaya kembalian atau kelebihan yang dibuang ke fee)."),
      cmp.bnbFound ? h("p", { class: "result ok" }, "Branch-and-Bound menemukan kombinasi PAS tanpa kembalian: tidak ada output kembalian untuk dibayar sekarang dan dibelanjakan kelak, dan transaksinya lebih sulit dilacak.") : h("p", { class: "note" }, "Tidak ada kombinasi yang pas tanpa kembalian untuk angka ini; Core akan kembali ke strategi lain (mis. undian acak)."),
      behind("mengapa strategi penting",
        h("ul", {},
          h("li", {}, h("b", {}, "Terbesar dulu: "), "sedikit input (fee kecil sekarang) tetapi cenderung meninggalkan banyak koin kecil (debu) dan kembalian besar."),
          h("li", {}, h("b", {}, "Terkecil dulu: "), "membersihkan koin kecil tetapi menghabiskan fee besar bila fee sedang tinggi, dan menautkan banyak koin dalam satu transaksi (heuristik kepemilikan input yang sama)."),
          h("li", {}, h("b", {}, "Tertua dulu: "), "sederhana (FIFO); tidak memedulikan biaya."),
          h("li", {}, h("b", {}, "Undian acak (SRD): "), "memilih acak agar pola sulit ditebak; menambah ruang untuk kembalian."),
          h("li", {}, h("b", {}, "Branch-and-Bound: "), "mencari kombinasi pas tanpa kembalian dengan waste terkecil, dalam jendela sebesar biaya kembalian.")),
        h("p", { class: "note" }, "Efek privasi: input yang digabung dalam satu transaksi diasumsikan milik orang yang sama; output kembalian sering bisa dikenali. Fee rate jangka panjang adalah tebakan Anda tentang tarif di masa depan: bila fee sekarang lebih tinggi darinya, menggabungkan banyak input sekarang itu boros.")));
  };
  for (const el of [coins, target, rate, lt]) el.addEventListener("input", draw);
  const preset = (label: string, fn: () => void) => { const b = h("button", { type: "button", class: "ghost" }, label); b.addEventListener("click", () => { fn(); draw(); }); return b; };
  draw();
  return h("div", { class: "widget", role: "group", "aria-label": "Perbandingan strategi pemilihan koin" },
    h("p", { class: "note" }, "Satu set koin, satu pembayaran, lima strategi. Ubah angkanya dan lihat strategi mana yang paling hemat."),
    labeled("cs-coins", "Koin Anda (satoshi, dipisah koma)", coins),
    h("div", { class: "grid2" }, labeled("cs-target", "Bayar (sat)", target), labeled("cs-rate", "Fee rate sekarang (sat/vB)", rate), labeled("cs-lt", "Fee rate jangka panjang (sat/vB)", lt)),
    h("div", { class: "row" },
      preset("Fee tinggi (50)", () => { rate.value = "50"; }), preset("Fee rendah (2)", () => { rate.value = "2"; }),
      preset("Banyak koin kecil", () => { coins.value = "1500, 1200, 900, 2000, 1800, 700, 2500, 3000, 1100, 60000"; target.value = "9000"; }),
      preset("Ada kombinasi pas", () => { coins.value = "10000, 6000, 4000, 3000, 2000"; target.value = "12000"; rate.value = "0"; lt.value = "0"; })),
    out);
}

// ---------- 4. Pelacak status ----------
const STAGES = ["Disusun dan disiarkan", "Di mempool (0 konfirmasi)", "Masuk blok (1 konfirmasi)", "6 konfirmasi"];

export function txStatusWidget(): HTMLElement {
  const txidIn = h("input", { type: "text", id: "ts-txid", autocomplete: "off", spellcheck: false, placeholder: "txid (64 karakter heksadesimal)", maxlength: "64" }) as HTMLInputElement;
  const netSel = h("select", { id: "ts-net", "aria-label": "Jaringan" }, h("option", { value: "signet" }, "Signet (BIP325)")) as HTMLSelectElement;
  const out = h("div", { "aria-live": "polite" });
  const poll = h("input", { type: "checkbox", id: "ts-poll" }) as HTMLInputElement;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let polls = 0;

  const stageOf = (s: TxStatus): number => (s.confirmations >= 6 ? 3 : s.confirmations >= 1 ? 2 : 1);

  const render = async (s: TxStatus) => {
    const stage = stageOf(s);
    let proj: HTMLElement | null = null;
    if (!s.confirmed && s.fee_rate !== null) {
      try {
        const f = await fetchFees(netSel.value);
        const pb = projectedBlock(s.fee_rate, f.mempool_blocks);
        proj = h("p", { class: pb === null ? "result bad" : "result" }, pb === null ? `Fee rate ${f2(s.fee_rate)} sat/vB di bawah semua blok proyeksi: bisa menunggu lama. Pertimbangkan RBF atau CPFP.` : `Proyeksi: masuk blok +${pb + 1} (≈ ${blocksToMinutes(pb)} menit) pada fee rate ${f2(s.fee_rate)} sat/vB, bila mempool tidak berubah.`);
      } catch { proj = null; }
    }
    fill(out,
      h("ol", { class: "timeline" }, ...STAGES.map((t, i) => h("li", { class: i < stage || stage === 3 ? "done" : i === stage ? "now" : "todo" }, h("b", {}, t)))),
      h("p", { class: s.confirmed ? "result ok" : "result" }, s.confirmed ? `Terkonfirmasi: ${confirmationLabel(s.confirmations)} (blok ${fmtSat(s.block_height ?? 0)}; tinggi ujung rantai ${fmtSat(s.tip_height)}).` : "Belum masuk blok: berada di mempool (0 konfirmasi)."),
      proj,
      h("table", { class: "kv" }, h("tbody", {},
        h("tr", {}, h("th", {}, "txid"), h("td", {}, hex(s.txid))),
        h("tr", {}, h("th", {}, "Ukuran"), h("td", {}, `${s.size} byte · ${s.weight} WU · ${s.vsize} vbyte · ${s.n_in} input, ${s.n_out} output`)),
        h("tr", {}, h("th", {}, "Fee"), h("td", {}, s.fee === null ? "-" : `${fmtSat(s.fee)} sat = ${f2(s.fee_rate ?? 0)} sat/vB`)),
        h("tr", {}, h("th", {}, "Sinyal RBF"), h("td", {}, s.rbf_signaled ? "ya (boleh diganti dengan fee lebih tinggi)" : "tidak (sequence final pada semua input)")),
        s.package ? h("tr", {}, h("th", {}, "Paket (CPFP)"), h("td", {}, `${s.package.ancestors} leluhur belum terkonfirmasi, ${s.package.descendants} keturunan${s.package.effective_fee_per_vsize ? `; fee rate efektif ${f2(s.package.effective_fee_per_vsize)} sat/vB` : ""}`)) : null)),
      s.explorer_url ? h("p", {}, h("a", { href: s.explorer_url, target: "_blank", rel: "noopener noreferrer" }, "Buka di explorer ↗")) : null);
    return s;
  };
  const f2 = (n: number) => (Math.round(n * 100) / 100).toString();

  const check = async (): Promise<TxStatus | null> => {
    const t = txidIn.value.trim().toLowerCase();
    if (!/^[0-9a-f]{64}$/.test(t)) { fill(out, h("p", { class: "result bad" }, "txid harus 64 karakter heksadesimal (0-9, a-f).")); return null; }
    try {
      const s = await fetchTxStatus(t, netSel.value);
      await render(s);
      return s;
    } catch (e) {
      fill(out, h("ol", { class: "timeline" }, ...STAGES.map((x, i) => h("li", { class: i === 0 ? "now" : "todo" }, h("b", {}, x)))), h("p", { class: "result bad" }, e instanceof ApiError ? e.message : (e as Error).message));
      return null;
    }
  };

  const schedule = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    if (!poll.checked || !out.isConnected) return;
    if (polls >= 40) { fill(out, h("p", { class: "note" }, "Pemantauan otomatis berhenti setelah 40 kali cek. Tekan Cek status untuk melanjutkan.")); poll.checked = false; return; }
    timer = setTimeout(async () => {
      polls++;
      const s = await check();
      if (s && s.confirmations >= 6) { poll.checked = false; return; }
      schedule();
    }, 30_000);
  };
  poll.addEventListener("change", () => { polls = 0; schedule(); });
  onDispose(() => { if (timer) clearTimeout(timer); timer = null; });
  const go = h("button", { type: "button" }, "Cek status");
  go.addEventListener("click", () => void check().then(schedule));
  const example = h("button", { type: "button", class: "ghost" }, "Contoh nyata (signet, sudah terkonfirmasi)");
  example.addEventListener("click", () => { txidIn.value = "24fa8bece67f2ae9c56572211c186d88cafc24475b7b810ce4913443b90c07b1"; netSel.value = "signet"; void check(); });

  void (async () => {
    try {
      const cfg = await fetchConfig();
      netSel.replaceChildren(...Object.entries(cfg.networks).filter(([, n]) => n.has_explorer).map(([k, n]) => h("option", { value: k, ...(k === cfg.network ? { selected: true } : {}) }, n.label)));
    } catch { /* tetap pakai opsi bawaan */ }
  })();

  return h("div", { class: "widget", role: "group", "aria-label": "Pelacak status transaksi" },
    h("p", { class: "note" }, "Masukkan txid transaksi yang Anda siarkan (mis. dari latihan Menengah). Hanya txid dan jaringan yang dikirim; pemantauan otomatis mengecek tiap 30 detik, maksimal 40 kali."),
    h("div", { class: "grid2" }, labeled("ts-txid", "txid", txidIn), labeled("ts-net", "Jaringan", netSel)),
    h("div", { class: "row" }, go, example, h("label", { class: "check" }, poll, h("span", {}, "Pantau otomatis"))), out);
}
