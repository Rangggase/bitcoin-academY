// Menyusun dan menandatangani transaksi pembayaran P2WPKH (SegWit v0) untuk jaringan uji.
// Kunci privat hanya diproses di memori dan TIDAK PERNAH disimpan atau dikirim. Modul ini tidak punya kode jaringan.
import { bytesToHex, concatBytes, hexToBytes } from "@noble/hashes/utils.js";
import { hash160 } from "./address";
import { pubKey } from "./bip32";
import { decompress, derEncode, fromBytes, rfc6979, signWithNonce, verifySignature } from "./ec";
import { EncodingError, base58CheckDecode, decodeSegwitAddress } from "./encoding";
import { SIGHASH_ALL, type Tx, compactSize, p2pkhScript, p2wpkhScript, serializeTx, sighashSegwitV0, sizes, txid, wtxid } from "./tx";

export type ScriptKind = "p2pkh" | "p2sh" | "p2wpkh" | "p2wsh" | "p2tr";

export class BuildError extends Error {
  constructor(public reason: string, message: string) {
    super(message);
  }
}

/** Alamat jaringan uji → scriptPubKey. Mainnet dan jenis yang tidak didukung ditolak dengan penjelasan. */
export function addressToScript(addr: string, hrp: string): { script: Uint8Array; kind: ScriptKind } {
  const a = addr.trim();
  try {
    if (/^(bc1|tb1|bcrt1)/i.test(a)) {
      const d = decodeSegwitAddress(a);
      if (d.hrp === "bc") throw new BuildError("mainnet", "Alamat mainnet (bc1…) ditolak. Aplikasi ini hanya untuk jaringan uji.");
      if (d.hrp !== hrp) throw new BuildError("jaringan", `Awalan “${d.hrp}” tidak cocok dengan jaringan terpilih (seharusnya “${hrp}”).`);
      const script = hexToBytes(d.scriptPubKeyHex);
      if (d.version === 0 && d.programHex.length === 40) return { script, kind: "p2wpkh" };
      if (d.version === 0 && d.programHex.length === 64) return { script, kind: "p2wsh" };
      if (d.version === 1 && d.programHex.length === 64) return { script, kind: "p2tr" };
      throw new BuildError("jenis", "Jenis alamat witness ini belum didukung sebagai tujuan.");
    }
    const { payload } = base58CheckDecode(a);
    if (payload.length !== 21) throw new BuildError("panjang", "Panjang data alamat tidak sesuai.");
    if (payload[0] === 0x00 || payload[0] === 0x05) throw new BuildError("mainnet", "Alamat mainnet (diawali 1 atau 3) ditolak. Aplikasi ini hanya untuk jaringan uji.");
    if (payload[0] === 0x6f) return { script: p2pkhScript(payload.slice(1)), kind: "p2pkh" };
    if (payload[0] === 0xc4) return { script: concatBytes(Uint8Array.of(0xa9, 0x14), payload.slice(1), Uint8Array.of(0x87)), kind: "p2sh" };
    throw new BuildError("versi", "Versi alamat tidak dikenal untuk jaringan uji.");
  } catch (e) {
    if (e instanceof BuildError) throw e;
    if (e instanceof EncodingError) throw new BuildError("alamat", e.message);
    throw new BuildError("alamat", (e as Error).message);
  }
}

/**
 * Batas debu (satoshi) pada tarif relay standar 3 sat/vB: (ukuran output + biaya membelanjakannya) × 3.
 * Contoh: P2WPKH (31 + 67) × 3 = 294; P2PKH (34 + 148) × 3 = 546.
 */
export function dustLimit(kind: ScriptKind): number {
  const out = { p2pkh: 34, p2sh: 32, p2wpkh: 31, p2wsh: 43, p2tr: 43 }[kind];
  const spend = kind === "p2pkh" || kind === "p2sh" ? 148 : 67;
  return (out + spend) * 3;
}

export const outputVsize = (script: Uint8Array): number => 8 + compactSize(script.length).length + script.length;

/** Perkiraan vsize awal: 10,5 + 68 per input P2WPKH + ukuran output (dibulatkan ke atas). */
export const estimateVsize = (nInputs: number, scripts: Uint8Array[]): number => Math.ceil(10.5 + 68 * nInputs + scripts.reduce((a, s) => a + outputVsize(s), 0));

// Bitcoin Core 30 menurunkan minrelaytxfee bawaan dari 1 ke 0,1 sat/vB. Node lama (atau yang disetel manual) masih meminta 1 sat/vB.
export const MIN_RELAY_FEE_RATE = 0.1; // sat/vB: di bawah ini ditolak oleh node bawaan mana pun
export const LEGACY_MIN_RELAY_FEE_RATE = 1; // sat/vB: batas lama; node berversi lama menolak di bawah ini

