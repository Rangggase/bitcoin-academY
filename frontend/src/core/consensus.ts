// Aturan konsensus Modul 1 Mahir: penyesuaian kesulitan, subsidi/halving, dan peluang serangan rantai.
// Rumus retarget dan subsidi mengikuti Bitcoin Core (pow.cpp CalculateNextWorkRequired, validation.cpp GetBlockSubsidy)
// dan diuji dengan vektor resmi pow_tests.cpp. Peluang serangan mengikuti whitepaper bagian 11.
import { bitsToTarget, targetToBits } from "./pow";

export const TARGET_SPACING = 600; // detik per blok (10 menit)
export const RETARGET_INTERVAL = 2016; // blok per periode
export const TARGET_TIMESPAN = TARGET_SPACING * RETARGET_INTERVAL; // 1.209.600 dtk = 14 hari
export const HALVING_INTERVAL = 210_000;
export const COIN = 100_000_000n;
export const INITIAL_SUBSIDY = 50n * COIN;
/** powLimit mainnet: 0x00000000ffff…ff (2^224 − 1). Bentuk compact-nya 0x1d00ffff. */
export const MAINNET_POW_LIMIT = (1n << 224n) - 1n;

export interface RetargetInput {
  oldBits: number;
  /** Waktu blok pertama periode (tinggi kelipatan 2016). */
  firstTime: number;
  /** Waktu blok terakhir periode (tinggi kelipatan 2016 + 2015). */
  lastTime: number;
  powLimit?: bigint;
}

export interface RetargetResult {
  actualTimespan: number; // sebelum dibatasi (bisa negatif: waktu blok hanya wajib > median 11 blok sebelumnya)
  usedTimespan: number; // sesudah dibatasi ke [T/4, 4T]
  clamped: "bawah" | "atas" | null;
  oldTarget: bigint;
  newTarget: bigint; // sudah dibulatkan ke bentuk compact (yang benar-benar tertulis di header)
  newBits: number;
  hitPowLimit: boolean;
  /** Perubahan kesulitan: kesulitan baru / kesulitan lama (> 1 berarti lebih sulit). */
  difficultyRatio: number;
}

/** Sama dengan CalculateNextWorkRequired di Bitcoin Core (mainnet, tanpa aturan khusus testnet). */
export function retarget(inp: RetargetInput): RetargetResult {
  const powLimit = inp.powLimit ?? MAINNET_POW_LIMIT;
  const actual = inp.lastTime - inp.firstTime;
  let used = actual;
  let clamped: RetargetResult["clamped"] = null;
  if (used < TARGET_TIMESPAN / 4) { used = TARGET_TIMESPAN / 4; clamped = "bawah"; }
  if (used > TARGET_TIMESPAN * 4) { used = TARGET_TIMESPAN * 4; clamped = "atas"; }
  const oldTarget = bitsToTarget(inp.oldBits);
  let t = (oldTarget * BigInt(used)) / BigInt(TARGET_TIMESPAN);
  const hitPowLimit = t > powLimit;
  if (hitPowLimit) t = powLimit;
  const newBits = targetToBits(t);
  const newTarget = bitsToTarget(newBits);
  return { actualTimespan: actual, usedTimespan: used, clamped, oldTarget, newTarget, newBits, hitPowLimit, difficultyRatio: ratio(oldTarget, newTarget) };
}

/** oldTarget / newTarget sebagai angka biasa (presisi cukup untuk tampilan). */
function ratio(a: bigint, b: bigint): number {
  if (b === 0n) return Infinity;
  const scale = 1_000_000_000n;
  return Number((a * scale) / b) / Number(scale);
}

/** Tinggi blok tempat penyesuaian berikutnya berlaku (kelipatan 2016 berikutnya). */
export const nextRetargetHeight = (height: number) => (Math.floor(height / RETARGET_INTERVAL) + 1) * RETARGET_INTERVAL;

// ---------- Subsidi dan halving ----------
/** Sama dengan GetBlockSubsidy: 50 BTC digeser kanan sebanyak jumlah halving; nol setelah 64 halving. */
export function blockSubsidy(height: number): bigint {
  if (!Number.isInteger(height) || height < 0) throw new Error("tinggi blok harus bilangan bulat ≥ 0");
  const halvings = Math.floor(height / HALVING_INTERVAL);
  if (halvings >= 64) return 0n;
  return INITIAL_SUBSIDY >> BigInt(halvings);
}

export interface Era {
  era: number; // 0 = sebelum halving pertama
  startHeight: number;
  endHeight: number;
  subsidy: bigint; // sat per blok
  issued: bigint; // sat yang dicetak selama era ini
  cumulative: bigint; // total sat sampai akhir era
}

/** Semua era bersubsidi (subsidi > 0). Era ke-33 dan seterusnya bersubsidi nol. */
export function eras(): Era[] {
  const out: Era[] = [];
  let cumulative = 0n;
  for (let e = 0; ; e++) {
    const subsidy = blockSubsidy(e * HALVING_INTERVAL);
    if (subsidy === 0n) break;
    const issued = subsidy * BigInt(HALVING_INTERVAL);
    cumulative += issued;
    out.push({ era: e, startHeight: e * HALVING_INTERVAL, endHeight: (e + 1) * HALVING_INTERVAL - 1, subsidy, issued, cumulative });
  }
  return out;
}

