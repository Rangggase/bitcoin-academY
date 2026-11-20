// Studio PSBT multisig (Modul 3 Expert): susun → tanda tangan di salinan terpisah → gabung → finalisasi → ekstrak → (opsional) siarkan ke node regtest LOKAL.
// Kunci uji hanya di memori tab. Widget ini TIDAK mengimpor kode jaringan: hanya memakai NodePorts/WalletPorts (data publik) dari akar komposisi.
import { bytesToHex, randomBytes } from "@noble/hashes/utils.js";
import { p2wpkh } from "../core/address";
import { pubKey } from "../core/bip32";
import { broadcastGate } from "../core/broadcastgate";
import { fromBytes, pointToCompressed, pubFromPriv } from "../core/ec";
import { type MsBuild, buildMultisigPsbt, multisigInputWeight } from "../core/msbuild";
import { multisigScript, p2wshAddress } from "../core/multisig";
import { type Psbt, combinePsbts, extractTx, finalizeInput, parsePsbt, partialSigs, serializePsbt, signInput, toBase64, verifyPartialSig } from "../core/psbt";
import { sizes } from "../core/tx";
import { MIN_RELAY_FEE_RATE } from "../core/txbuild";
import { fmtSat } from "../core/utxo";
import { behind, fill, h } from "./dom";
import { type NodePorts, type PortConfig, PortError, type WalletPorts } from "./ports";

interface StudioCoin { txid: string; vout: number; value: number }
const SIM_COIN: StudioCoin = { txid: "5e".repeat(32), vout: 0, value: 200_000 };
const clone = (p: Psbt): Psbt => parsePsbt(serializePsbt(p));
const short = (s: string) => (s.length > 22 ? `${s.slice(0, 10)}…${s.slice(-8)}` : s);

