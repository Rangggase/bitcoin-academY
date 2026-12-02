// Widget Modul 2 Expert: multisig + PSBT, Schnorr, Taproot, deskriptor. Kunci hanya di memori tab.
// Tidak ada jaringan, penyimpanan, log, URL, maupun broadcast.
import { secp256k1, schnorr } from "@noble/curves/secp256k1.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, concatBytes, hexToBytes } from "@noble/hashes/utils.js";
import { hash160 } from "../core/address";
import { derivePath, masterFromSeed } from "../core/bip32";
import { entropyToMnemonic, mnemonicToSeed } from "../core/bip39";
import { addChecksum, checkChecksum, deriveOutput, parseDescriptor } from "../core/descriptor";
import { derEncode, fromBytes, pointToCompressed, pubFromPriv, rfc6979, signWithNonce } from "../core/ec";
import { encodeSegwitAddress } from "../core/encoding";
import { fingerprintOf, neuter, serializePublic } from "../core/extkeys";
import { disasm, multisigScript, p2wshAddress, parseMultisig } from "../core/multisig";
import { IN, type Psbt, combinePsbts, createPsbt, decodeWitnessUtxo, extractTx, finalizeInput, parsePsbt, partialSigs, serializePsbt, signInput, toBase64, updateInput, verifyPartialSig } from "../core/psbt";
import { type TapTree, controlBlock, schnorrPubkey, schnorrSignTrace, schnorrVerifyTrace, tapLeafHash, tapTreeInfo, tapTweakPubkey, tapTweakSecret, verifyControlBlock } from "../core/schnorr";
import { type Tx, p2wpkhScript, sizes } from "../core/tx";
import { behind, fill, h } from "./dom";
import { type MsCommand, type MsPublic, type MsSignerPublic, type TapPublic, type Who, assertPublicVault, handleMsCommands, handleTapCommands, publishMs, publishTap } from "./vaultSession";

const sha256Of = (b: Uint8Array): Uint8Array => sha256(b);
const hex = (s: string) => h("code", { class: "hex" }, s);
const short = (s: string, n = 10) => (s.length > n * 2 ? `${s.slice(0, n)}…${s.slice(-6)}` : s);
const randKey = (): bigint => fromBytes(secp256k1.utils.randomSecretKey());
const pubOf = (d: bigint) => pointToCompressed(pubFromPriv(d)!);
const rnd32 = (): Uint8Array => secp256k1.utils.randomSecretKey();
const step = (title: string, summary: string, ...more: (HTMLElement | null)[]) => h("li", { class: "step" }, h("h3", {}, title), h("p", {}, summary), ...more);

// ---------- Multisig + PSBT ----------
const WHO: Who[] = ["Alice", "Bob", "Carol"];

