// Transaksi: serialisasi, txid, dan sighash BIP143 (SegWit v0). Dipakai multisig/PSBT (Modul 2) dan transaksi (Modul 3).
import { bytesToHex, concatBytes, hexToBytes } from "@noble/hashes/utils.js";
import { dsha256 } from "./pow";

export interface TxIn {
  txid: string; // heksadesimal tampilan (seperti di explorer)
  vout: number;
  scriptSig: Uint8Array;
  sequence: number;
  witness: Uint8Array[];
}
export interface TxOut {
  value: bigint; // satoshi
  script: Uint8Array;
}
export interface Tx {
  version: number;
  inputs: TxIn[];
  outputs: TxOut[];
  locktime: number;
}

export const SIGHASH_ALL = 0x01;
export const SIGHASH_NONE = 0x02;
export const SIGHASH_SINGLE = 0x03;
export const SIGHASH_ANYONECANPAY = 0x80;

const le = (n: number | bigint, bytes: number): Uint8Array => {
  let v = BigInt(n);
  const out = new Uint8Array(bytes);
  for (let i = 0; i < bytes; i++) {
    out[i] = Number(v & 0xffn);
    v >>= 8n;
  }
  return out;
};
const rev = (b: Uint8Array) => Uint8Array.from(b).reverse();
const readLe = (b: Uint8Array, pos: number, n: number): number => {
  let v = 0;
  for (let i = n - 1; i >= 0; i--) v = v * 256 + b[pos + i];
  return v;
};

export function compactSize(n: number): Uint8Array {
  if (n < 0xfd) return Uint8Array.of(n);
  if (n <= 0xffff) return concatBytes(Uint8Array.of(0xfd), le(n, 2));
  if (n <= 0xffffffff) return concatBytes(Uint8Array.of(0xfe), le(n, 4));
  return concatBytes(Uint8Array.of(0xff), le(n, 8));
}

export function readCompactSize(b: Uint8Array, pos: number): [number, number] {
  if (pos >= b.length) throw new Error("data terpotong (compact size)");
  const f = b[pos];
  if (f < 0xfd) return [f, pos + 1];
  const size = f === 0xfd ? 2 : f === 0xfe ? 4 : 8;
  if (pos + 1 + size > b.length) throw new Error("data terpotong (compact size)");
  return [readLe(b, pos + 1, size), pos + 1 + size];
}

const outpoint = (i: TxIn) => concatBytes(rev(hexToBytes(i.txid)), le(i.vout, 4));
const serOut = (o: TxOut) => concatBytes(le(o.value, 8), compactSize(o.script.length), o.script);

export function serializeTx(tx: Tx, withWitness = true): Uint8Array {
  const segwit = withWitness && tx.inputs.some((i) => i.witness.length > 0);
  const parts: Uint8Array[] = [le(tx.version >>> 0, 4)];
  if (segwit) parts.push(Uint8Array.of(0, 1));
  parts.push(compactSize(tx.inputs.length));
  for (const i of tx.inputs) parts.push(outpoint(i), compactSize(i.scriptSig.length), i.scriptSig, le(i.sequence, 4));
  parts.push(compactSize(tx.outputs.length));
  for (const o of tx.outputs) parts.push(serOut(o));
  if (segwit) for (const i of tx.inputs) {
    parts.push(compactSize(i.witness.length));
    for (const w of i.witness) parts.push(compactSize(w.length), w);
  }
  parts.push(le(tx.locktime, 4));
  return concatBytes(...parts);
}

