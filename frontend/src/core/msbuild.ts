// Menyusun transaksi pembelanjaan multisig P2WSH sebagai PSBT (Creator + Updater). Murni; tanpa kunci privat dan tanpa jaringan.
// Penandatanganan, penggabungan, finalisasi, dan ekstraksi memakai core/psbt.ts.
import { bytesToHex } from "@noble/hashes/utils.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { type Psbt, createPsbt, updateInput } from "./psbt";
import { parseMultisig } from "./multisig";
import { addressToScript, dustLimit } from "./txbuild";
import { type Tx, compactSize, p2wshScript, sizes } from "./tx";

export interface MsCoin {
  txid: string;
  vout: number;
  value: number;
}
export interface MsOutput {
  address: string;
  value: number;
}

/**
 * Bobot input P2WSH multisig m-dari-n (batas atas). Non-witness 41 byte. Witness = 1 (jumlah item) + 1 (item kosong)
 * + m × (1 + 73) (tanda tangan DER ≤ 72 byte + 1 byte sighash) + varint(panjang skrip) + skrip.
 */
export function multisigInputWeight(m: number, n: number): { nonWitness: number; witness: number; weight: number; vsize: number } {
  const scriptLen = 3 + 34 * n; // OP_m + n × (push 33 + kunci) + OP_n + OP_CHECKMULTISIG
  const witness = 1 + 1 + m * (1 + 73) + compactSize(scriptLen).length + scriptLen;
  const weight = 41 * 4 + witness;
  return { nonWitness: 41, witness, weight, vsize: weight / 4 };
}

export interface MsBuild {
  tx: Tx;
  psbt: Psbt;
  fee: number;
  change: number;
  changeAbsorbed: number;
  estimatedWeight: number;
  estimatedVsize: number; // batas atas (tanda tangan 73 byte termasuk byte sighash)
  inputTotal: number;
  outputTotal: number;
  witnessScriptHash: string;
}

export const p2wshScriptOf = (ws: Uint8Array): Uint8Array => p2wshScript(sha256(ws));

/**
 * Susun transaksi tak bertanda tangan dan PSBT-nya. Fee dihitung dari bobot MAKSIMAL (tanda tangan 72+1 byte), sehingga
 * fee rate efektif setelah ditandatangani ≥ fee rate yang diminta. Kembalian kembali ke skrip multisig yang sama.
 */
export function buildMultisigPsbt(p: { ws: Uint8Array; coins: MsCoin[]; outputs: MsOutput[]; feeRate: number; hrp: string; sequence?: number }): MsBuild {
  const ms = parseMultisig(p.ws);
  if (!ms) throw new Error("witnessScript bukan multisig standar.");
  if (p.coins.length === 0) throw new Error("Pilih minimal satu koin.");
  if (p.outputs.length === 0) throw new Error("Tambahkan minimal satu output.");
  if (!Number.isFinite(p.feeRate) || p.feeRate < 0) throw new Error("Fee rate harus ≥ 0.");
  const dests = p.outputs.map((o) => {
    if (!Number.isInteger(o.value) || o.value <= 0) throw new Error("Jumlah output harus bilangan bulat positif (satoshi).");
    const { script, kind } = addressToScript(o.address, p.hrp);
    if (o.value < dustLimit(kind)) throw new Error(`Output ${o.value} sat di bawah batas debu ${dustLimit(kind)} sat (${kind.toUpperCase()}).`);
    return { script, value: o.value };
  });
  const changeScript = p2wshScriptOf(p.ws);
  const inputTotal = p.coins.reduce((a, c) => a + c.value, 0);
  const outputTotal = dests.reduce((a, d) => a + d.value, 0);
  if (inputTotal < outputTotal) throw new Error(`Dana tidak cukup: input ${inputTotal} sat < output ${outputTotal} sat.`);
  const inW = multisigInputWeight(ms.m, ms.keys.length);
  const seq = p.sequence ?? 0xfffffffd;
  const mk = (changeValue: number): Tx => ({
    version: 2, locktime: 0,
    inputs: p.coins.map((c) => ({ txid: c.txid, vout: c.vout, scriptSig: new Uint8Array(0), sequence: seq, witness: [] })),
    outputs: [...dests.map((d) => ({ value: BigInt(d.value), script: d.script })), ...(changeValue > 0 ? [{ value: BigInt(changeValue), script: changeScript }] : [])],
  });
  const weightOf = (withChange: boolean): number => {
    const t = mk(withChange ? 1 : 0);
    const nonWitness = sizes({ ...t, inputs: t.inputs }).base; // tanpa witness
    return nonWitness * 4 + 2 /* marker+flag */ + p.coins.length * inW.witness;
  };
  const rest = inputTotal - outputTotal;
  const feeWith = Math.ceil(p.feeRate * Math.ceil(weightOf(true) / 4));
  const feeWithout = Math.ceil(p.feeRate * Math.ceil(weightOf(false) / 4));
  let tx: Tx;
  let fee: number;
  let change = 0;
  let absorbed = 0;
  if (rest - feeWith >= dustLimit("p2wsh")) {
    change = rest - feeWith;
    fee = feeWith;
    tx = mk(change);
  } else {
    if (rest < feeWithout) throw new Error(`Dana tidak cukup untuk fee: sisa ${rest} sat, dibutuhkan ≈ ${feeWithout} sat pada ${p.feeRate} sat/vB.`);
    absorbed = Math.max(0, rest - feeWithout);
    fee = rest;
    tx = mk(0);
  }
  const psbt = createPsbt(tx);
  const spk = p2wshScriptOf(p.ws);
  p.coins.forEach((c, i) => updateInput(psbt, i, { witnessUtxo: { value: BigInt(c.value), script: spk }, witnessScript: p.ws }));
  const estimatedWeight = weightOf(change > 0);
  return { tx, psbt, fee, change, changeAbsorbed: absorbed, estimatedWeight, estimatedVsize: Math.ceil(estimatedWeight / 4), inputTotal, outputTotal, witnessScriptHash: bytesToHex(sha256(p.ws)) };
}