export function multisigPsbtWidget(): HTMLElement {
  let privs: bigint[] = WHO.map(randKey);
  let pubKeys: Uint8Array[] = privs.map(pubOf); // dihitung sekali per set kunci (perkalian skalar bigint itu mahal)
  let m = 2;
  let base: Psbt | null = null; // dokumen Updater
  const signerCopy: Partial<Record<Who, Psbt>> = {};
  let combined: Psbt | null = null;
  let finalized: Psbt | null = null;
  let tampered = false;
  let msg: { text: string; ok: boolean } | null = null;
  const holder = h("div", { "aria-live": "polite" });
  const dest = p2wpkhScript(hash160(pubOf(randKey())));

  const ws = () => multisigScript(m, pubKeys, true);
  const reset = () => { base = null; combined = null; finalized = null; tampered = false; msg = null; for (const k of WHO) delete signerCopy[k]; };
  const say = (text: string, ok: boolean) => { msg = { text, ok }; };

  const unsignedTx = (): Tx => ({
    version: 2, locktime: 0,
    inputs: [{ txid: "aa".repeat(32), vout: 0, scriptSig: new Uint8Array(0), sequence: 0xfffffffd, witness: [] }],
    outputs: [{ value: 90000n, script: dest }],
  });
  // Transaksi yang sama bila dibelanjakan lewat jalur kunci Taproot: witness = satu tanda tangan Schnorr 64 byte.
  const keyPathVsize = (() => { const t = unsignedTx(); t.inputs[0].witness = [new Uint8Array(64)]; return sizes(t).vsize; })();

  // ---------- Peran PSBT (dipakai tombol di sini dan perintah dari visual 3D) ----------
  const updated = () => !!base && base.inputs[0].some((e) => e.key[0] === IN.WITNESS_UTXO);
  const can = {
    updater: () => !!base && !updated(),
    sign: (w: Who) => updated() && !signerCopy[w] && !combined,
    combine: () => Object.keys(signerCopy).length > 0 && !combined,
    finalize: () => !!combined && !finalized,
  };
  const QUICK: Who[] = ["Alice", "Carol", "Bob"]; // sengaja tidak berurutan: tanda tangan mana pun yang cukup m
  const roles = {
    creator: () => { reset(); base = createPsbt(unsignedTx()); say("PSBT dibuat dari transaksi tak bertanda tangan. UTXO pendanaan di sini TIRUAN.", true); },
    updater: () => { const script = ws(); updateInput(base!, 0, { witnessUtxo: { value: 100000n, script: hexToBytes("0020" + bytesToHex(sha256Of(script))) }, witnessScript: script }); say("Menambahkan UTXO witness dan witnessScript.", true); },
    sign: (w: Who) => {
      const copy = parsePsbt(serializePsbt(base!)); // salinan terpisah: seperti perangkat lain
      signInput(copy, 0, privs[WHO.indexOf(w)]);
      signerCopy[w] = copy;
      say(`${w} menandatangani salinannya sendiri; kunci privat tidak keluar dari perangkatnya.`, true);
    },
    combine: () => { combined = combinePsbts(WHO.map((w) => signerCopy[w]).filter((x): x is Psbt => !!x)); say("Menggabungkan tanda tangan sebagian dari semua salinan.", true); },
    finalize: () => { const c = parsePsbt(serializePsbt(combined!)); finalizeInput(c, 0); finalized = c; say("Witness akhir dibuat.", true); },
  };
  const setTamper = (on: boolean) => {
    tampered = on;
    for (const d of [base, combined, ...Object.values(signerCopy)]) if (d) d.tx.outputs[0].value = tampered ? 89999n : 90000n;
  };
  // Verifikasi ECDSA (bigint murni) itu mahal dan dipanggil tabel Materi maupun snapshot visual: simpan hasilnya.
  // Kuncinya cukup tanda tangan + kunci publik + nilai output (satu-satunya bagian transaksi yang bisa diubah di sini);
  // skrip atau kunci lain menghasilkan tanda tangan deterministik yang berbeda.
  const vcache = new Map<string, boolean>();
  const verifySig = (doc: Psbt, s: { pubkey: Uint8Array; sig: Uint8Array }) => {
    const k = `${doc.tx.outputs[0].value}|${bytesToHex(s.pubkey)}|${bytesToHex(s.sig)}`;
    let v = vcache.get(k);
    if (v === undefined) { v = verifyPartialSig(doc, 0, s); vcache.set(k, v); }
    return v;
  };
  const guarded = (fn: () => void) => { try { fn(); } catch (e) { say((e as Error).message, false); } };

  const runCommand = (c: MsCommand) => {
    guarded(() => {
      if (c.kind === "m") { if ([1, 2, 3].includes(c.m) && c.m !== m) { m = c.m; reset(); } }
      else if (c.kind === "creator") roles.creator();
      else if (c.kind === "updater") { if (can.updater()) roles.updater(); }
      else if (c.kind === "sign") { if (can.sign(c.who)) roles.sign(c.who); }
      else if (c.kind === "combine") { if (can.combine()) roles.combine(); }
      else if (c.kind === "finalize") { if (can.finalize()) roles.finalize(); }
      else if (c.kind === "reset") reset();
      else if (c.kind === "tamper") { if (base || combined) setTamper(c.on); }
      else if (c.kind === "quick") {
        roles.creator(); roles.updater();
        for (const w of QUICK.slice(0, m)) roles.sign(w);
        roles.combine(); roles.finalize();
        say(`Coba cepat: ${QUICK.slice(0, m).join(" dan ")} menandatangani salinan masing-masing, lalu digabung dan difinalisasi.`, true);
      }
    });
    draw();
  };
  handleMsCommands(runCommand);

  const publish = (script: Uint8Array) => {
    const pubs = pubKeys;
    const keys = parseMultisig(script)!.keys.map((k) => bytesToHex(k));
    const doc = combined ?? base;
    const combinedSigs = combined ? partialSigs(combined.inputs[0]) : [];
    const signers: MsSignerPublic[] = WHO.map((w, i) => {
      const pk = bytesToHex(pubs[i]);
      const copy = signerCopy[w];
      const own = copy ? partialSigs(copy.inputs[0]).find((s) => bytesToHex(s.pubkey) === pk) : undefined;
      const inC = combinedSigs.find((s) => bytesToHex(s.pubkey) === pk);
      return {
        who: w, pubkey: pk, glyph: bytesToHex(sha256Of(pubs[i])), scriptIndex: keys.indexOf(pk), signed: !!copy,
        sigValid: inC && doc ? verifySig(doc, inC) : own && copy ? verifySig(copy, own) : null, inCombined: !!inC,
      };
    });
    let final: MsPublic["final"] = null;
    if (finalized) {
      const x = extractTx(finalized);
      const sz = sizes(x.tx);
      const wit = x.tx.inputs[0].witness;
      const used = wit.slice(1, -1)
        .map((sig) => combinedSigs.find((s) => bytesToHex(s.sig) === bytesToHex(sig)))
        .map((s) => (s ? WHO[pubs.findIndex((p) => bytesToHex(p) === bytesToHex(s.pubkey))] : undefined))
        .filter((w): w is Who => !!w);
      final = { txid: x.txid, vsize: sz.vsize, weight: sz.weight, witnessItems: wit.length, sigsUsed: used };
    }
    const snap: MsPublic = {
      m, signers, stage: finalized ? "final" : combined ? "digabung" : updated() ? "diperbarui" : base ? "dibuat" : "kosong", tampered,
      address: p2wshAddress(script, "tb"), scriptAsm: disasm(script), scriptBytes: script.length, final, p2trKeyPathVsize: keyPathVsize, message: msg,
    };
    assertPublicVault(snap, privs.map((d) => d.toString(16).padStart(64, "0")));
    publishMs(snap);
  };

  const draw = () => {
    const script = ws();
    const parsed = parseMultisig(script)!;
    const who = (pub: Uint8Array) => WHO[pubKeys.findIndex((k) => bytesToHex(k) === bytesToHex(pub))];
    const doc = finalized ?? combined ?? base;
    const btn = (label: string, fn: () => void, enabled = true, ghost = true) => {
      const b = h("button", { type: "button", class: ghost ? "ghost" : "", ...(enabled ? {} : { disabled: true }) }, label);
      b.addEventListener("click", () => { guarded(fn); draw(); });
      return b;
    };
    const mSel = h("select", { id: "ms-m", "aria-label": "Ambang m" }, ...[1, 2, 3].map((v) => h("option", { value: String(v), ...(v === m ? { selected: true } : {}) }, `${v}-dari-3`))) as HTMLSelectElement;
    mSel.addEventListener("change", () => { m = Number(mSel.value); reset(); draw(); });

    const sigsOnDoc = doc ? partialSigs(doc.inputs[0]) : [];
    const decoded = doc
      ? h("table", { class: "kv" }, h("tbody", {},
          h("tr", {}, h("th", {}, "Input"), h("td", {}, doc.inputs[0].some((e) => e.key[0] === IN.WITNESS_UTXO) ? `${decodeWitnessUtxo(doc.inputs[0].find((e) => e.key[0] === IN.WITNESS_UTXO)!.value).value} sat (UTXO tiruan, bukan dana nyata)` : "belum diisi")),
          h("tr", {}, h("th", {}, "Output"), h("td", {}, `${doc.tx.outputs[0].value} sat`)),
          h("tr", {}, h("th", {}, "Fee"), h("td", {}, doc.inputs[0].some((e) => e.key[0] === IN.WITNESS_UTXO) ? `${decodeWitnessUtxo(doc.inputs[0].find((e) => e.key[0] === IN.WITNESS_UTXO)!.value).value - doc.tx.outputs[0].value} sat` : "-")),
          h("tr", {}, h("th", {}, "Tanda tangan sebagian"), h("td", {}, sigsOnDoc.length ? sigsOnDoc.map((s) => `${who(s.pubkey)} ${verifySig(doc, s) ? "✔" : "✘"}`).join(" · ") : "belum ada")),
          h("tr", {}, h("th", {}, "Final"), h("td", {}, doc.inputs[0].some((e) => e.key[0] === IN.FINAL_SCRIPTWITNESS) ? "ya" : "belum"))))
      : null;

    const result = finalized ? (() => { const x = extractTx(finalized); const sz = sizes(x.tx); return h("div", {},
      h("p", { class: "result ok" }, `Transaksi lengkap siap (BELUM disiarkan). txid ${short(x.txid, 8)} · ${sz.total} byte · ${sz.vsize} vbyte`),
      h("p", { class: "note" }, `Witness: ${x.tx.inputs[0].witness.length} item: kosong, ${m} tanda tangan, witnessScript. Item kosong wajib karena bug off-by-one OP_CHECKMULTISIG.`),
      behind("raw transaction (hex)", hex(x.hex)),
      h("p", { class: "note" }, "Modul 3 membahas cara memeriksa dan menyiarkan transaksi ke jaringan uji dengan konfirmasi eksplisit Anda. Di sini tidak ada broadcast.")); })() : null;

    const tamper = h("label", { class: "check" }, h("input", { type: "checkbox", id: "ms-tamper", ...(tampered ? { checked: true } : {}), ...(combined || base ? {} : { disabled: true }) }), h("span", {}, "Eksperimen: ubah jumlah output setelah ditandatangani"));
    (tamper.querySelector("input") as HTMLInputElement).addEventListener("change", (e) => { setTamper((e.target as HTMLInputElement).checked); draw(); });

    fill(holder,
      h("div", { class: "row" }, h("label", { for: "ms-m" }, "Skema", mSel), btn("Kunci baru", () => { privs = WHO.map(randKey); pubKeys = privs.map(pubOf); reset(); })),
      h("table", { class: "grid" }, h("thead", {}, h("tr", {}, ...["Penanda tangan", "Kunci publik (urutan skrip BIP67)"].map((x) => h("th", {}, x)))), h("tbody", {}, ...parsed.keys.map((k) => h("tr", {}, h("td", {}, who(k)), h("td", {}, h("code", {}, short(bytesToHex(k), 12))))))),
      h("p", {}, "Alamat P2WSH: ", h("b", {}, p2wshAddress(script, "tb"))),
      behind("witnessScript", h("p", { class: "note" }, "Skrip (disassembly):"), hex(disasm(script)), h("p", { class: "note" }, "Hex:"), hex(bytesToHex(script)), h("p", { class: "note" }, "Alamat = Bech32(“tb”, v0, SHA-256(witnessScript)): program 32 byte, sehingga alamat lebih panjang (62 karakter) daripada P2WPKH (42).")),
      h("h3", {}, "Alur PSBT"),
      h("div", { class: "row" },
        btn("1. Creator", roles.creator, true, false),
        btn("2. Updater", roles.updater, can.updater()),
        ...WHO.map((w) => btn(`3. ${w} menandatangani`, () => roles.sign(w), can.sign(w))),
        btn("4. Combiner", roles.combine, can.combine()),
        btn("5. Finalizer", roles.finalize, can.finalize()),
        btn("6. Extractor", () => { extractTx(finalized!); say("Transaksi diekstrak (lihat di bawah).", true); }, !!finalized),
        btn("Reset", () => reset())),
      msg ? h("p", { class: msg.ok ? "result ok" : "result bad", role: "status" }, msg.text) : null,
      tamper,
      decoded,
      doc ? h("div", {}, h("p", { class: "note" }, "PSBT (base64) saat ini:"), hex(toBase64(serializePsbt(doc)))) : null,
      result);
    publish(script);
  };
  draw();
  return h("div", { class: "widget", role: "group", "aria-label": "Multisig P2WSH dan PSBT" },
    h("p", { class: "banner-inline" }, "Tiga penanda tangan tiruan dengan kunci acak di memori tab. UTXO pendanaan adalah data tiruan. Tidak ada jaringan dan tidak ada broadcast."), holder);
}


