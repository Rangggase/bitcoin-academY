// Perhitungan kriptografi widget Materi yang dijalankan di Web Worker (core/cryptoWorker) lewat core/cryptoAsync.
// Fungsi di sini murni: tanpa DOM, tanpa jaringan, tanpa penyimpanan, dan hanya mengembalikan data polos yang bisa
// disalin antar-thread (bigint, Uint8Array, string, angka, objek/array biasa). Kunci demo dibuat dan dipakai di memori tab
// ini saja (halaman dan Worker berasal dari asal yang sama); tidak ada yang dikirim keluar atau disimpan.
// Alasan (bagian 20 tahap 5): perkalian titik secp256k1 pertama di halaman membangun tabel prakomputasi noble (31–80 ms di
// CPU 4×) dan setiap tanda tangan/verifikasi memakan beberapa milidetik; di Worker semua itu tidak menahan halaman.
import { schnorr, secp256k1 } from "@noble/curves/secp256k1.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, concatBytes, hexToBytes, randomBytes } from "@noble/hashes/utils.js";
import { hash160, p2wpkh } from "./address";
import { derivePath, masterFromSeed, pubKey } from "./bip32";
import { PUBLIC_TEST_SEED_HEX, entropyToMnemonic, mnemonicToSeed } from "./bip39";
import { addChecksum, checkChecksum, deriveOutput, parseDescriptor } from "./descriptor";
import {
  type Pt, SECP256K1, derEncode, fromBytes, messageHash, pointToCompressed, pubFromPriv, recoverKeyFromNonceReuse, rfc6979, scalarMul,
  signWithNonce, toBytes32, verifySignature,
} from "./ec";
import { encodeSegwitAddress } from "./encoding";
import { fingerprintOf, neuter, serializePublic } from "./extkeys";
import { type Rule, type TxFacts, checkReplacement, cpfpChildFee, minReplacementFee, packageRate, signalsRbf } from "./rbfcpfp";
import { type TapTree, controlBlock, schnorrPubkey, schnorrSignTrace, schnorrVerifyTrace, tapLeafHash, tapTreeInfo, tapTweakPubkey, tapTweakSecret, verifyControlBlock } from "./schnorr";
import { type LabResult, runSighashLabFresh } from "./sighashlab";
import { type BuildResult, type SpendCoin, BuildError, addressToScript, buildPayment, verifyInputs } from "./txbuild";
import { p2wpkhScript } from "./tx";

const noHash = (t: string): Uint8Array => sha256(new TextEncoder().encode(t));
const randKey = (): bigint => fromBytes(secp256k1.utils.randomSecretKey());

// ---------- M2 Mahir: kurva, ECDSA, nonce, passphrase ----------
export interface CurveRun { point: { x: bigint; y: bigint }; steps: { bit: number; op: string; accX: bigint | null }[]; ms: number; mine: string; ref: string }
/** Q = k·G dengan double-and-add belajar (jejak langkah) + pembanding pustaka noble. k sudah divalidasi 1 … n−1. */
export function curveRun(k: bigint): CurveRun {
  const t0 = performance.now();
  const { point, steps } = scalarMul(SECP256K1, k, SECP256K1.g);
  const ms = performance.now() - t0;
  return {
    point: point!, ms, mine: bytesToHex(pointToCompressed(point!)), ref: bytesToHex(secp256k1.getPublicKey(toBytes32(k), true)),
    steps: steps.map((s) => ({ bit: s.bit, op: s.op, accX: s.acc ? s.acc.x : null })),
  };
}