/** Mengurai transaksi. Dengan `allowWitness=false`, format witness ditolak (dipakai PSBT untuk "unsigned tx"). */
export function parseTx(b: Uint8Array, allowWitness = true): { tx: Tx; end: number } {
  let pos = 0;
  const need = (n: number) => { if (pos + n > b.length) throw new Error("transaksi terpotong"); };
  need(4);
  const version = readLe(b, 0, 4) | 0;
  pos = 4;
  let segwit = false;
  let nIn: number;
  [nIn, pos] = readCompactSize(b, pos);
  if (nIn === 0 && b[pos] === 1) {
    if (!allowWitness) throw new Error("serialisasi witness tidak diizinkan di sini");
    segwit = true;
    pos++;
    [nIn, pos] = readCompactSize(b, pos);
  }
  const inputs: TxIn[] = [];
  for (let i = 0; i < nIn; i++) {
    need(36);
    const txid = bytesToHex(rev(b.slice(pos, pos + 32)));
    const vout = readLe(b, pos + 32, 4);
    pos += 36;
    let sl: number;
    [sl, pos] = readCompactSize(b, pos);
    need(sl + 4);
    const scriptSig = b.slice(pos, pos + sl);
    pos += sl;
    const sequence = readLe(b, pos, 4);
    pos += 4;
    inputs.push({ txid, vout, scriptSig, sequence, witness: [] });
  }
  let nOut: number;
  [nOut, pos] = readCompactSize(b, pos);
  const outputs: TxOut[] = [];
  for (let i = 0; i < nOut; i++) {
    need(8);
    let value = 0n;
    for (let k = 7; k >= 0; k--) value = (value << 8n) | BigInt(b[pos + k]);
    pos += 8;
    let sl: number;
    [sl, pos] = readCompactSize(b, pos);
    need(sl);
    outputs.push({ value, script: b.slice(pos, pos + sl) });
    pos += sl;
  }
  if (segwit) {
    for (const inp of inputs) {
      let n: number;
      [n, pos] = readCompactSize(b, pos);
      for (let k = 0; k < n; k++) {
        let l: number;
        [l, pos] = readCompactSize(b, pos);
        need(l);
        inp.witness.push(b.slice(pos, pos + l));
        pos += l;
      }
    }
  }
  need(4);
  const locktime = readLe(b, pos, 4);
  pos += 4;
  return { tx: { version, inputs, outputs, locktime }, end: pos };
}

export const txid = (tx: Tx): string => bytesToHex(rev(dsha256(serializeTx(tx, false))));
export const wtxid = (tx: Tx): string => bytesToHex(rev(dsha256(serializeTx(tx, true))));

/** vsize = ceil(weight / 4); weight = 3 × ukuran tanpa witness + ukuran penuh. */
export function sizes(tx: Tx): { base: number; total: number; weight: number; vsize: number } {
  const base = serializeTx(tx, false).length;
  const total = serializeTx(tx, true).length;
  const weight = base * 3 + total;
  return { base, total, weight, vsize: Math.ceil(weight / 4) };
}

/** Sighash BIP143 (SegWit v0). `scriptCode` tanpa awalan panjang. */
export function sighashSegwitV0(tx: Tx, index: number, scriptCode: Uint8Array, value: bigint, hashType: number): Uint8Array {
  const acp = (hashType & SIGHASH_ANYONECANPAY) !== 0;
  const base = hashType & 0x1f;
  const zero: Uint8Array = new Uint8Array(32);
  const inp = tx.inputs[index];
  if (!inp) throw new Error("indeks input di luar rentang");
  const hashPrevouts = acp ? zero : dsha256(concatBytes(...tx.inputs.map(outpoint)));
  const hashSequence = !acp && base !== SIGHASH_SINGLE && base !== SIGHASH_NONE ? dsha256(concatBytes(...tx.inputs.map((i) => le(i.sequence, 4)))) : zero;
  let hashOutputs: Uint8Array = zero;
  if (base !== SIGHASH_SINGLE && base !== SIGHASH_NONE) hashOutputs = dsha256(concatBytes(...tx.outputs.map(serOut)));
  else if (base === SIGHASH_SINGLE && index < tx.outputs.length) hashOutputs = dsha256(serOut(tx.outputs[index]));
  return dsha256(concatBytes(
    le(tx.version >>> 0, 4), hashPrevouts, hashSequence, outpoint(inp), compactSize(scriptCode.length), scriptCode,
    le(value, 8), le(inp.sequence, 4), hashOutputs, le(tx.locktime, 4), le(hashType, 4),
  ));
}

export const p2pkhScript = (h160: Uint8Array) => concatBytes(Uint8Array.of(0x76, 0xa9, 0x14), h160, Uint8Array.of(0x88, 0xac));
export const p2wpkhScript = (h160: Uint8Array) => concatBytes(Uint8Array.of(0x00, 0x14), h160);
export const p2wshScript = (h256: Uint8Array) => concatBytes(Uint8Array.of(0x00, 0x20), h256);
export const p2trScript = (xonly: Uint8Array) => concatBytes(Uint8Array.of(0x51, 0x20), xonly);