// ---------- Schnorr BIP340 ----------
export function schnorrWidget(): HTMLElement {
  let sk = rnd32();
  const msg = h("input", { type: "text", id: "sc-msg", value: "tanda tangan Schnorr untuk Taproot", autocomplete: "off" }) as HTMLInputElement;
  const tamper = h("select", { id: "sc-tamper" }, h("option", { value: "none" }, "Verifikasi apa adanya"), h("option", { value: "msg" }, "Ubah pesan"), h("option", { value: "sig" }, "Ubah 1 bit tanda tangan"), h("option", { value: "key" }, "Kunci publik orang lain")) as HTMLSelectElement;
  const out = h("div", { "aria-live": "polite" });
  const draw = () => {
    const m = noHash(msg.value);
    const pk = schnorrPubkey(sk);
    const tr = schnorrSignTrace(m, sk, new Uint8Array(32));
    const ecdsaH = m;
    const d = fromBytes(sk);
    const t = signWithNonce(d, fromBytes(ecdsaH), rfc6979(d, ecdsaH));
    const der = derEncode(t.r, t.s);
    let vm = m;
    let vs = tr.signature;
    let vk = pk;
    if (tamper.value === "msg") vm = noHash(msg.value + "!");
    if (tamper.value === "sig") { vs = Uint8Array.from(tr.signature); vs[40] ^= 1; }
    if (tamper.value === "key") vk = schnorrPubkey(rnd32());
    const v = schnorrVerifyTrace(vs, vm, vk);
    const nb = schnorr.verify(tr.signature, m, pk);
    const newKey = h("button", { type: "button", class: "ghost" }, "Kunci baru");
    newKey.addEventListener("click", () => { sk = rnd32(); draw(); });
    fill(out,
      h("div", { class: "row" }, newKey),
      h("ol", { class: "steps" },
        step("1. Kunci publik x-only", "P = d·G; hanya koordinat x (32 byte) yang dipakai. Jika y ganjil, d diganti n − d agar y genap.", hex(bytesToHex(pk))),
        step("2. Nonce deterministik", "k = TaggedHash(“BIP0340/nonce”, d ⊕ H(aux) ‖ P ‖ m); R = k·G (dipaksa y genap).", hex(`R.x = ${bytesToHex(tr.R)}`)),
        step("3. Tantangan e", "e = TaggedHash(“BIP0340/challenge”, R.x ‖ P ‖ m) mod n. Tidak ada invers modular, tidak ada nilai x(R) mod n.", hex(`e = ${tr.e.toString(16).padStart(64, "0")}`)),
        step("4. s", "s = k + e·d mod n. Tanda tangan = R.x ‖ s (64 byte).", hex(bytesToHex(tr.signature)))),
      h("h3", {}, "Verifikasi"),
      h("label", { for: "sc-tamper" }, "Skenario", tamper),
      h("p", { class: "note" }, "Cek: R = s·G − e·P harus punya y genap dan x = r. Persamaan linear ini yang memungkinkan agregasi kunci (MuSig) dan verifikasi batch."),
      h("p", { class: v.ok ? "result ok" : "result bad" }, v.ok ? "✔ Tanda tangan VALID." : `✘ TIDAK valid: ${v.reason}`),
      tamper.value === "none" ? h("p", { class: nb ? "result ok" : "result bad" }, nb ? "✔ Pustaka @noble/curves juga menerimanya." : "✘ Ditolak pustaka (bug!).") : null,
      h("table", { class: "kv" }, h("tbody", {},
        h("tr", {}, h("th", {}, "Ukuran Schnorr"), h("td", {}, "64 byte tetap")),
        h("tr", {}, h("th", {}, "Ukuran ECDSA (DER)"), h("td", {}, `${der.length} byte (bervariasi 70–72) + 1 byte sighash`)))),
    );
  };
  for (const c of [msg, tamper]) c.addEventListener("input", draw);
  draw();
  return h("div", { class: "widget", role: "group", "aria-label": "Tanda tangan Schnorr BIP340" },
    h("p", { class: "banner-inline" }, "Kunci demo ini hanya ada di memori tab dan hanya untuk latihan."),
    h("label", { for: "sc-msg" }, "Pesan (di-hash SHA-256 menjadi 32 byte)", msg), out);
}
const noHash = (t: string): Uint8Array => sha256(new TextEncoder().encode(t));