export interface EcdsaInput { d: bigint; msg: string; mode: "rfc" | "manual"; k?: bigint; tamper: "none" | "msg" | "s" | "key" }
export interface EcdsaRun {
  z: bigint; k: bigint; R: { x: bigint; y: bigint }; r: bigint; s: bigint; lowSApplied: boolean; der: string;
  v: { ok: boolean; reason?: string; w?: bigint; u1?: bigint; u2?: bigint; point?: Pt }; noble: boolean;
}
export function ecdsaRun(i: EcdsaInput): EcdsaRun {
  const h32 = messageHash(i.msg);
  const z = fromBytes(h32);
  const k = i.mode === "rfc" ? rfc6979(i.d, h32) : (i.k ?? 1n);
  const t = signWithNonce(i.d, z, k);
  const Q = pubFromPriv(i.d)!;
  const der = derEncode(t.r, t.s);
  let vz = z;
  let vs = t.s;
  let vQ: Pt = Q;
  if (i.tamper === "msg") vz = fromBytes(messageHash(i.msg + "!"));
  if (i.tamper === "s") vs = t.s ^ 1n;
  if (i.tamper === "key") vQ = pubFromPriv(i.d + 1n);
  const v = verifySignature(vQ, vz, t.r, vs);
  const noble = secp256k1.verify(der, h32, pointToCompressed(Q), { prehash: false, format: "der" });
  return { z, k, R: t.R!, r: t.r, s: t.s, lowSApplied: t.lowSApplied, der: bytesToHex(der), v, noble };
}

export interface NonceRun { a: { r: bigint; s: bigint }; b: { r: bigint; s: bigint }; rec: { k: bigint; same: boolean } | null }
/** Dua tanda tangan (nonce sama atau RFC 6979) dan upaya pemulihan kunci. Kunci yang dipulihkan TIDAK dikembalikan. */
export function nonceRun(d: bigint, m1: string, m2: string, mode: "reuse" | "rfc"): NonceRun {
  const h1 = messageHash(m1);
  const h2 = messageHash(m2);
  const z1 = fromBytes(h1);
  const z2 = fromBytes(h2);
  const kFixed = 0x1c0ffee5eedn;
  const a = signWithNonce(d, z1, mode === "reuse" ? kFixed : rfc6979(d, h1));
  const b = signWithNonce(d, z2, mode === "reuse" ? kFixed : rfc6979(d, h2));
  const rec = z1 === z2 ? null : recoverKeyFromNonceReuse(pubFromPriv(d)!, a.r, z1, a.s, z2, b.s);
  return { a: { r: a.r, s: a.s }, b: { r: b.r, s: b.s }, rec: rec ? { k: rec.k, same: rec.d === d } : null };
}

const EXAMPLE_MNEMONIC = entropyToMnemonic(new Uint8Array(16)).mnemonic; // "abandon … about": mnemonic uji PUBLIK
/** Seed BIP39 mnemonic uji publik + passphrase, dan alamat m/84'/1'/0'/0/0 jaringan uji. */
export function passphraseRow(passphrase: string): { seedHex: string; addr: string } {
  const { seed } = mnemonicToSeed(EXAMPLE_MNEMONIC, passphrase);
  const node = derivePath(masterFromSeed(seed), "m/84'/1'/0'/0/0");
  return { seedHex: bytesToHex(seed), addr: p2wpkh(pubKey(node.key), "tb").address };
}

// ---------- M2 Expert: Schnorr, Taproot, deskriptor, kunci multisig ----------
export interface SchnorrRun { pk: string; R: string; e: bigint; signature: string; v: { ok: boolean; reason?: string }; nb: boolean; derLen: number }
export function schnorrRun(sk: Uint8Array, msg: string, tamper: "none" | "msg" | "sig" | "key"): SchnorrRun {
  const m = noHash(msg);
  const pk = schnorrPubkey(sk);
  const tr = schnorrSignTrace(m, sk, new Uint8Array(32));
  const d = fromBytes(sk);
  const t = signWithNonce(d, fromBytes(m), rfc6979(d, m));
  let vm = m;
  let vs = tr.signature;
  let vk = pk;
  if (tamper === "msg") vm = noHash(msg + "!");
  if (tamper === "sig") { vs = Uint8Array.from(tr.signature); vs[40] ^= 1; }
  if (tamper === "key") vk = schnorrPubkey(secp256k1.utils.randomSecretKey());
  const v = schnorrVerifyTrace(vs, vm, vk);
  return { pk: bytesToHex(pk), R: bytesToHex(tr.R), e: tr.e, signature: bytesToHex(tr.signature), v: { ok: v.ok, reason: v.reason }, nb: schnorr.verify(tr.signature, m, pk), derLen: derEncode(t.r, t.s).length };
}

