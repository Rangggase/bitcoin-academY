// Lab RBF dan CPFP: SIMULASI penuh di browser (kunci acak sesaat, koin tiruan, tanpa jaringan, tanpa penyiaran).
// Transaksi dibuat sungguhan (ditandatangani) agar mekaniknya nyata, tetapi koinnya tidak ada di jaringan mana pun.
import { calc, latest } from "../core/cryptoAsync";
import type { LabWallet, TxView } from "../core/cryptoCalc";
import { INCREMENTAL_RELAY_NEW, INCREMENTAL_RELAY_OLD } from "../core/rbfcpfp";
import { fmtSat } from "../core/utxo";
import { behind, fill, h } from "./dom";

const hex = (s: string) => h("code", { class: "hex" }, s);
const short = (s: string) => `${s.slice(0, 10)}…${s.slice(-6)}`;
const num = (id: string, v: number, min = 0, step = 1) => h("input", { type: "number", id, value: String(v), min: String(min), step: String(step), inputmode: "decimal" }) as HTMLInputElement;
const lab = (id: string, t: string, el: HTMLElement) => h("label", { for: id }, t, el);
const f2 = (n: number) => (Math.round(n * 100) / 100).toString();


export function rbfCpfpLabWidget(): HTMLElement {
  // Semua kunci, penandatanganan, dan verifikasi berjalan di Worker kriptografi bersama (core/cryptoAsync → cryptoCalc:
  // labWallet, rbfRun, cpfpRun); halaman hanya menggambar hasilnya. Kunci tiruan 0: pemilik koin, 1: kembalian, 2: penerima.
  let w: Promise<LabWallet> = calc("labWallet");

  // ---------- RBF ----------
  const amount = num("lab-amt", 30_000, 294);
  const origRate = num("lab-orate", 1, 0, 0.1);
  const newRate = num("lab-nrate", 5, 0, 0.1);
  const signal = h("input", { type: "checkbox", id: "lab-signal", checked: true }) as HTMLInputElement;
  signal.checked = true;
  const fullRbf = h("input", { type: "checkbox", id: "lab-full" }) as HTMLInputElement;
  const incr = h("select", { id: "lab-incr" }, h("option", { value: String(INCREMENTAL_RELAY_NEW) }, "0,1 sat/vB (Bitcoin Core 30+)"), h("option", { value: String(INCREMENTAL_RELAY_OLD) }, "1 sat/vB (versi lama)")) as HTMLSelectElement;
  const newInput = h("input", { type: "checkbox", id: "lab-newin" }) as HTMLInputElement;
  const rbfOut = h("div", { "aria-live": "polite" });

  const busy = (el: HTMLElement, on: boolean) => { if (on) el.setAttribute("aria-busy", "true"); else el.removeAttribute("aria-busy"); };
  const fail = (el: HTMLElement, msg: string) => fill(el, h("p", { class: "result bad" }, msg));
  const rbfLatest = latest();
  const drawRbf = () => {
    const inp = { amount: Number(amount.value), origRate: Number(origRate.value), newRate: Number(newRate.value), signal: signal.checked, fullRbf: fullRbf.checked, incr: Number(incr.value), newInput: newInput.checked };
    busy(rbfOut, true);
    rbfLatest(w.then((wl) => calc("rbfRun", wl, inp))).then((v) => {
      busy(rbfOut, false);
      if ("error" in v) { fail(rbfOut, v.error); return; }
      const { o, r, res, okSigs } = v;
      const row = (name: string, b: TxView) => h("tr", {}, h("td", {}, name), h("td", {}, h("code", { title: b.txid }, short(b.txid))), h("td", {}, `${fmtSat(b.fee)} sat`), h("td", {}, `${b.vsize} vB`), h("td", {}, f2(b.feeRate)), h("td", {}, fmtSat(b.change)), h("td", {}, b.signals ? "ya" : "tidak"));
      fill(rbfOut,
        h("div", { class: "table-scroll" }, h("table", { class: "grid" }, h("thead", {}, h("tr", {}, ...["Transaksi", "txid", "Fee", "Ukuran", "sat/vB", "Kembalian", "Sinyal RBF"].map((x) => h("th", {}, x)))), h("tbody", {}, row("Asli", o), row("Pengganti", r)))),
        h("p", { class: "note" }, `Keduanya membelanjakan koin yang sama (${short(v.coinTxid)}:0), jadi hanya satu yang bisa terkonfirmasi. Pengganti membayar fee lebih tinggi dengan mengecilkan kembalian. Tanda tangan keduanya valid secara lokal: ${okSigs ? "✔" : "✘"}.`),
        h("p", { class: res.ok ? "result ok" : "result bad" }, res.ok ? "Penggantian DITERIMA node menurut aturan di bawah." : "Penggantian DITOLAK node. Lihat aturan yang gagal:"),
        h("ul", { class: "rules" }, ...res.rules.map((x) => h("li", { class: x.ok ? "ok" : "bad" }, `${x.ok ? "✔" : "✘"} ${x.text}`))),
        h("p", { class: "note" }, `Fee minimum agar pengganti diterima di sini: ${fmtSat(v.minFee)} sat (fee asli + ${inp.incr} sat/vB × ${r.vsize} vB).`));
    }, (e: Error) => { busy(rbfOut, false); fail(rbfOut, e.message); });
  };
  for (const el of [amount, origRate, newRate, signal, fullRbf, incr, newInput]) el.addEventListener("input", drawRbf);
  for (const el of [signal, fullRbf, newInput]) el.addEventListener("change", drawRbf);
  const exp = (label: string, fn: () => void) => { const b = h("button", { type: "button", class: "ghost" }, label); b.addEventListener("click", () => { fn(); drawRbf(); }); return b; };

  // ---------- CPFP ----------
  const pRate = num("lab-prate", 1, 0, 0.1);
  const target = num("lab-target", 10, 0.1, 0.5);
  const cAmt = num("lab-camt", 20_000, 294);
  const cpfpOut = h("div", { "aria-live": "polite" });

  const cpfpLatest = latest();
  const drawCpfp = () => {
    const target0 = Number(target.value);
    busy(cpfpOut, true);
    cpfpLatest(w.then((wl) => calc("cpfpRun", wl, { parentRate: Number(pRate.value), target: target0, childAmount: Number(cAmt.value) }))).then((v) => {
      busy(cpfpOut, false);
      if ("error" in v) { fail(cpfpOut, v.error); return; }
      const { parent, child, changeIdx, pk, ok } = v;
      const row = (name: string, b: TxView) => h("tr", {}, h("td", {}, name), h("td", {}, h("code", { title: b.txid }, short(b.txid))), h("td", {}, `${fmtSat(b.fee)} sat`), h("td", {}, `${b.vsize} vB`), h("td", {}, f2(b.feeRate)));
      fill(cpfpOut,
        h("div", { class: "table-scroll" }, h("table", { class: "grid" }, h("thead", {}, h("tr", {}, ...["Transaksi", "txid", "Fee", "Ukuran", "sat/vB"].map((x) => h("th", {}, x)))), h("tbody", {}, row("Induk (macet, fee rendah)", parent), row("Anak (membelanjakan kembalian induk)", child), h("tr", { class: "total" }, h("td", {}, h("b", {}, "Paket")), h("td", {}), h("td", {}, h("b", {}, `${fmtSat(parent.fee + child.fee)} sat`)), h("td", {}, h("b", {}, `${parent.vsize + child.vsize} vB`)), h("td", {}, h("b", {}, f2(pk))))))),
        h("p", { class: pk >= target0 - 0.01 ? "result ok" : "result bad" }, `Fee rate paket ${f2(pk)} sat/vB ${pk >= target0 - 0.01 ? "memenuhi" : "belum memenuhi"} target ${target0} sat/vB (induk saja hanya ${f2(parent.feeRate)} sat/vB).`),
        h("p", { class: "note" }, `Anak menunjuk output kembalian induk (${short(parent.txid)}:${changeIdx}) sebagai input. Anak baru sah bila induknya ikut masuk blok, jadi penambang yang menginginkan fee anak harus menyertakan induk. Tanda tangan induk dan anak valid secara lokal: ${ok ? "✔" : "✘"}.`),
        behind("rumus", h("p", { class: "note" }, "fee anak = ceil(target × (vsize induk + vsize anak)) − fee induk;  fee rate paket = (fee induk + fee anak) / (vsize induk + vsize anak)."), hex(`${fmtSat(parent.fee)} + ${fmtSat(child.fee)} = ${fmtSat(parent.fee + child.fee)} sat ÷ ${parent.vsize + child.vsize} vB = ${f2(pk)} sat/vB`)));
    }, (e: Error) => { busy(cpfpOut, false); fail(cpfpOut, e.message); });
  };
  for (const el of [pRate, target, cAmt]) el.addEventListener("input", drawCpfp);

  const regen = h("button", { type: "button", class: "ghost" }, "Kunci tiruan baru");
  regen.addEventListener("click", () => { w = calc("labWallet"); drawRbf(); drawCpfp(); });
  fill(rbfOut, h("p", { class: "note" }, "Menyusun dan menandatangani transaksi asli dan pengganti…"));
  fill(cpfpOut, h("p", { class: "note" }, "Menyusun transaksi induk dan anak…"));
  drawRbf();
  drawCpfp();
  return h("div", { class: "widget", role: "group", "aria-label": "Lab RBF dan CPFP" },
    h("p", { class: "banner-inline" }, "SIMULASI penuh di browser: kunci acak sesaat dan koin TIRUAN (tidak ada di jaringan mana pun). Transaksi benar-benar disusun dan ditandatangani agar mekaniknya nyata, tetapi tidak ada yang disiarkan dan tidak bisa disiarkan."),
    h("div", { class: "row" }, regen),
    h("h3", {}, "A. RBF: mengganti transaksi macet dengan fee lebih tinggi"),
    h("div", { class: "grid2" }, lab("lab-amt", "Jumlah ke penerima (sat)", amount), lab("lab-orate", "Fee rate asli (sat/vB)", origRate), lab("lab-nrate", "Fee rate pengganti (sat/vB)", newRate), lab("lab-incr", "Incremental relay fee node", incr)),
    h("label", { class: "check" }, signal, h("span", {}, "Transaksi asli memberi sinyal RBF (sequence 0xfffffffd)")),
    h("label", { class: "check" }, fullRbf, h("span", {}, "Node memakai full-RBF (bawaan Bitcoin Core 28+; sinyal tidak diwajibkan)")),
    h("label", { class: "check" }, newInput, h("span", {}, "Penggantian menambah input yang belum terkonfirmasi (melanggar aturan 2)")),
    h("div", { class: "row" }, exp("Eksperimen: fee naik terlalu kecil", () => { origRate.value = "5"; newRate.value = "5.2"; incr.value = String(INCREMENTAL_RELAY_OLD); }), exp("Eksperimen: tanpa sinyal RBF", () => { signal.checked = false; fullRbf.checked = false; }), exp("Reset", () => { amount.value = "30000"; origRate.value = "1"; newRate.value = "5"; signal.checked = true; fullRbf.checked = false; newInput.checked = false; })),
    rbfOut,
    h("h3", {}, "B. CPFP: anak membayar fee untuk induk yang macet"),
    h("div", { class: "grid2" }, lab("lab-prate", "Fee rate induk (sat/vB)", pRate), lab("lab-target", "Target fee rate paket (sat/vB)", target), lab("lab-camt", "Jumlah output anak (sat)", cAmt)),
    cpfpOut,
    behind("RBF vs CPFP: kapan memakai yang mana",
      h("ul", {},
        h("li", {}, h("b", {}, "RBF: "), "dilakukan pengirim; mengganti transaksi yang sama dengan fee lebih tinggi. Perlu menguasai input; transaksi lama hilang dari mempool."),
        h("li", {}, h("b", {}, "CPFP: "), "bisa dilakukan penerima atau pengirim lewat output kembalian; transaksi induk tetap, anak mendorong paketnya."),
        h("li", {}, "Keduanya bergantung pada kebijakan relay node (bukan konsensus): aturan bisa berbeda antarversi.")),
      h("p", { class: "note" }, "Catatan: aturan RBF di sini mengikuti BIP125 dan kebijakan Bitcoin Core; sejak Core 28 full-RBF aktif bawaan sehingga sinyal tidak lagi diwajibkan di node yang memakainya. Mekanisme baru seperti paket relay dan transaksi v3 tidak dibahas di sini.")));
}
