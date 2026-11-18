// PSBT versi 0 (BIP174): urai, validasi, serialisasi, dan peran Creator/Updater/Signer/Combiner/Finalizer/Extractor.
// Tidak ada fungsi broadcast. Hasil akhir hanya raw hex.
import { bytesToHex, concatBytes, hexToBytes } from "@noble/hashes/utils.js";
import { hash160 } from "./address";
import { derEncode, fromBytes, pubFromPriv, pointToCompressed, rfc6979, signWithNonce, verifySignature } from "./ec";
import { parseMultisig } from "./multisig";
import { SIGHASH_ALL, type Tx, compactSize, parseTx, readCompactSize, serializeTx, sighashSegwitV0, p2pkhScript, txid } from "./tx";

export interface KV {
  key: Uint8Array;
  value: Uint8Array;
}
export interface Psbt {
  tx: Tx; // transaksi tak bertanda tangan
  global: KV[];
  inputs: KV[][];
  outputs: KV[][];
}

export const MAGIC = hexToBytes("70736274ff");
export const G = { UNSIGNED_TX: 0x00, XPUB: 0x01, VERSION: 0xfb };
export const IN = { NON_WITNESS_UTXO: 0x00, WITNESS_UTXO: 0x01, PARTIAL_SIG: 0x02, SIGHASH_TYPE: 0x03, REDEEM_SCRIPT: 0x04, WITNESS_SCRIPT: 0x05, BIP32_DERIVATION: 0x06, FINAL_SCRIPTSIG: 0x07, FINAL_SCRIPTWITNESS: 0x08 };
export const OUT = { REDEEM_SCRIPT: 0x00, WITNESS_SCRIPT: 0x01, BIP32_DERIVATION: 0x02 };

export class PsbtError extends Error {}

const hexOf = (b: Uint8Array) => bytesToHex(b);

// ---------- Peta key-value ----------
function readMap(b: Uint8Array, pos: number): [KV[], number] {
  const map: KV[] = [];
  const seen = new Set<string>();
  for (;;) {
    if (pos >= b.length) throw new PsbtError("PSBT terpotong: peta tidak diakhiri pemisah 0x00");
    let klen: number;
    [klen, pos] = readCompactSize(b, pos);
    if (klen === 0) return [map, pos];
    if (pos + klen > b.length) throw new PsbtError("PSBT terpotong: kunci melebihi data");
    const key = b.slice(pos, pos + klen);
    pos += klen;
    let vlen: number;
    [vlen, pos] = readCompactSize(b, pos);
    if (pos + vlen > b.length) throw new PsbtError("Ukuran nilai melebihi sisa data (nilai tidak sebesar yang dinyatakan)");
    const value = b.slice(pos, pos + vlen);
    pos += vlen;
    const kh = hexOf(key);
    if (seen.has(kh)) throw new PsbtError("Kunci ganda dalam satu peta");
    seen.add(kh);
    map.push({ key, value });
  }
}

const writeMap = (m: KV[]): Uint8Array => concatBytes(...m.flatMap((e) => [compactSize(e.key.length), e.key, compactSize(e.value.length), e.value]), Uint8Array.of(0));

const validPubkey = (k: Uint8Array) => (k.length === 33 && (k[0] === 2 || k[0] === 3)) || (k.length === 65 && k[0] === 4);

function checkTyped(map: KV[], rules: Record<number, (e: KV) => void>, where: string) {
  for (const e of map) {
    const type = e.key[0];
    const rule = rules[type];
    if (rule) {
      try {
        rule(e);
      } catch (err) {
        throw new PsbtError(`${where}: tipe 0x${type.toString(16).padStart(2, "0")} tidak valid (${(err as Error).message})`);
      }
    }
  }
}
const keyOnly = (e: KV) => { if (e.key.length !== 1) throw new Error("panjang kunci harus 1 byte"); };
const keyPub = (e: KV) => { if (!validPubkey(e.key.slice(1))) throw new Error("kunci publik pada key tidak valid"); };