export interface TapRun {
  internal: string; xA: string; xB: string; leafA: string; leafB: string; leafAScriptBytes: number; root: string | null; treeRoot: string;
  tweak: string; outputKey: string; parity: number; addr: string; noTree: string; keyOk: boolean; scriptOk: boolean; cbA: string;
  glyphP: string; glyphQ: string; tweakedSecret: string;
}
export function taprootRun(internalSk: Uint8Array, skA: Uint8Array, skB: Uint8Array, withTree: boolean): TapRun {
  const internal = schnorrPubkey(internalSk);
  const xA = schnorrPubkey(skA);
  const xB = schnorrPubkey(skB);
  const leafA = { script: concatBytes(Uint8Array.of(0x20), xA, Uint8Array.of(0xac)), leafVersion: 0xc0 };
  const leafB = { script: concatBytes(Uint8Array.of(0x20), xB, Uint8Array.of(0xac)), leafVersion: 0xc0 };
  const tree: TapTree = [leafA, leafB];
  const info = tapTreeInfo(tree);
  const root = withTree ? info.root : undefined;
  const tw = tapTweakPubkey(internal, root);
  const m = noHash("belanjakan output Taproot ini");
  const tweakedSecret = tapTweakSecret(internalSk, root);
  const keySig = schnorrSignTrace(m, tweakedSecret, new Uint8Array(32)).signature;
  const keyOk = schnorrVerifyTrace(keySig, m, tw.outputKey).ok;
  const cbA = controlBlock(leafA, internal, tw.parity, info.leaves[0].path);
  const scriptSigA = schnorrSignTrace(m, skA, new Uint8Array(32)).signature;
  const scriptOk = withTree && verifyControlBlock(leafA.script, cbA, tw.outputKey) && schnorrVerifyTrace(scriptSigA, m, xA).ok;
  return {
    internal: bytesToHex(internal), xA: bytesToHex(xA), xB: bytesToHex(xB), leafA: bytesToHex(tapLeafHash(leafA)), leafB: bytesToHex(tapLeafHash(leafB)),
    leafAScriptBytes: leafA.script.length, root: root ? bytesToHex(root) : null, treeRoot: bytesToHex(info.root),
    tweak: bytesToHex(tw.tweak), outputKey: bytesToHex(tw.outputKey), parity: tw.parity,
    addr: encodeSegwitAddress("tb", 1, tw.outputKey), noTree: encodeSegwitAddress("tb", 1, tapTweakPubkey(internal).outputKey),
    keyOk, scriptOk, cbA: bytesToHex(cbA), glyphP: bytesToHex(sha256(internal)), glyphQ: bytesToHex(sha256(tw.outputKey)), tweakedSecret: bytesToHex(tweakedSecret),
  };
}

/** Contoh deskriptor: xpub akun dari seed uji PUBLIK (BIP44/49/84/86) dan 3 kunci acak untuk sortedmulti. */
export function descriptorSamples(): [string, string][] {
  const master = masterFromSeed(hexToBytes(PUBLIC_TEST_SEED_HEX));
  const fp = bytesToHex(fingerprintOf(neuter(master).pub));
  const acct = (p: number) => serializePublic(neuter(derivePath(master, `m/${p}'/1'/0'`)), "tpub");
  const origin = (p: number) => `[${fp}/${p}h/1h/0h]`;
  const multiKeys = [randKey(), randKey(), randKey()].map((d) => bytesToHex(pointToCompressed(pubFromPriv(d)!)));
  const a84 = acct(84);
  return [
    ["wpkh (BIP84)", addChecksum(`wpkh(${origin(84)}${a84}/0/*)`)],
    ["sh(wpkh) (BIP49)", addChecksum(`sh(wpkh(${origin(49)}${acct(49)}/0/*))`)],
    ["pkh (BIP44)", addChecksum(`pkh(${origin(44)}${acct(44)}/0/*)`)],
    ["tr (BIP86)", addChecksum(`tr(${origin(86)}${acct(86)}/0/*)`)],
    ["wsh(sortedmulti 2-of-3)", addChecksum(`wsh(sortedmulti(2,${multiKeys.join(",")}))`)],
    ["Rusak: checksum salah", `wpkh(${a84}/0/*)#qqqqqqqq`],
    ["Ditolak: kunci privat", "wpkh(tprv8fSjiqEQ8YG7Ro7gw2ScwcvweYuuWi1ZzGUtrPz918HvDtBzL5s2voFTrN4y3yUwj5cYD54pLhxk6NKCzHUjcka3zbKjbTEcsuAnkzbjhkL/0/*)"],
    ["Ditolak: hardened dari xpub", `wpkh(${a84}/0'/*)`],
  ];
}