export function multisigStudioWidget(wallet: WalletPorts, node: NodePorts): HTMLElement {
  const N = 3;
  let cfg: PortConfig | null = null;
  let keys: bigint[] = [];
  let destAddr = "";
  let m = 2;
  let useNode = false;
  let coins: StudioCoin[] = [SIM_COIN];
  let fromNode = false; // koin berasal dari node (bukan simulasi)
  let build: MsBuild | null = null;
  let buildError = "";
  let copies: (Psbt | null)[] = [];
  let combined: Psbt | null = null;
  let finalHex: { hex: string; txid: string; vsize: number; weight: number; sigsOk: boolean } | null = null;
  let published: string | null = null;
  let busy = false;

  const hrp = () => (useNode ? "bcrt" : "tb");
  const pubs = () => keys.map((k) => pointToCompressed(pubFromPriv(k)!));
  const ws = () => multisigScript(m, pubs());
  const msAddr = () => p2wshAddress(ws(), hrp());
  const word = () => cfg?.broadcast_confirm_word ?? "SIARKAN";

  const coinMsg = h("div", { "aria-live": "polite", id: "ms-coinmsg" });
  const top = h("div"), coinBox = h("div", { "aria-live": "polite" }), buildBox = h("div", { "aria-live": "polite" }), signBox = h("div", { "aria-live": "polite" }), sendBox = h("div", { "aria-live": "polite" });
  const feeIn = h("input", { type: "number", id: "ms-fee", value: "2", min: "0", step: "0.1", inputmode: "decimal" }) as HTMLInputElement;
  const amtIn = h("input", { type: "number", id: "ms-amt", value: "100000", min: "0", inputmode: "numeric" }) as HTMLInputElement;
  const destIn = h("input", { type: "text", id: "ms-dest", autocomplete: "off", spellcheck: false, size: "40" }) as HTMLInputElement;
  const mineTyped = h("input", { type: "text", id: "ms-minetyped", autocomplete: "off", spellcheck: false, placeholder: "ketik kata konfirmasi" }) as HTMLInputElement;
  const chk = h("input", { type: "checkbox", id: "ms-check" }) as HTMLInputElement;
  const typed = h("input", { type: "text", id: "ms-typed", autocomplete: "off", spellcheck: false, placeholder: "ketik kata konfirmasi" }) as HTMLInputElement;

  const resetFlow = () => { build = null; buildError = ""; copies = []; combined = null; finalHex = null; published = null; };
  const msg = (e: unknown) => (e instanceof PortError || e instanceof Error ? e.message : "Galat tak dikenal.");

  const newKeys = () => {
    keys = Array.from({ length: N }, () => fromBytes(randomBytes(32)));
    destAddr = "";
    resetFlow();
    coins = [SIM_COIN]; fromNode = false;
    drawAll();
  };
  const ensureDest = () => { destAddr = p2wpkh(pubKey(randomBytes(32)), hrp()).address; destIn.value = destAddr; };

  const drawTop = () => {
    if (keys.length === 0) {
      const b = h("button", { type: "button", id: "ms-gen" }, "Buat 3 kunci uji (di memori tab)");
      b.addEventListener("click", newKeys);
      fill(top, h("p", { class: "banner-inline" }, "⚠ HANYA JARINGAN UJI. Kunci ini acak, hanya hidup di tab ini, tidak dikirim ke mana pun, dan hilang saat tab ditutup. Jangan pernah memakai kunci mainnet di sini."), b);
      return;
    }
    const mSel = h("select", { id: "ms-m", "aria-label": "Ambang tanda tangan" }, ...[1, 2, 3].map((v) => h("option", { value: String(v), selected: v === m }, `${v}-dari-3`))) as HTMLSelectElement;
    mSel.addEventListener("change", () => { m = Number(mSel.value); resetFlow(); coins = [SIM_COIN]; fromNode = false; drawAll(); });
    const modeSel = h("select", { id: "ms-mode", "aria-label": "Mode" },
      h("option", { value: "sim", selected: !useNode }, "Simulasi (koin tiruan, alamat tb)"),
      h("option", { value: "node", selected: useNode }, "Node regtest lokal (alamat bcrt)")) as HTMLSelectElement;
    modeSel.addEventListener("change", () => { useNode = modeSel.value === "node"; resetFlow(); coins = [SIM_COIN]; fromNode = false; ensureDest(); drawAll(); });
    const w = multisigInputWeight(m, N);
    fill(top,
      h("p", { class: "banner-inline" }, "⚠ HANYA JARINGAN UJI. Kunci hanya di memori tab ini."),
      h("label", {}, "Skema ", mSel), " ", h("label", {}, "Mode ", modeSel),
      h("table", { class: "kv" }, h("tbody", {},
        h("tr", {}, h("th", {}, "Alamat multisig P2WSH"), h("td", {}, h("code", { class: "hex", id: "ms-addr" }, msAddr()))),
        ...keys.map((_k, i) => h("tr", {}, h("th", {}, `Kunci publik ${i + 1}`), h("td", {}, h("code", { class: "hex" }, bytesToHex(pubs()[i])))) ),
        h("tr", {}, h("th", {}, "Ukuran satu input"), h("td", {}, `≈ ${w.vsize.toFixed(1)} vB (batas atas; witness ${w.witness} byte). Bandingkan P2WPKH ≈ 68 vB.`)))));
  };

  const drawCoins = () => {
    if (keys.length === 0) { fill(coinBox); return; }
    const rows = coins.map((c) => h("tr", {}, h("td", {}, h("code", {}, `${short(c.txid)}:${c.vout}`)), h("td", {}, `${fmtSat(c.value)} sat`)));
    const nodeBtns: (Node | null)[] = [];
    if (useNode) {
      const mineIn = h("input", { type: "number", id: "ms-mine", value: "101", min: "1", max: "200" }) as HTMLInputElement;
      const mine = h("button", { type: "button", id: "ms-minebtn" }, "Tambang blok ke alamat multisig");
      mine.addEventListener("click", async () => {
        if (mineTyped.value !== word()) { fill(coinMsg, h("p", { class: "result bad", role: "alert" }, `Ketik kata konfirmasi “${word()}” di kolom di samping tombol dulu: menambang adalah operasi tulis di node regtest Anda.`)); return; }
        busy = true;
        try { const r = await node.mine({ address: msAddr(), blocks: Number(mineIn.value), confirm: mineTyped.value }); await loadNode(`Menambang ${r.mined} blok selesai. `); } catch (e) { fill(coinMsg, h("p", { class: "result bad", role: "alert" }, msg(e))); } finally { busy = false; }
      });
      const load = h("button", { type: "button", id: "ms-load", class: "ghost" }, "Muat koin dari node");
      load.addEventListener("click", () => void loadNode(""));
      nodeBtns.push(h("p", {}, h("label", {}, "Blok ", mineIn), " ", h("label", {}, `Ketik “${word()}” `, mineTyped), " ", mine, " ", load), h("p", { class: "note" }, "Hadiah blok (coinbase) baru bisa dibelanjakan setelah 100 konfirmasi, maka tambang ≥ 101 blok. Koin regtest tidak bernilai."));
    } else {
      nodeBtns.push(h("p", { class: "note" }, "Mode simulasi memakai koin tiruan: transaksi tersusun dan ditandatangani sungguhan, tetapi tidak ada di jaringan mana pun."));
    }
    fill(coinBox, h("h4", {}, fromNode ? "Koin dari node (dapat dibelanjakan)" : "Koin (simulasi)"), h("table", { class: "kv" }, h("tbody", {}, ...rows)), ...nodeBtns, coinMsg);
  };

  async function loadNode(prefix: string) {
    try {
      const r = await node.utxos(msAddr());
      const mature = r.coins.filter((c) => !c.coinbase || (r.tip !== null && c.height !== null && r.tip - c.height + 1 >= 100));
      if (mature.length === 0) { fill(coinMsg, h("p", { class: "result bad", role: "alert" }, `${prefix}Belum ada koin yang bisa dibelanjakan di alamat ini (coinbase butuh 100 konfirmasi).`)); return; }
      fill(coinMsg);
      coins = mature.map((c) => ({ txid: c.txid, vout: c.vout, value: c.value }));
      fromNode = true; resetFlow(); drawAll();
    } catch (e) { fill(coinMsg, h("p", { class: "result bad", role: "alert" }, msg(e)), h("p", { class: "note" }, "Node belum berjalan? Lihat docs/regtest-windows.md.")); }
  }

  const doBuild = () => {
    resetFlow();
    try {
      const target = coins.slice(0, 1);
      const amt = Number(amtIn.value);
      build = buildMultisigPsbt({ ws: ws(), coins: target, outputs: [{ address: destIn.value.trim(), value: amt }], feeRate: Number(feeIn.value), hrp: hrp() });
      copies = Array.from({ length: N }, () => null);
    } catch (e) { buildError = msg(e); }
    drawAll();
  };

  const drawBuild = () => {
    if (keys.length === 0) { fill(buildBox); return; }
    if (!destIn.value) ensureDest();
    const go = h("button", { type: "button", id: "ms-build" }, "Susun PSBT (Creator + Updater)");
    go.addEventListener("click", doBuild);
    const parts: (Node | null)[] = [h("h4", {}, "1. Susun PSBT"),
      h("p", {}, h("label", {}, "Tujuan ", destIn), " ", h("label", {}, "Jumlah (sat) ", amtIn), " ", h("label", {}, "Fee (sat/vB) ", feeIn), " ", go)];
    if (buildError) parts.push(h("p", { class: "result bad", role: "alert", id: "ms-builderr" }, buildError));
    if (build) {
      const b = build;
      parts.push(h("table", { class: "kv", id: "ms-summary" }, h("tbody", {},
        h("tr", {}, h("th", {}, "Input"), h("td", {}, `${fmtSat(b.inputTotal)} sat`)),
        h("tr", {}, h("th", {}, "Ke tujuan"), h("td", {}, `${fmtSat(b.outputTotal)} sat`)),
        h("tr", {}, h("th", {}, "Kembalian (ke skrip multisig yang sama)"), h("td", {}, `${fmtSat(b.change)} sat`)),
        h("tr", {}, h("th", {}, "Fee"), h("td", {}, `${fmtSat(b.fee)} sat (≈ ${(b.fee / b.estimatedVsize).toFixed(2)} sat/vB pada ≤ ${b.estimatedVsize} vB)`)))),
        behind("PSBT (base64, belum bertanda tangan)", h("code", { class: "hex", id: "ms-psbt" }, toBase64(serializePsbt(b.psbt))),
          h("p", { class: "note" }, "PSBT ini aman dibagikan ke penanda tangan lain: tidak berisi kunci privat. Penanda tangan bisa memeriksa jumlah, tujuan, dan fee sendiri sebelum menandatangani.")));
    }
    fill(buildBox, ...parts);
  };

  const drawSign = () => {
    if (!build) { fill(signBox); return; }
    const parts: (Node | null)[] = [h("h4", {}, `2. Tanda tangan (butuh ${m} dari ${N}, masing-masing di SALINAN PSBT sendiri)`)];
    keys.forEach((k, i) => {
      const done = copies[i] !== null;
      const b = h("button", { type: "button", class: "ghost", "data-signer": String(i), disabled: done }, done ? `Penanda tangan ${i + 1} ✔` : `Tanda tangani sebagai penanda tangan ${i + 1}`);
      b.addEventListener("click", () => {
        try { const c = clone(build!.psbt); signInput(c, 0, k); copies[i] = c; combined = null; finalHex = null; published = null; } catch (e) { buildError = msg(e); }
        drawAll();
      });
      parts.push(h("span", {}, b, " "));
    });
    const have = copies.filter(Boolean) as Psbt[];
    const comb = h("button", { type: "button", id: "ms-combine", disabled: have.length === 0 }, `Gabungkan ${have.length} salinan (Combiner)`);
    comb.addEventListener("click", () => { combined = combinePsbts(have.map(clone)); finalHex = null; published = null; drawAll(); });
    parts.push(h("p", {}, comb));
    if (combined) {
      const sigs = partialSigs(combined.inputs[0]);
      const okAll = sigs.every((s) => verifyPartialSig(combined!, 0, s));
      parts.push(h("p", {}, `Hasil gabungan: ${sigs.length} tanda tangan sebagian, `, h("b", { class: okAll ? "ok" : "bad" }, okAll ? "semuanya valid terhadap sighash" : "ADA yang tidak valid"), `. Dibutuhkan ${m}.`));
      const fin = h("button", { type: "button", id: "ms-final", disabled: sigs.length < m || !okAll }, "Finalisasi + ekstrak transaksi");
      fin.addEventListener("click", () => {
        try {
          const c = clone(combined!);
          const sigsOk = partialSigs(c.inputs[0]).every((s) => verifyPartialSig(c, 0, s));
          finalizeInput(c, 0);
          const x = extractTx(c);
          const z = sizes(x.tx);
          finalHex = { hex: x.hex, txid: x.txid, vsize: z.vsize, weight: z.weight, sigsOk };
          published = null;
        } catch (e) { buildError = msg(e); }
        drawAll();
      });
      parts.push(h("p", {}, fin));
    }
    if (finalHex) {
      const f = finalHex;
      parts.push(h("table", { class: "kv", id: "ms-final-box" }, h("tbody", {},
        h("tr", {}, h("th", {}, "txid"), h("td", {}, h("code", { class: "hex", id: "ms-txid" }, f.txid))),
        h("tr", {}, h("th", {}, "Ukuran nyata"), h("td", {}, `${f.vsize} vB (${f.weight} weight); fee efektif ${(build!.fee / f.vsize).toFixed(2)} sat/vB`)))),
        behind("hex transaksi bertanda tangan", h("code", { class: "hex", id: "ms-hex" }, f.hex)));
    }
    fill(signBox, ...parts);
  };

  const gate = () => broadcastGate({
    hasResult: finalHex !== null, simulatedCoins: !fromNode, backendEnabled: cfg?.broadcast_enabled ?? false, networkHasExplorer: true,
    belowMinRelay: build ? build.fee / (finalHex?.vsize ?? build.estimatedVsize) < MIN_RELAY_FEE_RATE : false,
    experimentalTamper: false, localSignaturesValid: finalHex?.sigsOk ?? false, checked: chk.checked, typed: typed.value, word: word(),
  });

  const drawSend = () => {
    if (!finalHex || !build) { fill(sendBox); return; }
    if (!useNode) { fill(sendBox, h("h4", {}, "3. Siarkan"), h("p", { class: "note" }, "Mode simulasi tidak menyiarkan apa pun. Untuk mencoba siaran, pakai mode “Node regtest lokal”. Transaksi ke signet/testnet4 dikerjakan di widget Modul 3 Menengah, dengan konfirmasi eksplisit milik Anda.")); return; }
    const g = gate();
    const btn = h("button", { type: "button", id: "ms-send", disabled: !g.allowed || busy }, "Siarkan ke node regtest lokal");
    btn.addEventListener("click", async () => {
      if (!gate().allowed) return;
      busy = true; drawAll();
      try { const r = await node.broadcast({ hex: finalHex!.hex, txid: finalHex!.txid, confirm: typed.value }); published = r.txid; } catch (e) { buildError = msg(e); } finally { busy = false; }
      drawAll();
    });
    const upd = () => { const a = gate(); (btn as HTMLButtonElement).disabled = !a.allowed || busy; };
    chk.onchange = () => { upd(); drawReasons(); };
    typed.oninput = () => { upd(); drawReasons(); };
    const reasons = h("ul", { class: "note", id: "ms-reasons" });
    const drawReasons = () => fill(reasons, ...gate().reasons.map((r) => h("li", {}, r)));
    drawReasons();
    fill(sendBox, h("h4", {}, "3. Siarkan (hanya ke node regtest Anda sendiri)"),
      h("table", { class: "kv confirm" }, h("tbody", {},
        h("tr", {}, h("th", {}, "Jaringan"), h("td", {}, "regtest (lokal)")),
        h("tr", {}, h("th", {}, "Tujuan"), h("td", {}, h("code", {}, destIn.value))),
        h("tr", {}, h("th", {}, "Jumlah"), h("td", {}, `${fmtSat(build.outputTotal)} sat`)),
        h("tr", {}, h("th", {}, "Fee"), h("td", {}, `${fmtSat(build.fee)} sat`)))),
      h("label", {}, chk, " Saya sudah memeriksa jaringan, tujuan, jumlah, dan fee."), h("br"),
      h("label", {}, `Ketik “${word()}” `, typed), " ", btn, reasons,
      published ? h("p", { class: "result ok", id: "ms-published" }, `Masuk mempool node. txid ${published}. Tambang 1 blok untuk konfirmasi instan.`) : null);
  };

  function drawAll() { drawTop(); drawCoins(); drawBuild(); drawSign(); drawSend(); }

  wallet.loadConfig().then((c) => { cfg = c; if (finalHex) drawSend(); }).catch(() => { /* konfigurasi opsional; penyiaran tetap terkunci */ });
  drawAll();
  return h("div", { class: "widget" }, h("h3", {}, "Studio PSBT multisig"), top, coinBox, buildBox, signBox, sendBox);
}