export function parsePsbt(b: Uint8Array): Psbt {
  for (let i = 0; i < 5; i++) if (b[i] !== MAGIC[i]) throw new PsbtError("Bukan PSBT: magic bytes 70736274ff tidak ada");
  let pos = 5;
  let global: KV[];
  [global, pos] = readMap(b, pos);
  checkTyped(global, { [G.UNSIGNED_TX]: keyOnly }, "global");
  const txEntry = global.find((e) => e.key.length === 1 && e.key[0] === G.UNSIGNED_TX);
  if (!txEntry) throw new PsbtError("Transaksi tak bertanda tangan (global tipe 0x00) tidak ada");
  let tx: Tx;
  try {
    const r = parseTx(txEntry.value, false);
    if (r.end !== txEntry.value.length) throw new Error("ada sisa byte setelah transaksi");
    tx = r.tx;
  } catch (e) {
    throw new PsbtError(`Transaksi global tidak valid: ${(e as Error).message}`);
  }
  if (tx.inputs.some((i) => i.scriptSig.length > 0 || i.witness.length > 0)) throw new PsbtError("Transaksi tak bertanda tangan tidak boleh berisi scriptSig/witness");
  const inputs: KV[][] = [];
  const outputs: KV[][] = [];
  for (let i = 0; i < tx.inputs.length; i++) {
    let m: KV[];
    [m, pos] = readMap(b, pos);
    checkTyped(m, {
      [IN.NON_WITNESS_UTXO]: keyOnly, [IN.WITNESS_UTXO]: keyOnly, [IN.PARTIAL_SIG]: keyPub,
      [IN.SIGHASH_TYPE]: (e) => { keyOnly(e); if (e.value.length !== 4) throw new Error("nilai sighash harus 4 byte"); },
      [IN.REDEEM_SCRIPT]: keyOnly, [IN.WITNESS_SCRIPT]: keyOnly,
      [IN.BIP32_DERIVATION]: (e) => { keyPub(e); if (e.value.length < 4 || e.value.length % 4 !== 0) throw new Error("nilai jalur derivasi tidak valid"); },
      [IN.FINAL_SCRIPTSIG]: keyOnly, [IN.FINAL_SCRIPTWITNESS]: keyOnly,
    }, `input ${i}`);
    inputs.push(m);
  }
  for (let i = 0; i < tx.outputs.length; i++) {
    let m: KV[];
    [m, pos] = readMap(b, pos);
    checkTyped(m, {
      [OUT.REDEEM_SCRIPT]: keyOnly, [OUT.WITNESS_SCRIPT]: keyOnly,
      [OUT.BIP32_DERIVATION]: (e) => { keyPub(e); if (e.value.length < 4 || e.value.length % 4 !== 0) throw new Error("nilai jalur derivasi tidak valid"); },
    }, `output ${i}`);
    outputs.push(m);
  }
  return { tx, global, inputs, outputs };
}

export const serializePsbt = (p: Psbt): Uint8Array => concatBytes(MAGIC, writeMap(p.global), ...p.inputs.map(writeMap), ...p.outputs.map(writeMap));

export const toBase64 = (b: Uint8Array): string => btoa(String.fromCharCode(...b));
export const fromBase64 = (s: string): Uint8Array => Uint8Array.from(atob(s.trim()), (c) => c.charCodeAt(0));

// ---------- Akses peta ----------
const find = (m: KV[], type: number, keyData?: Uint8Array): KV | undefined =>
  m.find((e) => e.key[0] === type && (keyData === undefined ? e.key.length === 1 : hexOf(e.key.slice(1)) === hexOf(keyData)));
const put = (m: KV[], key: Uint8Array, value: Uint8Array) => {
  const i = m.findIndex((e) => hexOf(e.key) === hexOf(key));
  if (i >= 0) m[i] = { key, value };
  else m.push({ key, value });
};
const typedKey = (type: number, data: Uint8Array = new Uint8Array(0)): Uint8Array => concatBytes(Uint8Array.of(type), data);

// ---------- Peran ----------
/** Creator: dari transaksi tak bertanda tangan (tanpa scriptSig/witness). */
export function createPsbt(tx: Tx): Psbt {
  const clean: Tx = { ...tx, inputs: tx.inputs.map((i) => ({ ...i, scriptSig: new Uint8Array(0), witness: [] })) };
  return {
    tx: clean,
    global: [{ key: typedKey(G.UNSIGNED_TX), value: serializeTx(clean, false) }],
    inputs: clean.inputs.map(() => []),
    outputs: clean.outputs.map(() => []),
  };
}

const le8 = (v: bigint) => Uint8Array.from({ length: 8 }, (_, i) => Number((v >> BigInt(8 * i)) & 0xffn));
export const encodeWitnessUtxo = (value: bigint, script: Uint8Array) => concatBytes(le8(value), compactSize(script.length), script);
export function decodeWitnessUtxo(b: Uint8Array): { value: bigint; script: Uint8Array } {
  let value = 0n;
  for (let k = 7; k >= 0; k--) value = (value << 8n) | BigInt(b[k]);
  const [l, p] = readCompactSize(b, 8);
  return { value, script: b.slice(p, p + l) };
}

