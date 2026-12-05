// SIMULASI Modul 1 Expert: "jaringan jujur vs penyerang", langkah demi langkah. Satu langkah = satu blok ditemukan,
// oleh penyerang dengan peluang q (porsi hashrate-nya) atau oleh jaringan jujur dengan peluang p = 1 − q. Ini model
// yang sama dengan whitepaper bagian 11 dan makalah Eyal & Sirer; waktu antarblok tidak dimodelkan.
//
//  Double spend: penyerang membayar toko (tx-bayar, masuk blok jujur pertama) sambil diam-diam menambang cabang
//  sendiri yang memuat tx-balik (koin yang sama kembali ke dirinya). Toko mengirim barang setelah z konfirmasi.
//  Cabang rahasia dirilis bila SUDAH lebih panjang (kerja lebih banyak) daripada cabang jujur; seri tidak cukup,
//  karena node tetap di ujung yang lebih dulu diterima.
//
//  Selfish mining: mesin keadaan Algoritma 1 Eyal & Sirer, persis seperti core/security.simulateSelfish (urutan acak
//  dan cara menghitung pendapatan sama; dites), tetapi dengan blok eksplisit supaya bisa digambar: rahasia, sudah
//  dipublikasikan, masuk rantai utama, atau yatim (orphan).
import { mulberry32 } from "../../core/consensus";

export type Owner = "jujur" | "penyerang";
export type AtkStatus = "utama" | "rahasia" | "publik" | "yatim";
export interface AtkBlock { id: string; owner: Owner | "awal"; height: number; status: AtkStatus; tx: "tx-bayar" | "tx-balik" | null }

/** Batas "menyerah": penyerang tertinggal lebih dari ini setelah barang dikirim (peluang menyusul (q/p)^61, diabaikan). */
export const GIVE_UP = 60;
const BASE_LEN = 3;
/**
 * Log kejadian dibatasi: tampilan hanya memakai 6 baris terakhir. Tanpa batas, simulasi yang dibiarkan berjalan
 * ("Jalankan" atau "+1.000 blok cepat") menumpuk satu baris per langkah selamanya (bagian 17 tahap 5).
 * Dipangkas berkala ke LOG_KEEP baris terakhir, jadi panjangnya selalu di antara LOG_KEEP dan 2 × LOG_KEEP.
 */
export const LOG_KEEP = 50;
function addLog(s: { log: string[] }, line: string): void {
  s.log.push(line);
  if (s.log.length > LOG_KEEP * 2) s.log.splice(0, s.log.length - LOG_KEEP);
}


const baseChain = (): AtkBlock[] => Array.from({ length: BASE_LEN }, (_, i) => ({ id: `U${i + 1}`, owner: "awal" as const, height: i + 1, status: "utama" as const, tx: null }));

// ---------------------------------------------------------------- Double spend
export interface DoubleSpend {
  kind: "double";
  q: number;
  z: number;
  rand: () => number;
  step: number;
  main: AtkBlock[];
  pub: AtkBlock[]; // cabang jujur sejak blok dasar
  priv: AtkBlock[]; // cabang rahasia penyerang sejak blok dasar
  delivered: number | null; // langkah saat toko mengirim barang
  outcome: null | "menang" | "gagal";
  race: number; // nomor balapan (mulai 1)
  seq: { jujur: number; penyerang: number };
  history: { wins: number; total: number };
  log: string[];
}

export function newDoubleSpend(q: number, z: number, seed = 7): DoubleSpend {
  if (!(q > 0 && q < 1)) throw new Error("q harus di antara 0 dan 1");
  if (!Number.isInteger(z) || z < 0) throw new Error("z harus bilangan bulat ≥ 0");
  const s: DoubleSpend = { kind: "double", q, z, rand: mulberry32(seed), step: 0, main: baseChain(), pub: [], priv: [], delivered: null, outcome: null, race: 1, seq: { jujur: 0, penyerang: 0 }, history: { wins: 0, total: 0 }, log: [] };
  startRace(s);
  return s;
}