/** Total sat yang dicetak oleh subsidi dari blok 0 sampai `height` (inklusif). Batas atas teoretis, lihat catatan di UI. */
export function issuedThrough(height: number): bigint {
  if (!Number.isInteger(height) || height < 0) throw new Error("tinggi blok harus bilangan bulat ≥ 0");
  let total = 0n;
  for (const e of eras()) {
    if (height < e.startHeight) break;
    const last = Math.min(height, e.endHeight);
    total += e.subsidy * BigInt(last - e.startHeight + 1);
  }
  return total;
}

export const MAX_SUPPLY_SAT = 2_099_999_997_690_000n;

/** Format sat menjadi BTC tanpa kehilangan presisi (titik desimal gaya id-ID memakai koma). */
export function formatBtc(sat: bigint): string {
  const neg = sat < 0n;
  const v = neg ? -sat : sat;
  const whole = (v / COIN).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const frac = (v % COIN).toString().padStart(8, "0").replace(/0+$/, "");
  return `${neg ? "−" : ""}${whole}${frac ? "," + frac : ""} BTC`;
}

// ---------- Serangan rantai (whitepaper bagian 11) ----------
/**
 * Peluang penyerang dengan porsi hashrate q pernah menyusul rantai jujur setelah penerima menunggu z konfirmasi.
 * Model Nakamoto: kemajuan penyerang selama z blok jujur didekati distribusi Poisson (λ = z·q/p), lalu peluang
 * menyusul defisit sisa memakai “gambler's ruin” (q/p)^defisit. Jika q ≥ p hasilnya 1 (pasti menyusul).
 */
export function attackerSuccess(q: number, z: number): number {
  if (!(q >= 0 && q <= 1) || !Number.isInteger(z) || z < 0) throw new Error("q harus 0..1 dan z bilangan bulat ≥ 0");
  const p = 1 - q;
  if (q >= p) return 1;
  const lambda = z * (q / p);
  let sum = 1;
  let poisson = Math.exp(-lambda);
  for (let k = 0; k <= z; k++) {
    if (k > 0) poisson *= lambda / k;
    sum -= poisson * (1 - Math.pow(q / p, z - k));
  }
  return Math.max(0, sum);
}

/** Konfirmasi minimum agar attackerSuccess < batas (mis. 0,001 seperti tabel whitepaper). null jika q ≥ 0,5. */
export function confirmationsFor(q: number, limit = 0.001, maxZ = 400): number | null {
  if (q >= 0.5) return null;
  for (let z = 0; z <= maxZ; z++) if (attackerSuccess(q, z) < limit) return z;
  return null;
}

/** Generator acak deterministik (mulberry32): simulasi bisa diulang dengan benih yang sama. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * SIMULASI Monte Carlo balapan yang sama. Berbeda dari rumus Nakamoto: kemajuan penyerang selama z blok jujur
 * diambil per blok (binomial negatif), bukan pendekatan Poisson. Penyerang “menyusul” bila selisihnya mencapai 0;
 * balapan dianggap gagal bila tertinggal lebih dari `giveUp` blok (peluang sisa sangat kecil, dicatat sebagai batas).
 */
export function simulateAttack(q: number, z: number, trials: number, seed: number, giveUp = 60): { successes: number; trials: number; rate: number } {
  if (!(q > 0 && q < 1)) throw new Error("q harus di antara 0 dan 1");
  const rnd = mulberry32(seed);
  let successes = 0;
  for (let t = 0; t < trials; t++) {
    let honest = 0;
    let attacker = 0;
    while (honest < z) (rnd() < q ? attacker++ : honest++);
    let deficit = z - attacker;
    let steps = 0;
    while (deficit > 0 && deficit <= giveUp && steps < 100_000) {
      deficit += rnd() < q ? -1 : 1;
      steps++;
    }
    if (deficit <= 0) successes++;
  }
  return { successes, trials, rate: successes / trials };
}

// ---------- Blok stale karena keterlambatan propagasi ----------
export interface StaleSim {
  blocks: number;
  forks: number; // kejadian dua blok bersaing di tinggi yang sama
  staleRate: number;
  theory: number; // perkiraan: 2·s·(1−s)·(1 − e^(−d/600))
}

/**
 * SIMULASI sederhana: dua kelompok penambang (porsi s dan 1−s), waktu antarblok eksponensial rata-rata 600 dtk.
 * Jika blok berikutnya ditemukan kelompok LAIN dalam d detik (sebelum blok pertama sampai kepadanya),
 * terjadi fork dan salah satu blok akhirnya menjadi stale.
 */
export function simulateStale(blocks: number, delaySec: number, share: number, seed: number): StaleSim {
  const rnd = mulberry32(seed);
  let forks = 0;
  let prevMiner = rnd() < share ? 0 : 1;
  for (let i = 1; i < blocks; i++) {
    const gap = -Math.log(1 - rnd()) * TARGET_SPACING;
    const miner = rnd() < share ? 0 : 1;
    if (gap < delaySec && miner !== prevMiner) forks++;
    prevMiner = miner;
  }
  const theory = 2 * share * (1 - share) * (1 - Math.exp(-delaySec / TARGET_SPACING));
  return { blocks, forks, staleRate: forks / blocks, theory };
}