// ---------- Taproot ----------
export function taprootWidget(): HTMLElement {
  let internalSk = rnd32();
  let skA = rnd32();
  let skB = rnd32();
  let withTree = true;
  const out = h("div", { "aria-live": "polite" });
  const draw = () => {
    const internal = schnorrPubkey(internalSk);
    const xA = schnorrPubkey(skA);
    const xB = schnorrPubkey(skB);
    const leafA = { script: concatBytes(Uint8Array.of(0x20), xA, Uint8Array.of(0xac)), leafVersion: 0xc0 };
    const leafB = { script: concatBytes(Uint8Array.of(0x20), xB, Uint8Array.of(0xac)), leafVersion: 0xc0 };
    const tree: TapTree = [leafA, leafB];
    const info = tapTreeInfo(tree);
    const root = withTree ? info.root : undefined;
    const tw = tapTweakPubkey(internal, root);
    const addr = encodeSegwitAddress("tb", 1, tw.outputKey);
    const noTree = encodeSegwitAddress("tb", 1, tapTweakPubkey(internal).outputKey);
    const m = noHash("belanjakan output Taproot ini");
    const keySig = schnorrSignTrace(m, tapTweakSecret(internalSk, root), new Uint8Array(32)).signature;
    const keyOk = schnorrVerifyTrace(keySig, m, tw.outputKey).ok;
    const cbA = controlBlock(leafA, internal, tw.parity, info.leaves[0].path);
    const scriptSigA = schnorrSignTrace(m, skA, new Uint8Array(32)).signature;
    const scriptOk = withTree && verifyControlBlock(leafA.script, cbA, tw.outputKey) && schnorrVerifyTrace(scriptSigA, m, xA).ok;
    const toggle = h("label", { class: "check" }, h("input", { type: "checkbox", id: "tp-tree", ...(withTree ? { checked: true } : {}) }), h("span", {}, "Sertakan pohon skrip (dua daun). Matikan = output hanya-kunci (BIP86)"));
    (toggle.querySelector("input") as HTMLInputElement).addEventListener("change", (e) => { withTree = (e.target as HTMLInputElement).checked; draw(); });
    const newKeys = h("button", { type: "button", class: "ghost" }, "Kunci baru");
    newKeys.addEventListener("click", () => { internalSk = rnd32(); skA = rnd32(); skB = rnd32(); draw(); });
    fill(out,
      h("div", { class: "row" }, newKeys), toggle,
      h("ol", { class: "steps" },
        step("1. Kunci internal P", "Kunci x-only yang bisa membelanjakan langsung (jalur kunci).", hex(bytesToHex(internal))),
        withTree ? step("2. Pohon skrip (MAST)", "Dua daun: “‹xA› OP_CHECKSIG” dan “‹xB› OP_CHECKSIG”. TapLeaf = TaggedHash(“TapLeaf”, versi ‖ panjang ‖ skrip); cabang diurutkan lalu di-hash dengan “TapBranch”.", hex(`daun A ${short(bytesToHex(tapLeafHash(leafA)), 10)}`), hex(`daun B ${short(bytesToHex(tapLeafHash(leafB)), 10)}`), hex(`Merkle root ${bytesToHex(info.root)}`)) : step("2. Tanpa pohon skrip", "Tweak hanya memakai P (BIP86): tidak ada jalur skrip tersembunyi.", null),
        step("3. Tweak dan kunci output", "t = TaggedHash(“TapTweak”, P ‖ merkleRoot); Q = P + t·G. Q (x-only) ada di scriptPubKey.", hex(`t = ${bytesToHex(tw.tweak)}`), hex(`Q = ${bytesToHex(tw.outputKey)} (paritas ${tw.parity})`)),
        step("4. Alamat", "Bech32m, witness v1, prefiks tb1p di jaringan uji.", h("p", { class: "address" }, h("b", {}, addr)), withTree ? h("p", { class: "note" }, `Alamat hanya-kunci dari kunci internal yang sama: ${short(noTree, 14)} (berbeda karena tidak ada komitmen ke pohon).`) : null)),
      h("h3", {}, "Dua cara membelanjakan"),
      h("table", { class: "grid" }, h("thead", {}, h("tr", {}, ...["Jalur", "Witness", "Terungkap ke jaringan", "Valid"].map((x) => h("th", {}, x)))), h("tbody", {},
        h("tr", {}, h("td", {}, "Jalur kunci"), h("td", {}, "1 item: tanda tangan 64 byte (kunci privat terkoreksi)"), h("td", {}, "tidak ada skrip; tampak seperti pembayaran biasa"), h("td", {}, keyOk ? "✔" : "✘")),
        withTree ? h("tr", {}, h("td", {}, "Jalur skrip (daun A)"), h("td", {}, `3 item: tanda tangan 64 B + skrip ${leafA.script.length} B + control block ${cbA.length} B`), h("td", {}, "hanya daun A; daun B tetap rahasia"), h("td", {}, scriptOk ? "✔" : "✘")) : null)),
      withTree ? behind("control block daun A", hex(bytesToHex(cbA)), h("p", { class: "note" }, "= (versi daun | paritas Q) ‖ kunci internal ‖ hash saudara. Verifikator menghitung ulang akar dari skrip + jalur lalu memeriksa bahwa P + t·G sama dengan Q.")) : null,
      h("p", { class: "note" }, "Manfaat privasi: kontrak rumit (multisig, timelock) yang di-cooperate-spend lewat jalur kunci tampak identik dengan pembayaran satu tanda tangan."));
    const snap: TapPublic = {
      withTree, internal: bytesToHex(internal), keyA: bytesToHex(xA), keyB: bytesToHex(xB),
      leafA: bytesToHex(tapLeafHash(leafA)), leafB: bytesToHex(tapLeafHash(leafB)), root: root ? bytesToHex(root) : null,
      tweak: bytesToHex(tw.tweak), outputKey: bytesToHex(tw.outputKey), parity: tw.parity, address: addr,
      glyphP: bytesToHex(sha256Of(internal)), glyphQ: bytesToHex(sha256Of(tw.outputKey)),
      keyPathOk: keyOk, scriptPathOk: withTree ? scriptOk : null, controlBlockBytes: withTree ? cbA.length : null, leafScriptBytes: leafA.script.length,
    };
    assertPublicVault(snap, [internalSk, skA, skB, tapTweakSecret(internalSk, root)].map(bytesToHex));
    publishTap(snap);
  };
  handleTapCommands((c) => { if (c.kind === "tree" && c.on !== withTree) { withTree = c.on; draw(); } });
  draw();
  return h("div", { class: "widget", role: "group", "aria-label": "Output Taproot" },
    h("p", { class: "banner-inline" }, "Kunci acak di memori tab, jaringan uji, tanpa dana."), out);
}

