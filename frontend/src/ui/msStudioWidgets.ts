// Studio PSBT multisig (Modul 3 Expert): susun → tanda tangan di salinan terpisah → gabung → finalisasi → ekstrak → (opsional) siarkan ke node regtest LOKAL.
// Kunci uji hanya di memori tab. Widget ini TIDAK mengimpor kode jaringan: hanya memakai NodePorts/WalletPorts (data publik) dari akar komposisi.
// Visual 3D level ini membaca snapshot PUBLIK lewat studioSession dan mengirim perintah yang sama dengan tombol di sini.
// Siaran selalu lewat modal konfirmasi fokus penuh (centang + ketik kata); tidak ada siaran otomatis.
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, randomBytes } from "@noble/hashes/utils.js";
import { broadcastConfirm } from "../components/modal";
import { p2wpkh } from "../core/address";
import { pubKey } from "../core/bip32";
import { broadcastGate } from "../core/broadcastgate";
import { fromBytes, pointToCompressed, pubFromPriv, warmBaseWhenIdle } from "../core/ec";
import { type MsBuild, buildMultisigPsbt, multisigInputWeight } from "../core/msbuild";
import { multisigScript, p2wshAddress, parseMultisig } from "../core/multisig";
import { type Psbt, combinePsbts, extractTx, finalizeInput, parsePsbt, partialSigs, serializePsbt, signInput, toBase64, verifyPartialSig } from "../core/psbt";
import { sizes } from "../core/tx";
import { MIN_RELAY_FEE_RATE } from "../core/txbuild";
import { fmtSat } from "../core/utxo";
import { behind, fill, h } from "./dom";
import { type NodePorts, type PortConfig, PortError, type WalletPorts } from "./ports";
import { type StudioCommand, type StudioPublic, type StudioStage, assertPublicStudio, handleStudioCommands, publishStudio } from "./studioSession";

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
  let sendError = "";
  let copies: (Psbt | null)[] = [];
  let combined: Psbt | null = null;
  let finalHex: { hex: string; txid: string; vsize: number; weight: number; sigsOk: boolean } | null = null;
  let published: string | null = null;
  let busy = false;
  let confirmation = { checked: false, typed: "" }; // hanya diisi oleh modal konfirmasi

  const hrp = () => (useNode ? "bcrt" : "tb");
  // Kunci publik dihitung sekali per set kunci (perkalian skalar mahal; dipakai di setiap gambar ulang).
  let pubCache: { keys: bigint[]; pubs: Uint8Array[] } | null = null;
  const pubs = () => {
    if (!pubCache || pubCache.keys !== keys) pubCache = { keys, pubs: keys.map((k) => pointToCompressed(pubFromPriv(k)!)) };
    return pubCache.pubs;
  };
  const ws = () => multisigScript(m, pubs());
  const msAddr = () => p2wshAddress(ws(), hrp());
  const word = () => cfg?.broadcast_confirm_word ?? "SIARKAN";

  const coinMsg = h("div", { "aria-live": "polite", id: "ms-coinmsg" });
  const top = h("div"), coinBox = h("div", { "aria-live": "polite" }), buildBox = h("div", { "aria-live": "polite" }), signBox = h("div", { "aria-live": "polite" }), sendBox = h("div", { "aria-live": "polite" });
  const feeIn = h("input", { type: "number", id: "ms-fee", value: "2", min: "0", step: "0.1", inputmode: "decimal" }) as HTMLInputElement;
  const amtIn = h("input", { type: "number", id: "ms-amt", value: "100000", min: "0", inputmode: "numeric" }) as HTMLInputElement;
  const destIn = h("input", { type: "text", id: "ms-dest", autocomplete: "off", spellcheck: false, size: "40" }) as HTMLInputElement;
  const mineTyped = h("input", { type: "text", id: "ms-minetyped", autocomplete: "off", spellcheck: false, placeholder: "ketik kata konfirmasi" }) as HTMLInputElement;

  const resetFlow = () => { build = null; buildError = ""; sendError = ""; copies = []; combined = null; finalHex = null; published = null; };
  const msg = (e: unknown) => (e instanceof PortError || e instanceof Error ? e.message : "Galat tak dikenal.");

  // ---------- Aksi (dipakai tombol widget DAN perintah dari visual 3D) ----------
  const newKeys = () => {
    keys = Array.from({ length: N }, () => fromBytes(randomBytes(32)));
    destAddr = "";
    resetFlow();
    coins = [SIM_COIN]; fromNode = false;
    drawAll();
  };
  const ensureDest = () => { destAddr = p2wpkh(pubKey(randomBytes(32)), hrp()).address; destIn.value = destAddr; };
  const setM = (v: number) => { if (v < 1 || v > N || v === m) return; m = v; resetFlow(); coins = [SIM_COIN]; fromNode = false; drawAll(); };

  const doBuild = () => {
    if (keys.length === 0) return;
    resetFlow();
    if (!destIn.value) ensureDest();
    try {
      const target = coins.slice(0, 1);
      const amt = Number(amtIn.value);
      build = buildMultisigPsbt({ ws: ws(), coins: target, outputs: [{ address: destIn.value.trim(), value: amt }], feeRate: Number(feeIn.value), hrp: hrp() });
      copies = Array.from({ length: N }, () => null);
    } catch (e) { buildError = msg(e); }
    drawAll();
  };
  const doSign = (i: number) => {
    if (!build || copies[i] || i < 0 || i >= keys.length) return;
    try { const c = clone(build.psbt); signInput(c, 0, keys[i]); copies[i] = c; combined = null; finalHex = null; published = null; sendError = ""; } catch (e) { buildError = msg(e); }
    drawAll();
  };
  const doCombine = () => {
    const have = copies.filter(Boolean) as Psbt[];
    if (have.length === 0) return;
    combined = combinePsbts(have.map(clone)); finalHex = null; published = null; sendError = "";
    drawAll();
  };
  // Verifikasi tanda tangan dokumen gabungan disimpan per dokumen (ECDSA verify mahal; dipakai di setiap gambar ulang).
  let csCache: { p: Psbt; v: { sigs: number; valid: boolean } } | null = null;
  const combinedState = () => {
    if (!combined) return null;
    if (csCache?.p !== combined) {
      const sigs = partialSigs(combined.inputs[0]);
      csCache = { p: combined, v: { sigs: sigs.length, valid: sigs.every((s) => verifyPartialSig(combined!, 0, s)) } };
    }
    return csCache.v;
  };
  const doFinal = () => {
    const cs = combinedState();
    if (!combined || !cs || cs.sigs < m || !cs.valid) return;
    try {
      const c = clone(combined);
      const sigsOk = partialSigs(c.inputs[0]).every((s) => verifyPartialSig(c, 0, s));
      finalizeInput(c, 0);
      const x = extractTx(c);
      const z = sizes(x.tx);
      finalHex = { hex: x.hex, txid: x.txid, vsize: z.vsize, weight: z.weight, sigsOk };
      published = null; sendError = "";
    } catch (e) { buildError = msg(e); }
    drawAll();
  };
  /** Coba cepat: kunci (bila belum) → susun → m penanda tangan pertama → gabung → finalisasi. TIDAK menyiarkan. */
  const doQuick = () => {
    quiet = true; // gambar sekali di akhir, bukan di setiap langkah
    try {
      if (keys.length === 0) newKeys();
      doBuild();
      if (!build) return;
      for (let i = 0; i < m; i++) doSign(i);
      doCombine();
      doFinal();
    } finally { quiet = false; drawAll(); }
  };

  const drawTop = () => {
    if (keys.length === 0) {
      const b = h("button", { type: "button", id: "ms-gen" }, "Buat 3 kunci uji (di memori tab)");
      b.addEventListener("click", newKeys);
      fill(top, h("p", { class: "banner-inline" }, "⚠ HANYA JARINGAN UJI. Kunci ini acak, hanya hidup di tab ini, tidak dikirim ke mana pun, dan hilang saat tab ditutup. Jangan pernah memakai kunci mainnet di sini."), b);
      return;
    }
    const mSel = h("select", { id: "ms-m", "aria-label": "Ambang tanda tangan" }, ...[1, 2, 3].map((v) => h("option", { value: String(v), selected: v === m }, `${v}-dari-3`))) as HTMLSelectElement;
    mSel.addEventListener("change", () => setM(Number(mSel.value)));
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
    keys.forEach((_k, i) => {
      const done = copies[i] !== null;
      const b = h("button", { type: "button", class: "ghost", "data-signer": String(i), disabled: done }, done ? `Penanda tangan ${i + 1} ✔` : `Tanda tangani sebagai penanda tangan ${i + 1}`);
      b.addEventListener("click", () => doSign(i));
      parts.push(h("span", {}, b, " "));
    });
    const have = copies.filter(Boolean).length;
    const comb = h("button", { type: "button", id: "ms-combine", disabled: have === 0 }, `Gabungkan ${have} salinan (Combiner)`);
    comb.addEventListener("click", doCombine);
    parts.push(h("p", {}, comb));
    const cs = combinedState();
    if (cs) {
      parts.push(h("p", {}, `Hasil gabungan: ${cs.sigs} tanda tangan sebagian, `, h("b", { class: cs.valid ? "ok" : "bad" }, cs.valid ? "semuanya valid terhadap sighash" : "ADA yang tidak valid"), `. Dibutuhkan ${m}.`));
      const fin = h("button", { type: "button", id: "ms-final", disabled: cs.sigs < m || !cs.valid }, "Finalisasi + ekstrak transaksi");
      fin.addEventListener("click", doFinal);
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

  // ---------- Siaran: gerbang + modal konfirmasi fokus penuh ----------
  const gate = () => broadcastGate({
    hasResult: finalHex !== null, simulatedCoins: !fromNode, backendEnabled: cfg?.broadcast_enabled ?? false, networkHasExplorer: true,
    belowMinRelay: build ? build.fee / (finalHex?.vsize ?? build.estimatedVsize) < MIN_RELAY_FEE_RATE : false,
    experimentalTamper: false, localSignaturesValid: finalHex?.sigsOk ?? false, checked: confirmation.checked, typed: confirmation.typed, word: word(),
  });
  /** Semua syarat siaran KECUALI dua langkah di modal (yang baru diisi saat modal dibuka). */
  const preGate = () => {
    const keep = confirmation;
    confirmation = { checked: true, typed: word() };
    const g = gate();
    confirmation = keep;
    return g;
  };
  const openReview = () => {
    const b = build, f = finalHex;
    if (!b || !f || busy || !useNode || published || !preGate().allowed) return;
    broadcastConfirm({
      network: "regtest (node lokal Anda)", recipient: destIn.value, amountSat: b.outputTotal, feeSat: b.fee,
      feeRate: `${(b.fee / f.vsize).toFixed(2).replace(".", ",")} sat/vB`, word: word(),
      change: b.change ? { address: msAddr(), amountSat: b.change } : null,
    }, async (typedWord) => {
      confirmation = { checked: true, typed: typedWord };
      try {
        if (!gate().allowed) return; // pemeriksaan ulang saat klik: gerbang harus tetap terbuka
        busy = true; sendError = ""; drawAll();
        try {
          const r = await node.broadcast({ hex: f.hex, txid: f.txid, confirm: typedWord });
          published = r.txid;
        } catch (e) {
          sendError = msg(e);
          throw new Error(sendError); // tampil juga di modal
        } finally { busy = false; drawAll(); }
      } finally { confirmation = { checked: false, typed: "" }; }
    });
  };

  const drawSend = () => {
    if (!finalHex || !build) { fill(sendBox); return; }
    if (!useNode) { fill(sendBox, h("h4", {}, "3. Siarkan"), h("p", { class: "note", id: "ms-simnote" }, "Mode simulasi tidak menyiarkan apa pun. Untuk mencoba siaran, pakai mode “Node regtest lokal”. Transaksi ke signet/testnet4 dikerjakan di widget Modul 3 Menengah, dengan konfirmasi eksplisit milik Anda.")); return; }
    const g = preGate();
    const review = h("button", { type: "button", id: "ms-review", ...(g.allowed && !busy && !published ? {} : { disabled: true }) }, "Tinjau dan siarkan ke node regtest lokal…");
    review.addEventListener("click", openReview);
    fill(sendBox, h("h4", {}, "3. Siarkan (hanya ke node regtest Anda sendiri)"),
      h("table", { class: "kv confirm" }, h("tbody", {},
        h("tr", {}, h("th", {}, "Jaringan"), h("td", {}, "regtest (lokal)")),
        h("tr", {}, h("th", {}, "Tujuan"), h("td", {}, h("code", {}, destIn.value))),
        h("tr", {}, h("th", {}, "Jumlah"), h("td", {}, `${fmtSat(build.outputTotal)} sat`)),
        h("tr", {}, h("th", {}, "Fee"), h("td", {}, `${fmtSat(build.fee)} sat`)))),
      h("p", { class: "note" }, "Tombol di bawah hanya membuka layar konfirmasi: di sana Anda mencentang “Saya mengerti ini jaringan uji”, mengetik kata konfirmasi, lalu menekan Siarkan. Tidak ada siaran otomatis."),
      g.allowed ? h("p", { class: "result ok" }, "Syarat terpenuhi. Langkah terakhir ada di layar konfirmasi.") : h("ul", { class: "note", id: "ms-reasons" }, ...g.reasons.map((r) => h("li", {}, r))),
      h("p", {}, review),
      busy ? h("p", { class: "note" }, "Menyiarkan…") : null,
      sendError ? h("p", { class: "result bad", role: "alert" }, sendError) : null,
      published ? h("p", { class: "result ok", id: "ms-published" }, `Masuk mempool node. txid ${published}. Tambang 1 blok untuk konfirmasi instan.`) : null);
  };

  // ---------- Jembatan publik ke visual 3D ----------
  const publish = () => {
    if (keys.length === 0) { publishStudio(null); return; }
    const pk = pubs();
    const order = parseMultisig(ws())!.keys.map(bytesToHex);
    const signedHex = new Set(combined ? partialSigs(combined.inputs[0]).map((s) => bytesToHex(s.pubkey)) : []);
    const used = new Set(finalHex ? order.filter((x) => signedHex.has(x)).slice(0, m) : []);
    const cs = combinedState();
    const stage: StudioStage = published ? "tersiar" : finalHex ? "final" : combined ? "digabung" : build ? "tersusun" : "kunci";
    const snap: StudioPublic = {
      m, mode: useNode ? "node" : "sim", stage,
      signers: pk.map((p, i) => {
        const hx = bytesToHex(p);
        return { n: i + 1, glyph: bytesToHex(sha256(p)), scriptIndex: order.indexOf(hx), signed: !!copies[i], inCombined: signedHex.has(hx), used: used.has(hx) };
      }),
      address: msAddr(),
      summary: build ? { dest: destIn.value, amount: build.outputTotal, fee: build.fee, change: build.change, vsizeEst: build.estimatedVsize } : null,
      combined: cs,
      final: finalHex ? { txid: finalHex.txid, vsize: finalHex.vsize, weight: finalHex.weight } : null,
      gate: finalHex ? (useNode ? preGate() : { allowed: false, reasons: ["Mode simulasi tidak menyiarkan apa pun."] }) : null,
      published,
      error: buildError || sendError || null,
    };
    assertPublicStudio(snap, keys.map((k) => k.toString(16).padStart(64, "0")));
    publishStudio(snap);
  };

  const runCommand = (c: StudioCommand) => {
    if (busy) return;
    if (c.kind === "keys") newKeys();
    else if (keys.length === 0) return;
    else if (c.kind === "m") setM(c.m);
    else if (c.kind === "build") doBuild();
    else if (c.kind === "sign") doSign(c.n - 1);
    else if (c.kind === "combine") doCombine();
    else if (c.kind === "finalize") doFinal();
    else if (c.kind === "quick") doQuick();
    else if (c.kind === "review") openReview();
  };
  handleStudioCommands(runCommand);
  warmBaseWhenIdle(); // tanda tangan per klik tetap di thread ini: tabel G dibangun saat menganggur (bagian 20)

  let quiet = false;
  function drawAll() { if (quiet) return; drawTop(); drawCoins(); drawBuild(); drawSign(); drawSend(); publish(); }

  wallet.loadConfig().then((c) => { cfg = c; if (finalHex) { drawSend(); publish(); } }).catch(() => { /* konfigurasi opsional; penyiaran tetap terkunci */ });
  drawAll();
  return h("div", { class: "widget" }, h("h3", {}, "Studio PSBT multisig"), top, coinBox, buildBox, signBox, sendBox);
}
