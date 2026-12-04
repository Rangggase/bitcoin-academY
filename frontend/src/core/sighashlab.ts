// Lab sighash (BIP143): tanda tangan dengan berbagai jenis sighash dan akibat memutasi transaksi. Hanya untuk simulasi
// (kunci acak sesaat, koin tiruan). Tidak ada jaringan.
import { bytesToHex, concatBytes, randomBytes } from "@noble/hashes/utils.js";
import { hash160 } from "./address";
import { pubKey } from "./bip32";
import { decompress, derEncode, fromBytes, rfc6979, signWithNonce, verifySignature } from "./ec";
import { type Tx, SIGHASH_ALL, SIGHASH_ANYONECANPAY, SIGHASH_NONE, SIGHASH_SINGLE, p2pkhScript, sighashSegwitV0 } from "./tx";

export interface HashTypeInfo {
  id: string;
  code: number;
  label: string;
  commits: string;
}

export const HASH_TYPES: HashTypeInfo[] = [
  { id: "ALL", code: SIGHASH_ALL, label: "SIGHASH_ALL", commits: "semua input dan semua output" },
  { id: "NONE", code: SIGHASH_NONE, label: "SIGHASH_NONE", commits: "semua input, tanpa output" },
  { id: "SINGLE", code: SIGHASH_SINGLE, label: "SIGHASH_SINGLE", commits: "semua input, hanya output dengan indeks yang sama" },
  { id: "ALL|ACP", code: SIGHASH_ALL | SIGHASH_ANYONECANPAY, label: "SIGHASH_ALL | ANYONECANPAY", commits: "hanya input ini, semua output" },
  { id: "NONE|ACP", code: SIGHASH_NONE | SIGHASH_ANYONECANPAY, label: "SIGHASH_NONE | ANYONECANPAY", commits: "hanya input ini, tanpa output" },
  { id: "SINGLE|ACP", code: SIGHASH_SINGLE | SIGHASH_ANYONECANPAY, label: "SIGHASH_SINGLE | ANYONECANPAY", commits: "hanya input ini, hanya output yang sama indeksnya" },
];

export function signWithType(tx: Tx, index: number, priv: Uint8Array, value: bigint, hashType: number): Uint8Array {
  const pub = pubKey(priv);
  const h = sighashSegwitV0(tx, index, p2pkhScript(hash160(pub)), value, hashType);
  const d = fromBytes(priv);
  const t = signWithNonce(d, fromBytes(h), rfc6979(d, h));
  return concatBytes(derEncode(t.r, t.s), Uint8Array.of(hashType));
}

/** Verifikasi tanda tangan terhadap sighash transaksi (mungkin sudah dimutasi), dengan jenis sighash dari byte terakhir tanda tangan. */
export function verifyWithType(tx: Tx, index: number, sig: Uint8Array, pub: Uint8Array, value: bigint): boolean {
  try {
    const hashType = sig[sig.length - 1];
    const h = sighashSegwitV0(tx, index, p2pkhScript(hash160(pub)), value, hashType);
    const der = sig.slice(0, -1);
    const lr = der[3];
    const r = fromBytes(der.slice(4, 4 + lr));
    const s = fromBytes(der.slice(6 + lr, 6 + lr + der[5 + lr]));
    return verifySignature(decompress(pub), fromBytes(h), r, s).ok;
  } catch {
    return false;
  }
}

export interface Mutation {
  id: string;
  label: string;
  apply: (tx: Tx) => Tx;
}

const clone = (tx: Tx): Tx => ({
  ...tx,
  inputs: tx.inputs.map((i) => ({ ...i, witness: i.witness.map((w) => Uint8Array.from(w)) })),
  outputs: tx.outputs.map((o) => ({ ...o })),
});

export const MUTATIONS: Mutation[] = [
  { id: "out0", label: "Ubah nilai output 0", apply: (t) => { const c = clone(t); c.outputs[0].value += 1n; return c; } },
  { id: "out1", label: "Ubah nilai output 1", apply: (t) => { const c = clone(t); c.outputs[1].value += 1n; return c; } },
  { id: "rmOut1", label: "Hapus output 1", apply: (t) => { const c = clone(t); c.outputs.pop(); return c; } },
  { id: "addIn", label: "Tambah input baru", apply: (t) => { const c = clone(t); c.inputs.push({ txid: "99".repeat(32), vout: 0, scriptSig: new Uint8Array(0), sequence: 0xffffffff, witness: [] }); return c; } },
  { id: "in1Out", label: "Ganti outpoint input 1", apply: (t) => { const c = clone(t); c.inputs[1].vout += 1; return c; } },
  { id: "in1Seq", label: "Ubah sequence input 1", apply: (t) => { const c = clone(t); c.inputs[1].sequence = 0xfffffffe; return c; } },
  { id: "locktime", label: "Ubah locktime", apply: (t) => { const c = clone(t); c.locktime += 1; return c; } },
];

export interface LabResult {
  base: Tx;
  sigs: Record<string, Uint8Array>;
  matrix: Record<string, Record<string, boolean>>; // jenis → mutasi → tanda tangan MASIH valid?
  baseValid: Record<string, boolean>;
}

/** Transaksi 2 input dan 2 output (semua P2WPKH milik satu kunci), tandatangani input 0 dengan tiap jenis, lalu mutasi. */
export function runSighashLab(priv: Uint8Array, scriptA: Uint8Array, scriptB: Uint8Array): LabResult {
  const pub = pubKey(priv);
  const value0 = 60_000n;
  const base: Tx = {
    version: 2, locktime: 0,
    inputs: [
      { txid: "11".repeat(32), vout: 0, scriptSig: new Uint8Array(0), sequence: 0xfffffffd, witness: [] },
      { txid: "22".repeat(32), vout: 1, scriptSig: new Uint8Array(0), sequence: 0xfffffffd, witness: [] },
    ],
    outputs: [{ value: 40_000n, script: scriptA }, { value: 15_000n, script: scriptB }],
  };
  const sigs: Record<string, Uint8Array> = {};
  const matrix: LabResult["matrix"] = {};
  const baseValid: Record<string, boolean> = {};
  for (const ht of HASH_TYPES) {
    const sig = signWithType(base, 0, priv, value0, ht.code);
    sigs[ht.id] = sig;
    baseValid[ht.id] = verifyWithType(base, 0, sig, pub, value0);
    matrix[ht.id] = {};
    for (const m of MUTATIONS) matrix[ht.id][m.id] = verifyWithType(m.apply(base), 0, sig, pub, value0);
  }
  return { base, sigs, matrix, baseValid };
}

/** Lab dengan kunci acak sesaat yang dibuat DI SINI dan tidak dikembalikan (dipakai Worker dan cadangan sinkronnya). */
export function runSighashLabFresh(scriptA: Uint8Array, scriptB: Uint8Array): LabResult {
  return runSighashLab(randomBytes(32), scriptA, scriptB);
}

export const hexOf = bytesToHex;