function startRace(s: DoubleSpend) {
  s.pub = [];
  s.priv = [];
  s.outcome = null;
  s.delivered = null;
  addLog(s, `Balapan ${s.race}: penyerang menyiarkan tx-bayar ke toko dan diam-diam mulai menambang tx-balik.`);
  if (s.z === 0) { s.delivered = s.step; addLog(s, "Toko menerima 0 konfirmasi: barang langsung dikirim."); }
}

const tipHeight = (s: { main: AtkBlock[] }) => s.main[s.main.length - 1].height;

/** Satu blok ditemukan. Tidak berbuat apa-apa bila balapan sudah selesai (pakai nextRace). */
export function stepDouble(s: DoubleSpend): void {
  if (s.outcome) return;
  s.step++;
  const base = tipHeight(s);
  if (s.rand() < s.q) {
    const b: AtkBlock = { id: `P${++s.seq.penyerang}`, owner: "penyerang", height: base + s.priv.length + 1, status: "rahasia", tx: s.priv.length === 0 ? "tx-balik" : null };
    s.priv.push(b);
  } else {
    const b: AtkBlock = { id: `J${++s.seq.jujur}`, owner: "jujur", height: base + s.pub.length + 1, status: "publik", tx: s.pub.length === 0 ? "tx-bayar" : null };
    s.pub.push(b);
    if (s.delivered === null && s.pub.length >= s.z) { s.delivered = s.step; addLog(s, `tx-bayar mendapat ${s.z} konfirmasi: toko mengirim barang.`); }
  }
  if (s.delivered !== null && s.priv.length > s.pub.length) {
    // Rilis: cabang penyerang lebih panjang, semua node beralih (reorg). tx-bayar bentrok dengan tx-balik → batal.
    for (const b of s.priv) b.status = "utama";
    for (const b of s.pub) b.status = "yatim";
    s.outcome = "menang";
    s.history.wins++;
    s.history.total++;
    addLog(s, `Penyerang merilis ${s.priv.length} blok rahasia (lebih panjang dari ${s.pub.length} blok jujur). Reorg: tx-bayar batal karena bentrok dengan tx-balik; barang sudah terkirim.`);
  } else if (s.delivered !== null && s.pub.length - s.priv.length > GIVE_UP) {
    giveUp(s, `tertinggal lebih dari ${GIVE_UP} blok`);
  }
}

function giveUp(s: DoubleSpend, why: string) {
  for (const b of s.priv) b.status = "yatim";
  for (const b of s.pub) b.status = "utama";
  s.outcome = "gagal";
  s.history.total++;
  addLog(s, `Penyerang menyerah (${why}). ${s.priv.length} blok rahasianya terbuang beserta hadiahnya; tx-bayar tetap sah.`);
}

/** Langkah terus sampai balapan selesai (menang, atau tertinggal > GIVE_UP). */
export function finishRace(s: DoubleSpend, limit = 100_000): void {
  for (let i = 0; i < limit && !s.outcome; i++) stepDouble(s);
}

/** Bekukan cabang pemenang ke rantai utama, lalu mulai balapan baru dari ujungnya. */
export function nextRace(s: DoubleSpend): void {
  if (!s.outcome) return;
  const winner = s.outcome === "menang" ? s.priv : s.pub;
  s.main = [...s.main, ...winner.map((b) => ({ ...b, status: "utama" as const }))].slice(-BASE_LEN);
  s.race++;
  startRace(s);
}

