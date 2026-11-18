// Strategi pemilihan koin (coin selection): terbesar dulu, terkecil dulu, tertua dulu, undian acak tunggal (SRD), dan
// Branch-and-Bound (BnB) seperti Bitcoin Core. Murni; tidak menyentuh kunci atau jaringan.

export interface Utxo {
  id: string;
  value: number; // satoshi
  vsize?: number; // ukuran input saat dibelanjakan (bawaan 68 vB = P2WPKH)
  age?: number; // makin besar makin tua (mis. jumlah konfirmasi)
}

export const DEFAULT_INPUT_VSIZE = 68;
export const DUST_P2WPKH = 294;

export interface SelectionParams {
  target: number; // jumlah yang dibayarkan ke penerima (belum termasuk fee)
  feeRate: number; // sat/vB saat ini
  longTermFeeRate: number; // perkiraan fee rate jangka panjang (untuk menghitung "waste")
  outputsVsize: number; // total vsize output penerima
  overheadVsize?: number; // bawaan 10,5
  changeOutputVsize?: number; // bawaan 31 (P2WPKH)
  changeSpendVsize?: number; // bawaan 68
}

export interface SelectionResult {
  strategy: string;
  ok: boolean;
  reason?: string;
  selected: Utxo[];
  inputTotal: number;
  fee: number;
  change: number;
  hasChange: boolean;
  vsize: number;
  waste: number;
  nInputs: number;
}

const vs = (u: Utxo) => u.vsize ?? DEFAULT_INPUT_VSIZE;
const norm = (p: SelectionParams) => ({
  ...p,
  overhead: p.overheadVsize ?? 10.5,
  chOut: p.changeOutputVsize ?? 31,
  chSpend: p.changeSpendVsize ?? 68,
});

export const inputFee = (u: Utxo, feeRate: number): number => Math.ceil(feeRate * vs(u));
export const effectiveValue = (u: Utxo, feeRate: number): number => u.value - inputFee(u, feeRate);

/** Biaya membuat kembalian sekarang dan membelanjakannya kelak (pada fee rate jangka panjang). */
export function costOfChange(p: SelectionParams): number {
  const n = norm(p);
  return Math.ceil(n.feeRate * n.chOut) + Math.ceil(n.longTermFeeRate * n.chSpend);
}

/** Fee tetap (tanpa input): overhead + output penerima. */
export const baseFee = (p: SelectionParams): number => {
  const n = norm(p);
  return Math.ceil(n.feeRate * (n.overhead + n.outputsVsize));
};

/**
 * Menilai himpunan koin: fee, kembalian, dan waste. Fee dihitung dari vsize BULAT (ceil(weight/4)) seperti node:
 * fee = ceil(fee rate × vsize). Kembalian dibuat bila sisa cukup untuk menutup biayanya dan di atas batas debu.
 */
export function evaluate(strategy: string, selected: Utxo[], p: SelectionParams): SelectionResult {
  const n = norm(p);
  const inputTotal = selected.reduce((a, u) => a + u.value, 0);
  const sumVs = selected.reduce((a, u) => a + vs(u), 0);
  const exactNo = n.overhead + p.outputsVsize + sumVs;
  const vNo = Math.ceil(exactNo);
  const minNo = Math.ceil(n.feeRate * vNo);
  const spare = inputTotal - p.target; // untuk fee + kembalian
  const base = { strategy, selected, inputTotal, nInputs: selected.length };
  if (selected.length === 0) return { ...base, ok: false, reason: "tidak ada koin terpilih", fee: 0, change: 0, hasChange: false, vsize: 0, waste: 0 };
  if (spare < minNo) return { ...base, ok: false, reason: `dana tidak cukup: kurang ${minNo - spare} sat`, fee: 0, change: 0, hasChange: false, vsize: 0, waste: 0 };
  const coc = costOfChange(p);
  const vCh = Math.ceil(exactNo + n.chOut);
  const minCh = Math.ceil(n.feeRate * vCh);
  const changeCandidate = spare - minCh;
  const hasChange = changeCandidate >= DUST_P2WPKH && spare - minNo >= coc;
  const lt = selected.reduce((a, u) => a + (n.feeRate - n.longTermFeeRate) * vs(u), 0);
  if (hasChange) return { ...base, ok: true, fee: minCh, change: changeCandidate, hasChange: true, vsize: vCh, waste: lt + coc };
  return { ...base, ok: true, fee: spare, change: 0, hasChange: false, vsize: vNo, waste: lt + (spare - minNo) };
}

const failed = (strategy: string, reason: string): SelectionResult => ({ strategy, ok: false, reason, selected: [], inputTotal: 0, fee: 0, change: 0, hasChange: false, vsize: 0, waste: 0, nInputs: 0 });

