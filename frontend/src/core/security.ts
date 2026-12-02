// Modul 1 Expert: model keamanan dan batas desain. Selfish mining (Eyal & Sirer 2013), batas debu (Bitcoin Core
// policy.cpp GetDustThreshold), dan hitungan kapasitas on-chain. Semua murni; simulasi memakai benih deterministik.
import { mulberry32, TARGET_SPACING } from "./consensus";

// ---------- Selfish mining ----------
/**
 * Porsi pendapatan pool egois menurut rumus tertutup Eyal & Sirer (2013), “Majority is not Enough”:
 * R = [α(1−α)²(4α + γ(1−2α)) − α³] / [1 − α(1 + (2−α)α)], dengan α = porsi hashrate pool dan
 * γ = porsi penambang jujur yang menambang di atas blok pool saat terjadi seri.
 */
export function selfishRevenue(alpha: number, gamma: number): number {
  if (!(alpha >= 0 && alpha < 0.5) || !(gamma >= 0 && gamma <= 1)) throw new Error("α harus 0..0,5 dan γ 0..1");
  const a = alpha;
  return (a * (1 - a) ** 2 * (4 * a + gamma * (1 - 2 * a)) - a ** 3) / (1 - a * (1 + (2 - a) * a));
}

/** Ambang α agar selfish mining lebih untung daripada jujur: (1−γ)/(3−2γ). */
export const selfishThreshold = (gamma: number) => (1 - gamma) / (3 - 2 * gamma);

export interface SelfishSim {
  steps: number;
  poolBlocks: number; // blok pool yang berakhir di rantai utama
  honestBlocks: number;
  orphanedHonest: number;
  orphanedPool: number;
  share: number; // poolBlocks / (poolBlocks + honestBlocks)
}

/**
 * SIMULASI mesin keadaan selfish mining (Algoritma 1 di makalah). Pool menyimpan blok secara rahasia dan hanya
 * merilisnya untuk mengalahkan blok jujur. Pendapatan dihitung saat sebuah blok dipastikan masuk rantai utama.
 */
export function simulateSelfish(alpha: number, gamma: number, steps: number, seed: number): SelfishSim {
  const rnd = mulberry32(seed);
  let lead = 0; // panjang cabang rahasia − panjang cabang publik
  let tie = false; // keadaan 0': dua cabang sepanjang 1 bersaing
  let pool = 0, honest = 0, orphH = 0, orphP = 0;
  for (let i = 0; i < steps; i++) {
    if (rnd() < alpha) {
      if (tie) { pool += 2; orphH += 1; tie = false; } // pool menambah cabangnya dan memenangkan seri
      else lead++;
    } else if (tie) {
      // Penambang jujur memilih cabang: γ di atas blok pool, sisanya di atas blok jujur.
      if (rnd() < gamma) { pool += 1; honest += 1; orphH += 1; } else { honest += 2; orphP += 1; }
      tie = false;
    } else if (lead === 0) honest += 1;
    else if (lead === 1) { lead = 0; tie = true; } // pool merilis bloknya: seri
    else if (lead === 2) { pool += 2; orphH += 1; lead = 0; } // pool merilis semua dan menang
    else { pool += 1; orphH += 1; lead--; } // pool merilis satu blok, tetap unggul
  }
  return { steps, poolBlocks: pool, honestBlocks: honest, orphanedHonest: orphH, orphanedPool: orphP, share: pool / (pool + honest) };
}

// ---------- Batas debu (dust) ----------
export type OutputType = "p2pkh" | "p2sh" | "p2wpkh" | "p2wsh" | "p2tr" | "op_return";
export const SCRIPT_LEN: Record<OutputType, number> = { p2pkh: 25, p2sh: 23, p2wpkh: 22, p2wsh: 34, p2tr: 34, op_return: 0 };
export const IS_WITNESS: Record<OutputType, boolean> = { p2pkh: false, p2sh: false, p2wpkh: true, p2wsh: true, p2tr: true, op_return: false };
export const DUST_RELAY_FEE = 3000; // sat/kvB, bawaan Bitcoin Core

const compactSizeLen = (n: number) => (n < 0xfd ? 1 : n <= 0xffff ? 3 : 5);

/** Ukuran output terserialisasi: nilai (8) + panjang skrip (compact size) + skrip. */
export const outputSize = (t: OutputType, opReturnData = 0) => {
  const len = t === "op_return" ? 1 + (opReturnData > 0 ? (opReturnData <= 75 ? 1 : 2) + opReturnData : 0) : SCRIPT_LEN[t];
  return 8 + compactSizeLen(len) + len;
};

/** Ukuran input minimum yang diasumsikan Core untuk membelanjakan output ini. */
export const spendSize = (t: OutputType) => (IS_WITNESS[t] ? 32 + 4 + 1 + Math.floor(107 / 4) + 4 : 32 + 4 + 1 + 107 + 4);

/** Sama dengan GetDustThreshold: ceil(feerate_sat_per_kvB × (ukuran output + input) / 1000). OP_RETURN = 0. */
export function dustThreshold(t: OutputType, relayFeeSatPerKvB = DUST_RELAY_FEE): { threshold: number; outSize: number; inSize: number } {
  if (t === "op_return") return { threshold: 0, outSize: outputSize(t), inSize: 0 };
  const outSize = outputSize(t);
  const inSize = spendSize(t);
  return { threshold: Math.ceil((relayFeeSatPerKvB * (outSize + inSize)) / 1000), outSize, inSize };
}

/** Nilai bersih bila koin senilai `value` dibelanjakan pada fee rate tertentu (sat/vB) dengan ukuran input `inVsize`. */
export const netValue = (value: number, feeRateSatVb: number, inVsize: number) => value - Math.ceil(feeRateSatVb * inVsize);

/** vsize input nyata yang umum (dibulatkan ke atas), untuk membandingkan biaya belanja. */
export const TYPICAL_INPUT_VSIZE: Record<Exclude<OutputType, "op_return" | "p2sh" | "p2wsh">, number> = { p2pkh: 148, p2wpkh: 68, p2tr: 58 };

// ---------- Kapasitas on-chain ----------
export const MAX_BLOCK_WEIGHT = 4_000_000;

export interface Throughput {
  txPerBlock: number;
  tps: number;
  txPerDay: number;
  storagePerYearGB: number;
  peoplePerMonth: number; // berapa orang yang bisa membuat `txPerPersonMonth` transaksi on-chain per bulan
}

/**
 * Hitungan kasar kapasitas: berapa transaksi muat bila semua blok penuh dengan transaksi berukuran rata-rata.
 * `avgBlockMB` = ukuran blok terserialisasi rata-rata untuk perkiraan penyimpanan (≤ 4 MB pada batas weight saat ini).
 */
export function throughput(weightLimit: number, avgTxVsize: number, avgBlockMB: number, txPerPersonMonth: number, spacing = TARGET_SPACING): Throughput {
  if (weightLimit <= 0 || avgTxVsize <= 0 || spacing <= 0) throw new Error("parameter harus positif");
  const txPerBlock = Math.floor(weightLimit / 4 / avgTxVsize);
  const blocksPerDay = 86400 / spacing;
  const txPerDay = txPerBlock * blocksPerDay;
  return {
    txPerBlock,
    tps: txPerBlock / spacing,
    txPerDay,
    storagePerYearGB: (avgBlockMB * 1e6 * blocksPerDay * 365.25) / 1e9,
    peoplePerMonth: txPerPersonMonth > 0 ? (txPerDay * 30) / txPerPersonMonth : Infinity,
  };
}