// ---------- Deskriptor ----------
export function descriptorWidget(): HTMLElement {
  const ta = h("textarea", { id: "ds-in", rows: "4", autocomplete: "off", spellcheck: false, placeholder: "wpkh([fp/84h/1h/0h]tpub…/0/*)#checksum" }) as HTMLTextAreaElement;
  const out = h("div", { "aria-live": "polite" });
  const seed = mnemonicToSeed(entropyToMnemonic(new Uint8Array(16)).mnemonic).seed; // mnemonic uji PUBLIK
  const master = masterFromSeed(seed);
  const fp = bytesToHex(fingerprintOf(neuter(master).pub));
  const acct = (p: number) => serializePublic(neuter(derivePath(master, `m/${p}'/1'/0'`)), "tpub");
  const origin = (p: number) => `[${fp}/${p}h/1h/0h]`;

  const analyze = () => {
    const t = ta.value.trim();
    if (!t) { fill(out); return; }
    const cs = checkChecksum(t);
    try {
      const d = parseDescriptor(t);
      const idx = d.ranged ? [0, 1, 2] : [0];
      const rows = idx.map((i) => deriveOutput(d, i));
      const add = h("button", { type: "button", class: "ghost" }, "Tambahkan/perbarui checksum");
      add.addEventListener("click", () => { ta.value = addChecksum(d.body); analyze(); });
      fill(out,
        h("p", { class: cs.status === "valid" ? "result ok" : "result" }, cs.status === "valid" ? `Checksum valid. Bentuk: ${d.kind}${d.threshold ? `, ambang ${d.threshold}` : ""}${d.ranged ? ", berentang (/*)" : ""}.` : `Tanpa checksum (opsional untuk dibaca, wajib dianjurkan untuk impor). Checksum seharusnya #${cs.expected}.`),
        cs.status === "valid" ? null : add,
        h("div", { class: "table-scroll" }, h("table", { class: "grid" }, h("thead", {}, h("tr", {}, ...["i", "Alamat testnet", "scriptPubKey"].map((x) => h("th", {}, x)))), h("tbody", {}, ...rows.map((r) => h("tr", {}, h("td", {}, String(r.index)), h("td", {}, hex(r.address)), h("td", {}, h("code", { title: r.scriptPubKey }, short(r.scriptPubKey, 12)))))))),
        h("p", { class: "note" }, rows[0].note),
        rows[0].witnessScript ? behind("witnessScript (indeks 0)", hex(disasm(hexToBytes(rows[0].witnessScript)))) : null,
        d.keys.some((k) => k.origin) ? h("p", { class: "note" }, `Origin kunci: ${d.keys.filter((k) => k.origin).map((k) => `[${k.origin!.fingerprint}${k.origin!.path}]`).join(" ")} — memberi tahu penanda tangan kunci mana yang dipakai tanpa membuka xpub induk.`) : null,
      );
    } catch (e) { fill(out, h("p", { class: "result bad" }, (e as Error).message)); }
  };
  ta.addEventListener("input", analyze);
  const set = (v: string) => () => { ta.value = v; analyze(); };
  const multiKeys = [randKey(), randKey(), randKey()].map((d) => bytesToHex(pubOf(d)));
  const samples: [string, string][] = [
    ["wpkh (BIP84)", addChecksum(`wpkh(${origin(84)}${acct(84)}/0/*)`)],
    ["sh(wpkh) (BIP49)", addChecksum(`sh(wpkh(${origin(49)}${acct(49)}/0/*))`)],
    ["pkh (BIP44)", addChecksum(`pkh(${origin(44)}${acct(44)}/0/*)`)],
    ["tr (BIP86)", addChecksum(`tr(${origin(86)}${acct(86)}/0/*)`)],
    ["wsh(sortedmulti 2-of-3)", addChecksum(`wsh(sortedmulti(2,${multiKeys.join(",")}))`)],
    ["Rusak: checksum salah", `wpkh(${acct(84)}/0/*)#qqqqqqqq`],
    ["Ditolak: kunci privat", "wpkh(tprv8fSjiqEQ8YG7Ro7gw2ScwcvweYuuWi1ZzGUtrPz918HvDtBzL5s2voFTrN4y3yUwj5cYD54pLhxk6NKCzHUjcka3zbKjbTEcsuAnkzbjhkL/0/*)"],
    ["Ditolak: hardened dari xpub", `wpkh(${acct(84)}/0'/*)`],
  ];
  const chips = samples.map(([n, v]) => { const b = h("button", { type: "button", class: "ghost" }, n); b.addEventListener("click", set(v)); return b; });
  return h("div", { class: "widget", role: "group", "aria-label": "Penganalisis output descriptor" },
    h("p", { class: "banner-inline" }, "Contoh memakai mnemonic uji PUBLIK dan kunci acak di memori tab, jaringan uji. Kunci privat dan kunci mainnet ditolak."),
    h("label", { for: "ds-in" }, "Output descriptor", ta), h("div", { class: "row" }, ...chips), out);
}