export interface SpendCoin {
  txid: string;
  vout: number;
  value: number;
  key?: number; // indeks kunci pemilik koin di BuildParams.keys (bawaan 0)
}
export interface PaymentOutput {
  address: string;
  value: number;
}

export interface BuildParams {
  priv: Uint8Array; // kunci bawaan; gunakan keys bila koin berasal dari beberapa alamat
  keys?: Uint8Array[];
  coins: SpendCoin[];
  outputs: PaymentOutput[];
  changeAddress: string;
  feeRate: number; // sat/vB
  hrp: string;
  sequence?: number; // bawaan 0xfffffffd (mengaktifkan RBF); lihat Modul 3 Mahir
  /** Kunci publik yang sudah dihitung, sejajar dengan `keys`: tanpa ini tiap susunan ulang menghitungnya lagi. */
  pubs?: Uint8Array[];
}

export interface BuildResult {
  tx: Tx;
  hex: string;
  txid: string;
  wtxid: string;
  fee: number;
  feeRate: number; // efektif = fee / vsize
  vsize: number;
  weight: number;
  size: number;
  inputTotal: number;
  outputTotal: number; // hanya pembayaran
  change: number; // 0 bila tidak ada output kembalian
  changeAbsorbed: number; // kembalian debu yang dijadikan fee
  sighashes: string[];
  belowMinRelay: boolean; // < 0,1 sat/vB
  belowLegacyMinRelay: boolean; // < 1 sat/vB (ditolak node berversi lama)
}

/** Tanda tangan ECDSA (DER + byte sighash) atas hash 32 byte, nonce deterministik RFC 6979, low-S. */
export function p2wpkhSignature(sighash: Uint8Array, priv: Uint8Array): Uint8Array {
  const d = fromBytes(priv);
  const t = signWithNonce(d, fromBytes(sighash), rfc6979(d, sighash));
  return concatBytes(derEncode(t.r, t.s), Uint8Array.of(SIGHASH_ALL));
}

function signAll(tx: Tx, coins: SpendCoin[], keys: Uint8Array[], pubs?: Uint8Array[]): string[] {
  const hashes: string[] = [];
  tx.inputs.forEach((inp, i) => {
    const priv = keys[coins[i].key ?? 0];
    if (!priv) throw new BuildError("kunci", "Koin merujuk kunci yang tidak tersedia.");
    const pub = pubs?.[coins[i].key ?? 0] ?? pubKey(priv);
    const h = sighashSegwitV0(tx, i, p2pkhScript(hash160(pub)), BigInt(coins[i].value), SIGHASH_ALL);
    hashes.push(bytesToHex(h));
    inp.witness = [p2wpkhSignature(h, priv), pub];
  });
  return hashes;
}