export interface DescriptorRun {
  cs: { status: string; expected?: string };
  ok: { kind: string; threshold?: number; ranged: boolean; body: string; origins: string[]; rows: { index: number; address: string; scriptPubKey: string; witnessScript?: string; note: string }[] } | null;
  error?: string;
}
/** Analisis deskriptor: checksum, bentuk, dan alamat indeks 0–2. Galat parse dikembalikan sebagai teks. */
export function descriptorRun(text: string): DescriptorRun {
  const cs = checkChecksum(text);
  const csOut = { status: cs.status, expected: cs.expected };
  try {
    const d = parseDescriptor(text);
    const rows = (d.ranged ? [0, 1, 2] : [0]).map((i) => deriveOutput(d, i)).map((r) => ({ index: r.index, address: r.address, scriptPubKey: r.scriptPubKey, witnessScript: r.witnessScript, note: r.note }));
    return { cs: csOut, ok: { kind: d.kind, threshold: d.threshold, ranged: d.ranged, body: d.body, origins: d.keys.filter((k) => k.origin).map((k) => `[${k.origin!.fingerprint}${k.origin!.path}]`), rows } };
  } catch (e) {
    return { cs: csOut, ok: null, error: (e as Error).message };
  }
}

/** Kunci publik terkompresi untuk sekumpulan kunci privat (multisig PSBT) dan skrip tujuan tiruan P2WPKH acak. */
export function multisigKeys(privs: bigint[]): { pubs: Uint8Array[]; dest: Uint8Array } {
  return { pubs: privs.map((d) => pointToCompressed(pubFromPriv(d)!)), dest: p2wpkhScript(hash160(pointToCompressed(pubFromPriv(randKey())!))) };
}

// ---------- M3 Mahir: lab RBF dan CPFP ----------
export interface LabWallet { keys: Uint8Array[]; pubs: Uint8Array[]; addr: string[] }
/** Tiga kunci acak sesaat: 0 pemilik koin, 1 kembalian, 2 penerima (tiruan). */
export function labWallet(): LabWallet {
  const keys = [randomBytes(32), randomBytes(32), randomBytes(32)];
  const pubs = keys.map(pubKey);
  return { keys, pubs, addr: pubs.map((p) => p2wpkh(p, "tb").address) };
}

const LAB_COIN = (): SpendCoin => ({ txid: "5e".repeat(32), vout: 0, value: 100_000, key: 0 });
export interface TxView { txid: string; fee: number; vsize: number; feeRate: number; change: number; signals: boolean }
const view = (b: BuildResult): TxView => ({ txid: b.txid, fee: b.fee, vsize: b.vsize, feeRate: b.feeRate, change: b.change, signals: signalsRbf(b.tx.inputs.map((i) => i.sequence)) });
const facts = (b: BuildResult): TxFacts => ({ fee: b.fee, vsize: b.vsize, signals: signalsRbf(b.tx.inputs.map((i) => i.sequence)), inputs: b.tx.inputs.map((c) => `${c.txid}:${c.vout}`) });