/**
 * Peluang PASTI double spend berhasil pada model ini (tanpa batas menyerah). Selama jaringan jujur menemukan z blok,
 * banyaknya blok penyerang m berdistribusi binomial negatif: C(m+z−1, m)·p^z·q^m. Setelah itu selisihnya adalah
 * jalan acak; peluang menyusul dari defisit d adalah (q/p)^d (gambler's ruin).
 *  strict = true: penyerang harus LEBIH panjang (d + 1 langkah), aturan node sungguhan dan simulasi di sini.
 *  strict = false: cukup sama panjang ("menyusul"), versi yang dipakai whitepaper (dengan pendekatan Poisson).
 */
export function raceExact(q: number, z: number, strict = true): number {
  if (!(q >= 0 && q <= 1) || !Number.isInteger(z) || z < 0) throw new Error("q harus 0..1 dan z bilangan bulat ≥ 0");
  const p = 1 - q;
  if (q >= p) return 1;
  if (q === 0) return 0;
  const r = q / p;
  const extra = strict ? 1 : 0;
  let nb = Math.pow(p, z); // m = 0
  let fail = 0;
  const top = strict ? z : z - 1; // m di atas ini: penyerang sudah unggul cukup saat barang dikirim → pasti berhasil
  for (let m = 0; m <= top; m++) {
    if (m > 0) nb *= (q * (m + z - 1)) / m;
    fail += nb * (1 - Math.pow(r, z - m + extra));
  }
  return Math.min(1, Math.max(0, 1 - fail));
}

/** Monte Carlo balapan dengan aturan yang sama persis dengan stepDouble (lebih panjang, menyerah > GIVE_UP). */
export function raceMany(q: number, z: number, trials: number, seed: number): { wins: number; trials: number; rate: number } {
  const rnd = mulberry32(seed);
  let wins = 0;
  for (let t = 0; t < trials; t++) {
    let pub = 0, priv = 0, delivered = z === 0;
    for (;;) {
      if (rnd() < q) priv++;
      else { pub++; if (pub >= z) delivered = true; }
      if (delivered && priv > pub) { wins++; break; }
      if (delivered && pub - priv > GIVE_UP) break;
    }
  }
  return { wins, trials, rate: wins / trials };
}

// ---------------------------------------------------------------- Selfish mining
export interface Selfish {
  kind: "selfish";
  alpha: number;
  gamma: number;
  rand: () => number;
  step: number;
  main: AtkBlock[]; // jendela rantai utama yang sudah pasti
  pub: AtkBlock[]; // cabang jujur yang sedang bersaing (sejak blok dasar)
  priv: AtkBlock[]; // cabang pool (rahasia atau sudah dipublikasikan, belum pasti)
  orphans: AtkBlock[]; // yatim terbaru (untuk gambar)
  tie: boolean;
  seq: { jujur: number; penyerang: number };
  pool: number; honest: number; orphH: number; orphP: number;
  log: string[];
}

export function newSelfish(alpha: number, gamma: number, seed = 7): Selfish {
  if (!(alpha > 0 && alpha < 0.5) || !(gamma >= 0 && gamma <= 1)) throw new Error("α harus 0..0,5 dan γ 0..1");
  return { kind: "selfish", alpha, gamma, rand: mulberry32(seed), step: 0, main: baseChain(), pub: [], priv: [], orphans: [], tie: false, seq: { jujur: 0, penyerang: 0 }, pool: 0, honest: 0, orphH: 0, orphP: 0, log: [] };
}

const MAIN_KEEP = 16, ORPH_KEEP = 16;
function settle(s: Selfish, winners: AtkBlock[], losers: AtkBlock[]) {
  for (const b of winners) b.status = "utama";
  for (const b of losers) b.status = "yatim";
  s.main = [...s.main, ...winners].slice(-MAIN_KEEP);
  s.orphans = [...s.orphans, ...losers].slice(-ORPH_KEEP);
  s.pub = [];
  s.priv = [];
}

