// Ukuran transaksi: byte, bobot (weight), dan vbyte per jenis input/output. Murni; tidak menyentuh kunci atau jaringan.
// weight = 4 × byte tanpa witness + byte witness; vsize = ceil(weight / 4).

export type InputType = "p2pkh" | "p2sh-p2wpkh" | "p2wpkh" | "p2tr";
export type OutputType = "p2pkh" | "p2sh" | "p2wpkh" | "p2wsh" | "p2tr";

interface InSpec {
  label: string;
  nonWitness: number; // outpoint 36 + panjang scriptSig 1 + scriptSig + sequence 4
  witness: number; // jumlah item + tiap item (panjang + data)
  segwit: boolean;
  note: string;
}

export const INPUT_SPECS: Record<InputType, InSpec> = {
  p2pkh: { label: "P2PKH (legacy)", nonWitness: 36 + 1 + 107 + 4, witness: 0, segwit: false, note: "scriptSig 107 byte: tanda tangan 72 + kunci publik 33 + 2 byte push; tanpa witness" },
  "p2sh-p2wpkh": { label: "P2SH-P2WPKH", nonWitness: 36 + 1 + 23 + 4, witness: 1 + (1 + 72) + (1 + 33), segwit: true, note: "scriptSig 23 byte (redeemScript 0014‹20›); witness 108 byte" },
  p2wpkh: { label: "P2WPKH (SegWit native)", nonWitness: 36 + 1 + 0 + 4, witness: 1 + (1 + 72) + (1 + 33), segwit: true, note: "scriptSig kosong; witness 108 byte (tanda tangan 72 + kunci publik 33)" },
  p2tr: { label: "P2TR (jalur kunci)", nonWitness: 36 + 1 + 0 + 4, witness: 1 + (1 + 64), segwit: true, note: "scriptSig kosong; witness 66 byte (satu tanda tangan Schnorr 64 byte)" },
};

export const OUTPUT_SPECS: Record<OutputType, { label: string; bytes: number }> = {
  p2pkh: { label: "P2PKH", bytes: 8 + 1 + 25 },
  p2sh: { label: "P2SH", bytes: 8 + 1 + 23 },
  p2wpkh: { label: "P2WPKH", bytes: 8 + 1 + 22 },
  p2wsh: { label: "P2WSH", bytes: 8 + 1 + 34 },
  p2tr: { label: "P2TR", bytes: 8 + 1 + 34 },
};

export interface SizeRow {
  part: string;
  count: number;
  nonWitness: number;
  witness: number;
  weight: number;
}
export interface SizeEstimate {
  nonWitnessBytes: number;
  witnessBytes: number;
  totalBytes: number;
  weight: number;
  vsize: number; // dibulatkan ke atas (dasar fee)
  vsizeExact: number;
  segwit: boolean;
  rows: SizeRow[];
}

/** Perkiraan ukuran dengan tanda tangan terbesar (72 byte). Tanda tangan sebenarnya bisa 1–2 byte lebih kecil. */
export function estimateSize(inputs: Partial<Record<InputType, number>>, outputs: Partial<Record<OutputType, number>>): SizeEstimate {
  const ins = Object.entries(inputs).filter(([, n]) => (n ?? 0) > 0) as [InputType, number][];
  const outs = Object.entries(outputs).filter(([, n]) => (n ?? 0) > 0) as [OutputType, number][];
  const nIn = ins.reduce((a, [, n]) => a + n, 0);
  const nOut = outs.reduce((a, [, n]) => a + n, 0);
  if (nIn < 1 || nOut < 1) throw new Error("Perlu minimal 1 input dan 1 output.");
  if (nIn > 252 || nOut > 252) throw new Error("Perkiraan ini mengasumsikan jumlah input/output ≤ 252 (penghitung 1 byte).");
  const segwit = ins.some(([t]) => INPUT_SPECS[t].segwit);
  const rows: SizeRow[] = [];
  const overhead = 4 + 1 + 1 + 4; // versi + jumlah input + jumlah output + locktime
  rows.push({ part: "Overhead (versi 4 + hitungan 2 + locktime 4)", count: 1, nonWitness: overhead, witness: 0, weight: overhead * 4 });
  if (segwit) rows.push({ part: "Marker + flag SegWit", count: 1, nonWitness: 0, witness: 2, weight: 2 });
  for (const [t, n] of ins) rows.push({ part: `Input ${INPUT_SPECS[t].label}`, count: n, nonWitness: n * INPUT_SPECS[t].nonWitness, witness: n * INPUT_SPECS[t].witness, weight: n * (INPUT_SPECS[t].nonWitness * 4 + INPUT_SPECS[t].witness) });
  if (segwit) {
    // input legacy dalam transaksi SegWit tetap membawa satu byte "0 item witness"
    const legacy = ins.filter(([t]) => !INPUT_SPECS[t].segwit).reduce((a, [, n]) => a + n, 0);
    if (legacy) rows.push({ part: "Witness kosong untuk input legacy (1 byte tiap input)", count: legacy, nonWitness: 0, witness: legacy, weight: legacy });
  }
  for (const [t, n] of outs) rows.push({ part: `Output ${OUTPUT_SPECS[t].label}`, count: n, nonWitness: n * OUTPUT_SPECS[t].bytes, witness: 0, weight: n * OUTPUT_SPECS[t].bytes * 4 });
  const nonWitnessBytes = rows.reduce((a, r) => a + r.nonWitness, 0);
  const witnessBytes = rows.reduce((a, r) => a + r.witness, 0);
  const weight = nonWitnessBytes * 4 + witnessBytes;
  return { nonWitnessBytes, witnessBytes, totalBytes: nonWitnessBytes + witnessBytes, weight, vsize: Math.ceil(weight / 4), vsizeExact: weight / 4, segwit, rows };
}

export const feeFor = (vsize: number, feeRate: number): number => Math.ceil(vsize * feeRate);