export interface RbfInput { amount: number; origRate: number; newRate: number; signal: boolean; fullRbf: boolean; incr: number; newInput: boolean }
export type RbfRun = { o: TxView; r: TxView; okSigs: boolean; res: { ok: boolean; rules: Rule[] }; minFee: number; coinTxid: string } | { error: string };
export function rbfRun(w: LabWallet, i: RbfInput): RbfRun {
  try {
    const mk = (rate: number, seq: number) => buildPayment({ priv: w.keys[0], keys: w.keys, pubs: w.pubs, coins: [LAB_COIN()], outputs: [{ address: w.addr[2], value: Math.round(i.amount) }], changeAddress: w.addr[1], feeRate: rate, hrp: "tb", sequence: seq });
    const o = mk(i.origRate, i.signal ? 0xfffffffd : 0xffffffff);
    const r = mk(i.newRate, 0xfffffffd);
    const fo = facts(o);
    const fr = facts(r);
    const res = checkReplacement(fo, fr, { incrementalRate: i.incr, newUnconfirmedInputs: i.newInput, evictions: 1, fullRbf: i.fullRbf });
    const okSigs = verifyInputs(o.tx, [LAB_COIN()], w.pubs).every(Boolean) && verifyInputs(r.tx, [LAB_COIN()], w.pubs).every(Boolean);
    return { o: view(o), r: view(r), okSigs, res, minFee: minReplacementFee(fo, fr.vsize, i.incr), coinTxid: LAB_COIN().txid };
  } catch (e) {
    return { error: e instanceof BuildError ? e.message : (e as Error).message };
  }
}

export interface CpfpInput { parentRate: number; target: number; childAmount: number }
export type CpfpRun = { parent: TxView; child: TxView; changeIdx: number; pk: number; ok: boolean } | { error: string };
export function cpfpRun(w: LabWallet, i: CpfpInput): CpfpRun {
  try {
    const parent = buildPayment({ priv: w.keys[0], keys: w.keys, pubs: w.pubs, coins: [LAB_COIN()], outputs: [{ address: w.addr[2], value: 30_000 }], changeAddress: w.addr[1], feeRate: i.parentRate, hrp: "tb" });
    if (!parent.change) throw new BuildError("kembalian", "Induk tidak punya output kembalian untuk dibelanjakan anak; kurangi jumlah.");
    const changeIdx = parent.tx.outputs.length - 1;
    const pc: SpendCoin = { txid: parent.txid, vout: changeIdx, value: parent.change, key: 1 };
    const mkChild = (rate: number) => buildPayment({ priv: w.keys[1], keys: w.keys, pubs: w.pubs, coins: [pc], outputs: [{ address: w.addr[0], value: Math.round(i.childAmount) }], changeAddress: w.addr[1], feeRate: rate, hrp: "tb" });
    let child = mkChild(i.target);
    for (let n = 0; n < 4; n++) {
      const need = cpfpChildFee({ parentFee: parent.fee, parentVsize: parent.vsize, childVsize: child.vsize, targetRate: i.target });
      const rate = Math.max(need / child.vsize, 0);
      if (child.fee >= need && child.fee - need <= Math.ceil(rate) + 1) break;
      child = mkChild(rate);
    }
    const ok = verifyInputs(parent.tx, [LAB_COIN()], w.pubs).every(Boolean) && verifyInputs(child.tx, [pc], w.pubs).every(Boolean);
    return { parent: view(parent), child: view(child), changeIdx, pk: packageRate(parent.fee, parent.vsize, child.fee, child.vsize), ok };
  } catch (e) {
    return { error: e instanceof BuildError ? e.message : (e as Error).message };
  }
}

// ---------- M3 Expert: lab sighash ----------
/** Lab sighash dengan kunci acak baru dan alamat tujuan acak (keduanya dibuat dan dibuang di sini). */
export function sighashLab(): LabResult {
  const script = addressToScript(p2wpkh(pubKey(randomBytes(32)), "tb").address, "tb").script;
  return runSighashLabFresh(script, script);
}

/** Daftar fungsi yang boleh dipanggil dari halaman. Menambah fungsi = menambah entri di sini. */
export const CALC = {
  curveRun, ecdsaRun, nonceRun, passphraseRow, schnorrRun, taprootRun, descriptorSamples, descriptorRun, multisigKeys,
  labWallet, rbfRun, cpfpRun, sighashLab,
};
export type Calc = typeof CALC;
export type CalcName = keyof Calc;