/** Updater: informasi yang dibutuhkan penanda tangan. */
export function updateInput(p: Psbt, i: number, u: { witnessUtxo?: { value: bigint; script: Uint8Array }; witnessScript?: Uint8Array; bip32?: { pubkey: Uint8Array; fingerprint: Uint8Array; path: number[] }[] }): void {
  const m = p.inputs[i];
  if (u.witnessUtxo) put(m, typedKey(IN.WITNESS_UTXO), encodeWitnessUtxo(u.witnessUtxo.value, u.witnessUtxo.script));
  if (u.witnessScript) put(m, typedKey(IN.WITNESS_SCRIPT), u.witnessScript);
  for (const d of u.bip32 ?? []) {
    const path = concatBytes(...d.path.map((n) => Uint8Array.of(n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255)));
    put(m, typedKey(IN.BIP32_DERIVATION, d.pubkey), concatBytes(d.fingerprint, path));
  }
}

export interface PartialSig {
  pubkey: Uint8Array;
  sig: Uint8Array; // DER + byte sighash
}
export const partialSigs = (m: KV[]): PartialSig[] => m.filter((e) => e.key[0] === IN.PARTIAL_SIG).map((e) => ({ pubkey: e.key.slice(1), sig: e.value }));

/** scriptCode BIP143 untuk input witness v0. */
function scriptCodeFor(m: KV[]): { scriptCode: Uint8Array; value: bigint; kind: "p2wsh" | "p2wpkh" } {
  const wu = find(m, IN.WITNESS_UTXO);
  if (!wu) throw new PsbtError("UTXO witness belum diisi (Updater)");
  const { value, script } = decodeWitnessUtxo(wu.value);
  const ws = find(m, IN.WITNESS_SCRIPT);
  if (script.length === 34 && script[0] === 0 && script[1] === 0x20) {
    if (!ws) throw new PsbtError("witnessScript belum diisi untuk input P2WSH");
    return { scriptCode: ws.value, value, kind: "p2wsh" };
  }
  if (script.length === 22 && script[0] === 0 && script[1] === 0x14) return { scriptCode: p2pkhScript(script.slice(2)), value, kind: "p2wpkh" };
  throw new PsbtError("Jenis input belum didukung (hanya P2WSH dan P2WPKH)");
}

/** Hash yang ditandatangani untuk satu input. */
export function sighashFor(p: Psbt, i: number, hashType = SIGHASH_ALL): Uint8Array {
  const { scriptCode, value } = scriptCodeFor(p.inputs[i]);
  return sighashSegwitV0(p.tx, i, scriptCode, value, hashType);
}

/** Signer: tambahkan tanda tangan sebagian untuk kunci ini. Menolak kunci yang tidak ada di skrip. */
export function signInput(p: Psbt, i: number, priv: bigint): PartialSig {
  const m = p.inputs[i];
  const { scriptCode, kind } = scriptCodeFor(m);
  const pub = pointToCompressed(pubFromPriv(priv)!);
  if (kind === "p2wsh") {
    const ms = parseMultisig(scriptCode);
    if (!ms || !ms.keys.some((k) => hexOf(k) === hexOf(pub))) throw new PsbtError("Kunci ini tidak termasuk dalam skrip multisig input");
  } else if (hexOf(hash160(pub)) !== hexOf(scriptCode.slice(3, 23))) throw new PsbtError("Kunci ini bukan pemilik input P2WPKH");
  const h = sighashFor(p, i, SIGHASH_ALL);
  const t = signWithNonce(priv, fromBytes(h), rfc6979(priv, h));
  const sig = concatBytes(derEncode(t.r, t.s), Uint8Array.of(SIGHASH_ALL));
  put(m, typedKey(IN.PARTIAL_SIG, pub), sig);
  return { pubkey: pub, sig };
}

/** Periksa tanda tangan sebagian terhadap sighash input. */
export function verifyPartialSig(p: Psbt, i: number, ps: PartialSig): boolean {
  try {
    const hashType = ps.sig[ps.sig.length - 1];
    const h = sighashFor(p, i, hashType);
    const der = ps.sig.slice(0, -1);
    const lr = der[3];
    const r = fromBytes(der.slice(4, 4 + lr));
    const s = fromBytes(der.slice(6 + lr, 6 + lr + der[5 + lr]));
    const x = fromBytes(ps.pubkey.slice(1));
    const y = recoverY(x, ps.pubkey[0] & 1);
    return y !== null && verifySignature({ x, y }, fromBytes(h), r, s).ok;
  } catch {
    return false;
  }
}
const Pm = 0xfffffffffffffffffffffffffffffffffffffffffffffffffffffffefffffc2fn;
/** Pulihkan y dari x dan paritas (kunci publik terkompresi). */
function recoverY(x: bigint, parity: number): bigint | null {
  const c = (x ** 3n + 7n) % Pm;
  let r = 1n;
  let b = c;
  let e = (Pm + 1n) / 4n;
  while (e > 0n) { if (e & 1n) r = (r * b) % Pm; b = (b * b) % Pm; e >>= 1n; }
  if ((r * r) % Pm !== c) return null;
  return Number(r & 1n) === parity ? r : Pm - r;
}

