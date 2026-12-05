// Lab RBF dan CPFP: SIMULASI penuh di browser (kunci acak sesaat, koin tiruan, tanpa jaringan, tanpa penyiaran).
// Transaksi dibuat sungguhan (ditandatangani) agar mekaniknya nyata, tetapi koinnya tidak ada di jaringan mana pun.
import { randomBytes } from "@noble/hashes/utils.js";
import { p2wpkh } from "../core/address";
import { pubKey } from "../core/bip32";
import { INCREMENTAL_RELAY_NEW, INCREMENTAL_RELAY_OLD, type TxFacts, checkReplacement, cpfpChildFee, minReplacementFee, packageRate, signalsRbf } from "../core/rbfcpfp";
import { type BuildResult, type SpendCoin, BuildError, buildPayment, verifyInputs } from "../core/txbuild";
import { fmtSat } from "../core/utxo";
import { behind, fill, h } from "./dom";

const hex = (s: string) => h("code", { class: "hex" }, s);
const short = (s: string) => `${s.slice(0, 10)}…${s.slice(-6)}`;
const num = (id: string, v: number, min = 0, step = 1) => h("input", { type: "number", id, value: String(v), min: String(min), step: String(step), inputmode: "decimal" }) as HTMLInputElement;
const lab = (id: string, t: string, el: HTMLElement) => h("label", { for: id }, t, el);
const f2 = (n: number) => (Math.round(n * 100) / 100).toString();

function newWallet() {
  const keys = [randomBytes(32), randomBytes(32), randomBytes(32)];
  const pubs = keys.map(pubKey); // dihitung sekali: dipakai tiap susun ulang dan verifikasi
  const addr = pubs.map((p) => p2wpkh(p, "tb").address);
  return { keys, pubs, addr }; // 0: pemilik koin, 1: kembalian, 2: penerima (tiruan)
}

const outpoint = (c: { txid: string; vout: number }) => `${c.txid}:${c.vout}`;

