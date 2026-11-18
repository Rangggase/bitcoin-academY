// Replace-By-Fee (BIP125), Child-Pays-For-Parent (CPFP), dan proyeksi mempool. Murni; tidak menyentuh kunci atau jaringan.

export const INCREMENTAL_RELAY_NEW = 0.1; // sat/vB: bawaan Bitcoin Core 30+
export const INCREMENTAL_RELAY_OLD = 1; // sat/vB: bawaan versi lama
export const MAX_EVICTIONS = 100; // BIP125 aturan 5

/** BIP125: sebuah transaksi memberi sinyal RBF bila SALAH SATU input punya sequence < 0xfffffffe. */
export const signalsRbf = (sequences: number[]): boolean => sequences.some((s) => s < 0xfffffffe);

export interface TxFacts {
  fee: number; // satoshi
  vsize: number;
  signals: boolean;
  inputs: string[]; // outpoint "txid:vout"
}
export interface RbfOptions {
  incrementalRate: number; // sat/vB
  newUnconfirmedInputs: boolean; // penggantian menambah input yang belum terkonfirmasi?
  evictions: number; // jumlah transaksi yang akan terusir (termasuk keturunannya)
  fullRbf: boolean; // Bitcoin Core 28+: full-RBF bawaan, sinyal tidak lagi wajib
}
export interface Rule {
  id: string;
  ok: boolean;
  text: string;
}

export const minReplacementFee = (orig: TxFacts, replVsize: number, incrementalRate: number): number => orig.fee + Math.ceil(incrementalRate * replVsize);

/** Memeriksa aturan penggantian (BIP125 + kebijakan Bitcoin Core). Setiap aturan dijelaskan dalam bahasa Indonesia. */
export function checkReplacement(orig: TxFacts, repl: TxFacts, o: RbfOptions): { ok: boolean; rules: Rule[] } {
  const origRate = orig.fee / orig.vsize;
  const replRate = repl.fee / repl.vsize;
  const need = minReplacementFee(orig, repl.vsize, o.incrementalRate);
  const rules: Rule[] = [
    { id: "bentrok", ok: repl.inputs.some((i) => orig.inputs.includes(i)), text: "Penggantian harus berbenturan dengan aslinya: membelanjakan setidaknya satu koin yang sama." },
    { id: "sinyal", ok: o.fullRbf || orig.signals, text: o.fullRbf ? "Sinyal RBF tidak diwajibkan di node dengan full-RBF (Bitcoin Core 28+ bawaan)." : "Transaksi asli harus memberi sinyal RBF (sequence < 0xfffffffe pada salah satu input; BIP125 aturan 1)." },
    { id: "input-baru", ok: !o.newUnconfirmedInputs, text: "Penggantian tidak boleh menambah input yang belum terkonfirmasi (BIP125 aturan 2)." },
    { id: "fee-absolut", ok: repl.fee > orig.fee, text: `Fee absolut harus lebih besar: ${repl.fee} sat vs ${orig.fee} sat (BIP125 aturan 3).` },
    { id: "fee-rate", ok: replRate > origRate, text: `Fee rate harus lebih tinggi: ${replRate.toFixed(2)} vs ${origRate.toFixed(2)} sat/vB (kebijakan Bitcoin Core).` },
    { id: "bandwidth", ok: repl.fee >= need, text: `Tambahan fee harus membayar bandwidth penggantian: minimal ${need} sat (fee asli + ${o.incrementalRate} sat/vB × ${repl.vsize} vB); ada ${repl.fee} sat (BIP125 aturan 4).` },
    { id: "eviksi", ok: o.evictions <= MAX_EVICTIONS, text: `Penggantian tidak boleh mengusir lebih dari ${MAX_EVICTIONS} transaksi; ini ${o.evictions} (BIP125 aturan 5).` },
  ];
  return { ok: rules.every((r) => r.ok), rules };
}

export interface CpfpInput {
  parentFee: number;
  parentVsize: number;
  childVsize: number;
  targetRate: number; // sat/vB yang diinginkan untuk paket
}

/** Fee anak minimum agar paket (induk + anak) mencapai fee rate target. */
export const cpfpChildFee = (c: CpfpInput): number => Math.max(0, Math.ceil(c.targetRate * (c.parentVsize + c.childVsize)) - c.parentFee);

/** Fee rate paket = (fee induk + fee anak) / (vsize induk + vsize anak). */
export const packageRate = (parentFee: number, parentVsize: number, childFee: number, childVsize: number): number => (parentFee + childFee) / (parentVsize + childVsize);

// ---------- Proyeksi mempool ----------
export interface MempoolBlock {
  n_tx: number;
  vsize: number;
  fee_min: number;
  fee_max: number;
}

/**
 * Perkiraan blok mana (0 = blok berikutnya) yang akan memuat transaksi dengan fee rate tertentu,
 * dari batas bawah fee tiap blok proyeksi. null bila di bawah semua blok proyeksi yang diketahui.
 */
export function projectedBlock(rate: number, blocks: MempoolBlock[]): number | null {
  for (let i = 0; i < blocks.length; i++) if (rate >= blocks[i].fee_min) return i;
  return null;
}

export const blocksToMinutes = (blockIndex: number, intervalMin = 10): number => (blockIndex + 1) * intervalMin;