/** Combiner: gabungkan PSBT dari beberapa penanda tangan (transaksi dasarnya harus sama). */
export function combinePsbts(list: Psbt[]): Psbt {
  if (list.length === 0) throw new PsbtError("tidak ada PSBT untuk digabung");
  const base = list[0];
  const baseTx = hexOf(serializeTx(base.tx, false));
  const out: Psbt = { tx: base.tx, global: base.global.map((e) => ({ ...e })), inputs: base.inputs.map((m) => m.map((e) => ({ ...e }))), outputs: base.outputs.map((m) => m.map((e) => ({ ...e }))) };
  for (const other of list.slice(1)) {
    if (hexOf(serializeTx(other.tx, false)) !== baseTx) throw new PsbtError("Transaksi dasar berbeda: PSBT ini bukan untuk transaksi yang sama");
    other.global.forEach((e) => { if (!out.global.some((x) => hexOf(x.key) === hexOf(e.key))) out.global.push({ ...e }); });
    other.inputs.forEach((m, i) => m.forEach((e) => { if (!out.inputs[i].some((x) => hexOf(x.key) === hexOf(e.key))) out.inputs[i].push({ ...e }); }));
    other.outputs.forEach((m, i) => m.forEach((e) => { if (!out.outputs[i].some((x) => hexOf(x.key) === hexOf(e.key))) out.outputs[i].push({ ...e }); }));
  }
  return out;
}

/** Finalizer: ubah tanda tangan sebagian menjadi witness akhir. Gagal bila belum cukup tanda tangan. */
export function finalizeInput(p: Psbt, i: number): void {
  const m = p.inputs[i];
  const { scriptCode, kind } = scriptCodeFor(m);
  const sigs = partialSigs(m);
  let items: Uint8Array[];
  if (kind === "p2wsh") {
    const ms = parseMultisig(scriptCode);
    if (!ms) throw new PsbtError("witnessScript bukan multisig standar");
    const ordered = ms.keys.map((k) => sigs.find((s) => hexOf(s.pubkey) === hexOf(k))).filter((x): x is PartialSig => x !== undefined);
    if (ordered.length < ms.m) throw new PsbtError(`Belum cukup tanda tangan: ada ${ordered.length}, butuh ${ms.m} dari ${ms.keys.length}`);
    items = [new Uint8Array(0), ...ordered.slice(0, ms.m).map((s) => s.sig), scriptCode]; // item kosong: bug off-by-one OP_CHECKMULTISIG
  } else {
    if (sigs.length < 1) throw new PsbtError("Belum ada tanda tangan");
    items = [sigs[0].sig, sigs[0].pubkey];
  }
  const witness = concatBytes(compactSize(items.length), ...items.flatMap((x) => [compactSize(x.length), x]));
  p.inputs[i] = [{ key: typedKey(IN.FINAL_SCRIPTWITNESS), value: witness }, ...m.filter((e) => e.key[0] === IN.WITNESS_UTXO)];
}

/** Extractor: transaksi bertanda tangan penuh. */
export function extractTx(p: Psbt): { tx: Tx; hex: string; txid: string } {
  const tx: Tx = { ...p.tx, inputs: p.tx.inputs.map((inp, i) => {
    const fw = find(p.inputs[i], IN.FINAL_SCRIPTWITNESS);
    if (!fw) throw new PsbtError(`Input ${i} belum difinalisasi`);
    let pos = 0;
    let n: number;
    [n, pos] = readCompactSize(fw.value, pos);
    const witness: Uint8Array[] = [];
    for (let k = 0; k < n; k++) {
      let l: number;
      [l, pos] = readCompactSize(fw.value, pos);
      witness.push(fw.value.slice(pos, pos + l));
      pos += l;
    }
    return { ...inp, witness };
  }) };
  return { tx, hex: hexOf(serializeTx(tx, true)), txid: txid(tx) };
}