function greedy(strategy: string, ordered: Utxo[], p: SelectionParams, margin = 0): SelectionResult {
  const need = p.target + baseFee(p) + margin;
  const chosen: Utxo[] = [];
  let eff = 0;
  for (const u of ordered) {
    if (effectiveValue(u, p.feeRate) <= 0) continue; // koin yang biayanya lebih besar daripada nilainya dilewati
    chosen.push(u);
    eff += effectiveValue(u, p.feeRate);
    if (eff >= need) return evaluate(strategy, chosen, p);
  }
  return failed(strategy, "dana tidak cukup di antara semua koin yang layak dibelanjakan");
}

export const largestFirst = (u: Utxo[], p: SelectionParams) => greedy("Terbesar dulu", [...u].sort((a, b) => b.value - a.value), p);
export const smallestFirst = (u: Utxo[], p: SelectionParams) => greedy("Terkecil dulu", [...u].sort((a, b) => a.value - b.value), p);
export const oldestFirst = (u: Utxo[], p: SelectionParams) => greedy("Tertua dulu (FIFO)", [...u].sort((a, b) => (b.age ?? 0) - (a.age ?? 0)), p);

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Single Random Draw: acak urutan lalu ambil sampai cukup (+ ruang untuk kembalian). Hasil tetap untuk seed yang sama. */
export function singleRandomDraw(utxos: Utxo[], p: SelectionParams, seed = 1): SelectionResult {
  const rnd = mulberry32(seed);
  const arr = [...utxos];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return greedy("Undian acak (SRD)", arr, p, costOfChange(p) + DUST_P2WPKH);
}

/**
 * Branch-and-Bound (Murch): mencari himpunan koin yang nilai efektifnya PAS menutup target tanpa kembalian
 * (dalam jendela [target, target + biaya kembalian]) dengan waste terkecil. Mengembalikan null bila tidak ada.
 */
export function branchAndBound(utxos: Utxo[], p: SelectionParams, maxTries = 100_000): SelectionResult | null {
  const n = norm(p);
  const pool = utxos.filter((u) => effectiveValue(u, n.feeRate) > 0).sort((a, b) => effectiveValue(b, n.feeRate) - effectiveValue(a, n.feeRate));
  const slack = n.feeRate > 0 ? Math.ceil(n.feeRate * 0.5) : 0; // pembulatan vsize ke atas bisa menambah hingga ½ vB × tarif
  const need = p.target + baseFee(p) + slack;
  const window = costOfChange(p);
  const eff = pool.map((u) => effectiveValue(u, n.feeRate));
  const suffix: number[] = new Array(pool.length + 1).fill(0);
  for (let i = pool.length - 1; i >= 0; i--) suffix[i] = suffix[i + 1] + eff[i];
  const wastePer = pool.map((u) => (n.feeRate - n.longTermFeeRate) * vs(u));
  let best: number[] | null = null;
  let bestWaste = Infinity;
  let tries = 0;
  const cur: number[] = [];
  const dfs = (i: number, value: number, waste: number): void => {
    if (tries++ > maxTries) return;
    if (value > need + window) return; // melewati jendela
    if (value >= need) {
      const w = waste + (value - need);
      if (w < bestWaste) { bestWaste = w; best = [...cur]; }
      return;
    }
    if (i >= pool.length || value + suffix[i] < need) return; // sisa koin tidak cukup
    if (waste > bestWaste && n.feeRate > n.longTermFeeRate) return; // sudah lebih boros dari solusi terbaik
    cur.push(i);
    dfs(i + 1, value + eff[i], waste + wastePer[i]); // sertakan
    cur.pop();
    // lewati koin ini; lewati juga koin bernilai sama agar tidak menelusuri duplikat
    let j = i + 1;
    while (j < pool.length && eff[j] === eff[i]) j++;
    dfs(j, value, waste);
  };
  dfs(0, 0, 0);
  if (!best) return null;
  const sel = (best as number[]).map((k) => pool[k]);
  const r = evaluate("Branch-and-Bound", sel, p);
  return r.ok ? r : null;
}

export interface Comparison {
  results: SelectionResult[];
  bnbFound: boolean;
}

export function compareStrategies(utxos: Utxo[], p: SelectionParams, seed = 1): Comparison {
  const bnb = branchAndBound(utxos, p);
  const results = [
    bnb ?? failed("Branch-and-Bound", "tidak ada kombinasi yang pas tanpa kembalian (dalam jendela biaya kembalian)"),
    largestFirst(utxos, p), smallestFirst(utxos, p), oldestFirst(utxos, p), singleRandomDraw(utxos, p, seed),
  ];
  return { results, bnbFound: bnb !== null };
}