export function buildPayment(p: BuildParams): BuildResult {
  if (p.outputs.length === 0) throw new BuildError("tanpa-output", "Tambahkan minimal satu output (penerima).");
  if (p.coins.length === 0) throw new BuildError("tanpa-koin", "Pilih minimal satu koin (UTXO) sebagai input.");
  if (!Number.isFinite(p.feeRate) || p.feeRate < 0) throw new BuildError("fee-rate", "Fee rate harus bilangan ≥ 0 (sat/vbyte).");
  const keys = p.keys ?? [p.priv];
  const dests = p.outputs.map((o) => {
    if (!Number.isInteger(o.value) || o.value <= 0) throw new BuildError("jumlah", "Jumlah output harus bilangan bulat positif (satoshi).");
    const { script, kind } = addressToScript(o.address, p.hrp);
    const limit = dustLimit(kind);
    if (o.value < limit) throw new BuildError("debu", `Output ${o.value} sat di bawah batas debu ${limit} sat untuk jenis ${kind.toUpperCase()}; node akan menolaknya.`);
    return { script, value: o.value };
  });
  const change = addressToScript(p.changeAddress, p.hrp);
  if (change.kind !== "p2wpkh") throw new BuildError("kembalian", "Alamat kembalian harus P2WPKH milik Anda.");
  const inputTotal = p.coins.reduce((a, c) => a + c.value, 0);
  const outputTotal = dests.reduce((a, d) => a + d.value, 0);
  if (inputTotal < outputTotal) throw new BuildError("dana-kurang", `Dana tidak cukup: input ${inputTotal} sat lebih kecil dari output ${outputTotal} sat (kurang ${outputTotal - inputTotal} sat, belum termasuk fee).`);

  const sequence = p.sequence ?? 0xfffffffd;
  const construct = (changeValue: number): { tx: Tx; hashes: string[] } => {
    const tx: Tx = {
      version: 2, locktime: 0,
      inputs: p.coins.map((c) => ({ txid: c.txid, vout: c.vout, scriptSig: new Uint8Array(0), sequence, witness: [] })),
      outputs: [...dests.map((d) => ({ value: BigInt(d.value), script: d.script })), ...(changeValue > 0 ? [{ value: BigInt(changeValue), script: change.script }] : [])],
    };
    return { tx, hashes: signAll(tx, p.coins, keys, p.keys ? p.pubs : undefined) };
  };

  let fee = Math.ceil(p.feeRate * estimateVsize(p.coins.length, [...dests.map((d) => d.script), change.script]));
  for (let i = 0; i < 6; i++) {
    const rest = inputTotal - outputTotal;
    if (rest < fee) throw new BuildError("dana-kurang", `Dana tidak cukup untuk fee: sisa setelah pembayaran ${rest} sat, fee yang dibutuhkan ≈ ${fee} sat (${p.feeRate} sat/vB). Kurangi jumlah, pilih koin lebih banyak, atau turunkan fee rate.`);
    let changeValue = rest - fee;
    let absorbed = 0;
    let effFee = fee;
    if (changeValue < dustLimit("p2wpkh")) {
      absorbed = changeValue;
      changeValue = 0;
      effFee = rest; // sisa kecil menjadi fee tambahan
    }
    const { tx, hashes } = construct(changeValue);
    const sz = sizes(tx);
    const need = Math.ceil(p.feeRate * sz.vsize);
    if (effFee >= need) {
      return {
        tx, hex: bytesToHex(serializeTx(tx, true)), txid: txid(tx), wtxid: wtxid(tx), fee: effFee, feeRate: sz.vsize ? effFee / sz.vsize : 0,
        vsize: sz.vsize, weight: sz.weight, size: sz.total, inputTotal, outputTotal, change: changeValue, changeAbsorbed: absorbed, sighashes: hashes,
        belowMinRelay: effFee / sz.vsize < MIN_RELAY_FEE_RATE, belowLegacyMinRelay: effFee / sz.vsize < LEGACY_MIN_RELAY_FEE_RATE,
      };
    }
    fee = need; // ukuran sebenarnya lebih besar dari perkiraan: naikkan fee lalu susun ulang
  }
  throw new BuildError("dana-kurang", "Dana tidak cukup untuk menutup fee pada ukuran transaksi sebenarnya.");
}

/** Verifikasi lokal tiap tanda tangan P2WPKH terhadap sighash (tanpa jaringan). */
export function verifyInputs(tx: Tx, coins: SpendCoin[], pubs: Uint8Array | Uint8Array[]): boolean[] {
  const list = Array.isArray(pubs) ? pubs : [pubs];
  return tx.inputs.map((inp, i) => {
    try {
      const pub = list[coins[i].key ?? 0];
      const scriptCode = p2pkhScript(hash160(pub));
      const Q = decompress(pub);
      const [sig, key] = inp.witness;
      if (!sig || !key || bytesToHex(key) !== bytesToHex(pub) || sig[sig.length - 1] !== SIGHASH_ALL) return false;
      const der = sig.slice(0, -1);
      if (der[0] !== 0x30 || der[2] !== 0x02) return false;
      const lr = der[3];
      const r = fromBytes(der.slice(4, 4 + lr));
      const s = fromBytes(der.slice(6 + lr, 6 + lr + der[5 + lr]));
      const h = sighashSegwitV0(tx, i, scriptCode, BigInt(coins[i].value), SIGHASH_ALL);
      return verifySignature(Q, fromBytes(h), r, s).ok;
    } catch {
      return false;
    }
  });
}

/** Eksperimen: ubah satu byte dalam tanda tangan input tertentu (untuk melihat penolakan skrip). */
export function tamperSignature(tx: Tx, index: number): Tx {
  const copy: Tx = { ...tx, inputs: tx.inputs.map((i) => ({ ...i, witness: i.witness.map((w) => Uint8Array.from(w)) })) };
  const sig = copy.inputs[index].witness[0];
  sig[10] ^= 0x01;
  return copy;
}

/** Pilihan koin sederhana: terbesar dulu sampai cukup menutup pembayaran + perkiraan fee. */
export function selectCoins(coins: SpendCoin[], outputScripts: Uint8Array[], outputTotal: number, feeRate: number): SpendCoin[] {
  const sorted = [...coins].sort((a, b) => b.value - a.value);
  const chosen: SpendCoin[] = [];
  let total = 0;
  for (const c of sorted) {
    chosen.push(c);
    total += c.value;
    const need = outputTotal + Math.ceil(feeRate * estimateVsize(chosen.length, [...outputScripts, p2wpkhScript(new Uint8Array(20))]));
    if (total >= need) break;
  }
  return chosen;
}