export function rbfCpfpLabWidget(): HTMLElement {
  let w = newWallet();
  const coin = (): SpendCoin => ({ txid: "5e".repeat(32), vout: 0, value: 100_000, key: 0 });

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

  const mkTx = (rate: number, seq: number): BuildResult =>
    buildPayment({ priv: w.keys[0], keys: w.keys, pubs: w.pubs, coins: [coin()], outputs: [{ address: w.addr[2], value: Math.round(Number(amount.value)) }], changeAddress: w.addr[1], feeRate: rate, hrp: "tb", sequence: seq });
  const facts = (b: BuildResult): TxFacts => ({ fee: b.fee, vsize: b.vsize, signals: signalsRbf(b.tx.inputs.map((i) => i.sequence)), inputs: b.tx.inputs.map(outpoint) });

  const drawRbf = () => {
    try {
      const o = mkTx(Number(origRate.value), signal.checked ? 0xfffffffd : 0xffffffff);
      const r = mkTx(Number(newRate.value), 0xfffffffd);
      const fo = facts(o);
      const fr = facts(r);
      const inc = Number(incr.value);
      const res = checkReplacement(fo, fr, { incrementalRate: inc, newUnconfirmedInputs: newInput.checked, evictions: 1, fullRbf: fullRbf.checked });
      const okSigs = verifyInputs(o.tx, [coin()], w.pubs).every(Boolean) && verifyInputs(r.tx, [coin()], w.pubs).every(Boolean);
      const row = (name: string, b: BuildResult, f: TxFacts) => h("tr", {}, h("td", {}, name), h("td", {}, h("code", { title: b.txid }, short(b.txid))), h("td", {}, `${fmtSat(b.fee)} sat`), h("td", {}, `${b.vsize} vB`), h("td", {}, f2(b.feeRate)), h("td", {}, fmtSat(b.change)), h("td", {}, f.signals ? "ya" : "tidak"));
      fill(rbfOut,
        h("div", { class: "table-scroll" }, h("table", { class: "grid" }, h("thead", {}, h("tr", {}, ...["Transaksi", "txid", "Fee", "Ukuran", "sat/vB", "Kembalian", "Sinyal RBF"].map((x) => h("th", {}, x)))), h("tbody", {}, row("Asli", o, fo), row("Pengganti", r, fr)))),
        h("p", { class: "note" }, `Keduanya membelanjakan koin yang sama (${short(coin().txid)}:0), jadi hanya satu yang bisa terkonfirmasi. Pengganti membayar fee lebih tinggi dengan mengecilkan kembalian. Tanda tangan keduanya valid secara lokal: ${okSigs ? "✔" : "✘"}.`),
        h("p", { class: res.ok ? "result ok" : "result bad" }, res.ok ? "Penggantian DITERIMA node menurut aturan di bawah." : "Penggantian DITOLAK node. Lihat aturan yang gagal:"),
        h("ul", { class: "rules" }, ...res.rules.map((x) => h("li", { class: x.ok ? "ok" : "bad" }, `${x.ok ? "✔" : "✘"} ${x.text}`))),
        h("p", { class: "note" }, `Fee minimum agar pengganti diterima di sini: ${fmtSat(minReplacementFee(fo, fr.vsize, inc))} sat (fee asli + ${inc} sat/vB × ${fr.vsize} vB).`));
    } catch (e) { fill(rbfOut, h("p", { class: "result bad" }, e instanceof BuildError ? e.message : (e as Error).message)); }
  };
  for (const el of [amount, origRate, newRate, signal, fullRbf, incr, newInput]) el.addEventListener("input", drawRbf);
  for (const el of [signal, fullRbf, newInput]) el.addEventListener("change", drawRbf);
  const exp = (label: string, fn: () => void) => { const b = h("button", { type: "button", class: "ghost" }, label); b.addEventListener("click", () => { fn(); drawRbf(); }); return b; };

  // ---------- CPFP ----------
  const pRate = num("lab-prate", 1, 0, 0.1);
  const target = num("lab-target", 10, 0.1, 0.5);
  const cAmt = num("lab-camt", 20_000, 294);
  const cpfpOut = h("div", { "aria-live": "polite" });

  const drawCpfp = () => {
    try {
      const parent = buildPayment({ priv: w.keys[0], keys: w.keys, pubs: w.pubs, coins: [coin()], outputs: [{ address: w.addr[2], value: 30_000 }], changeAddress: w.addr[1], feeRate: Number(pRate.value), hrp: "tb" });
      if (!parent.change) throw new BuildError("kembalian", "Induk tidak punya output kembalian untuk dibelanjakan anak; kurangi jumlah.");
      const changeIdx = parent.tx.outputs.length - 1;
      const pc: SpendCoin = { txid: parent.txid, vout: changeIdx, value: parent.change, key: 1 };
      const target0 = Number(target.value);
      const mkChild = (rate: number) => buildPayment({ priv: w.keys[1], keys: w.keys, pubs: w.pubs, coins: [pc], outputs: [{ address: w.addr[0], value: Math.round(Number(cAmt.value)) }], changeAddress: w.addr[1], feeRate: rate, hrp: "tb" });
      let child = mkChild(target0);
      for (let i = 0; i < 4; i++) {
        const need = cpfpChildFee({ parentFee: parent.fee, parentVsize: parent.vsize, childVsize: child.vsize, targetRate: target0 });
        const rate = Math.max(need / child.vsize, 0);
        if (child.fee >= need && child.fee - need <= Math.ceil(rate) + 1) break;
        child = mkChild(rate);
      }
      const pk = packageRate(parent.fee, parent.vsize, child.fee, child.vsize);
      const ok = verifyInputs(parent.tx, [coin()], w.pubs).every(Boolean) && verifyInputs(child.tx, [pc], w.pubs).every(Boolean);
      const row = (name: string, b: BuildResult) => h("tr", {}, h("td", {}, name), h("td", {}, h("code", { title: b.txid }, short(b.txid))), h("td", {}, `${fmtSat(b.fee)} sat`), h("td", {}, `${b.vsize} vB`), h("td", {}, f2(b.feeRate)));
      fill(cpfpOut,
        h("div", { class: "table-scroll" }, h("table", { class: "grid" }, h("thead", {}, h("tr", {}, ...["Transaksi", "txid", "Fee", "Ukuran", "sat/vB"].map((x) => h("th", {}, x)))), h("tbody", {}, row("Induk (macet, fee rendah)", parent), row("Anak (membelanjakan kembalian induk)", child), h("tr", { class: "total" }, h("td", {}, h("b", {}, "Paket")), h("td", {}), h("td", {}, h("b", {}, `${fmtSat(parent.fee + child.fee)} sat`)), h("td", {}, h("b", {}, `${parent.vsize + child.vsize} vB`)), h("td", {}, h("b", {}, f2(pk))))))),
        h("p", { class: pk >= target0 - 0.01 ? "result ok" : "result bad" }, `Fee rate paket ${f2(pk)} sat/vB ${pk >= target0 - 0.01 ? "memenuhi" : "belum memenuhi"} target ${target0} sat/vB (induk saja hanya ${f2(parent.feeRate)} sat/vB).`),
        h("p", { class: "note" }, `Anak menunjuk output kembalian induk (${short(parent.txid)}:${changeIdx}) sebagai input. Anak baru sah bila induknya ikut masuk blok, jadi penambang yang menginginkan fee anak harus menyertakan induk. Tanda tangan induk dan anak valid secara lokal: ${ok ? "✔" : "✘"}.`),
        behind("rumus", h("p", { class: "note" }, "fee anak = ceil(target × (vsize induk + vsize anak)) − fee induk;  fee rate paket = (fee induk + fee anak) / (vsize induk + vsize anak)."), hex(`${fmtSat(parent.fee)} + ${fmtSat(child.fee)} = ${fmtSat(parent.fee + child.fee)} sat ÷ ${parent.vsize + child.vsize} vB = ${f2(pk)} sat/vB`)));
    } catch (e) { fill(cpfpOut, h("p", { class: "result bad" }, e instanceof BuildError ? e.message : (e as Error).message)); }
  };
  for (const el of [pRate, target, cAmt]) el.addEventListener("input", drawCpfp);

  const regen = h("button", { type: "button", class: "ghost" }, "Kunci tiruan baru");
  regen.addEventListener("click", () => { w = newWallet(); drawRbf(); drawCpfp(); });
  drawRbf();
  // Bagian CPFP (3–6 transaksi ditandatangani) disusun di tugas berikutnya: digabung dengan RBF, pembuatan widget
  // terukur ±90 ms di CPU 4× (bagian 19 tahap 5).
  fill(cpfpOut, h("p", { class: "note" }, "Menyusun transaksi induk dan anak…"));
  setTimeout(drawCpfp, 0);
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