export function stepSelfish(s: Selfish): void {
  s.step++;
  const base = tipHeight(s);
  const poolBlock = (published: boolean): AtkBlock => ({ id: `S${++s.seq.penyerang}`, owner: "penyerang", height: base + s.priv.length + 1, status: published ? "publik" : "rahasia", tx: null });
  const honestBlock = (h: number): AtkBlock => ({ id: `J${++s.seq.jujur}`, owner: "jujur", height: h, status: "publik", tx: null });
  if (s.rand() < s.alpha) {
    if (s.tie) {
      // Pool menambang di atas blok rilisnya dan langsung mempublikasikan: cabang pool menang.
      const b = poolBlock(true);
      s.priv.push(b);
      s.pool += 2; s.orphH += 1; s.tie = false;
      addLog(s, `Langkah ${s.step}: pool menemukan ${b.id} saat seri dan langsung merilisnya. Cabang pool menang; ${s.pub.map((x) => x.id).join(", ")} yatim.`);
      settle(s, s.priv, s.pub);
    } else {
      const b = poolBlock(false);
      s.priv.push(b);
      addLog(s, `Langkah ${s.step}: pool menemukan ${b.id} dan menyimpannya (rahasia). Unggul ${s.priv.length - s.pub.length}.`);
    }
    return;
  }
  if (s.tie) {
    // Seri: γ dari penambang jujur menambang di atas blok pool, sisanya di atas blok jujur.
    if (s.rand() < s.gamma) {
      const p1 = s.priv[0];
      const b = honestBlock(p1.height + 1);
      s.pool += 1; s.honest += 1; s.orphH += 1; s.tie = false;
      addLog(s, `Langkah ${s.step}: penambang jujur menemukan ${b.id} di atas ${p1.id} (porsi γ). ${p1.id} dan ${b.id} masuk rantai utama; ${s.pub[0].id} yatim.`);
      settle(s, [p1, b], s.pub);
    } else {
      const h1 = s.pub[0];
      const b = honestBlock(h1.height + 1);
      s.honest += 2; s.orphP += 1; s.tie = false;
      addLog(s, `Langkah ${s.step}: penambang jujur menemukan ${b.id} di atas ${h1.id}. Cabang jujur menang; ${s.priv[0].id} milik pool yatim.`);
      settle(s, [h1, b], s.priv);
    }
    return;
  }
  const lead = s.priv.length - s.pub.length;
  const b = honestBlock(base + s.pub.length + 1);
  if (lead === 0) {
    s.honest += 1;
    addLog(s, `Langkah ${s.step}: penambang jujur menemukan ${b.id}; pool tidak punya blok rahasia, ikut menambang di atasnya.`);
    settle(s, [b], []);
  } else if (lead === 1) {
    s.pub.push(b);
    s.priv[0].status = "publik";
    s.tie = true;
    addLog(s, `Langkah ${s.step}: penambang jujur menemukan ${b.id}; pool merilis ${s.priv[0].id}. Seri: dua cabang sepanjang 1 bersaing.`);
  } else if (lead === 2) {
    s.pub.push(b);
    for (const x of s.priv) x.status = "publik";
    s.pool += 2; s.orphH += 1;
    addLog(s, `Langkah ${s.step}: penambang jujur menemukan ${b.id}; pool merilis semua (${s.priv.length} blok, lebih panjang). Reorg: ${s.pub.map((x) => x.id).join(", ")} yatim.`);
    settle(s, s.priv, s.pub);
  } else {
    s.pub.push(b);
    const next = s.priv.find((x) => x.status === "rahasia")!;
    next.status = "publik";
    s.pool += 1; s.orphH += 1;
    addLog(s, `Langkah ${s.step}: penambang jujur menemukan ${b.id}; pool merilis ${next.id} dan tetap unggul ${lead - 1}.`);
  }
}

/** Porsi blok pool di antara blok yang sudah dihitung (sama dengan SelfishSim.share). */
export const selfishShare = (s: Selfish) => (s.pool + s.honest ? s.pool / (s.pool + s.honest) : 0);
