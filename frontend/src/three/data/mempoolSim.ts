// SIMULASI mempool skala kecil untuk visual Modul 3 Mahir: transaksi menunggu, diurutkan menurut fee rate, ditambang
// ke blok, lalu konfirmasi menumpuk. Aturan RBF/CPFP memakai fungsi nyata dari core/rbfcpfp. Murni dan deterministik
// (benih acak di dalam keadaan), tanpa jaringan dan tanpa kunci. Bukan data jaringan.
import { type Rule, INCREMENTAL_RELAY_NEW, checkReplacement, cpfpChildFee, packageRate } from "../../core/rbfcpfp";

/** Kapasitas blok SIMULASI (vbyte). Blok asli ±1.000.000 vbyte; di sini diperkecil agar setiap transaksi terlihat. */
export const SIM_BLOCK_VSIZE = 20_000;
export const YOUR_VSIZE = 141; // 1 input P2WPKH → 2 output P2WPKH
export const CHILD_VSIZE = 110; // 1 input P2WPKH → 1 output P2WPKH
export const MAX_PROJECTED = 6;
export const MAX_RATE = 200;
/** Batas mempool SIMULASI (seperti -maxmempool): bila penuh, transaksi bertarif terendah dibuang. */
export const MEMPOOL_LIMIT = SIM_BLOCK_VSIZE * 8;

export type TxKind = "lain" | "anda" | "anak";
export interface SimTx { id: string; rate: number; vsize: number; fee: number; kind: TxKind; parent: string | null; signals: boolean }
export interface SimBlock { height: number; ids: string[]; n: number; vsize: number; minRate: number; maxRate: number; yours: boolean }
export type Traffic = "sepi" | "normal" | "sibuk";
export interface RbfAttempt { ok: boolean; rules: Rule[]; fromRate: number; toRate: number }
export interface CpfpInfo { parentFee: number; childFee: number; childRate: number; pkgRate: number; target: number }
export interface SimState {
  rng: number;
  next: number; // nomor id berikutnya
  traffic: Traffic;
  mempool: SimTx[];
  chain: SimBlock[];
  yours: string | null; // id transaksi Anda saat ini (berubah setelah RBF)
  yoursHeight: number | null; // tinggi blok yang memuat transaksi Anda
  replaced: string[]; // id transaksi Anda yang sudah diganti (RBF)
  evicted: string[]; // id yang terusir oleh penggantian terakhir (mis. anak CPFP)
  lastMined: SimBlock | null;
  rbf: RbfAttempt | null;
  cpfp: CpfpInfo | null;
}

// ---------- Acak deterministik (mulberry32) ----------
function rand(s: SimState): number {
  let t = (s.rng = (s.rng + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const gauss = (s: SimState) => Math.sqrt(-2 * Math.log(1 - rand(s))) * Math.cos(2 * Math.PI * rand(s));
const MEDIAN: Record<Traffic, number> = { sepi: 1.6, normal: 4, sibuk: 14 };
const ARRIVE: Record<Traffic, number> = { sepi: 0.55, normal: 0.95, sibuk: 1.5 }; // × kapasitas blok per blok
const SIZES = [110, 141, 141, 141, 166, 208, 250, 380];

function randomTx(s: SimState): SimTx {
  const rate = Math.min(MAX_RATE, Math.max(1, Math.round(Math.exp(Math.log(MEDIAN[s.traffic]) + 0.85 * gauss(s)) * 10) / 10));
  const vsize = SIZES[Math.floor(rand(s) * SIZES.length)];
  return { id: `t${s.next++}`, rate, vsize, fee: Math.round(rate * vsize), kind: "lain", parent: null, signals: rand(s) < 0.7 };
}
const clone = (s: SimState): SimState => ({ ...s, mempool: [...s.mempool], chain: [...s.chain], replaced: [...s.replaced], evicted: [] });

export function newSim(seed = 7, traffic: Traffic = "normal"): SimState {
  const s: SimState = { rng: seed, next: 1, traffic, mempool: [], chain: [], yours: null, yoursHeight: null, replaced: [], evicted: [], lastMined: null, rbf: null, cpfp: null };
  let v = 0;
  while (v < SIM_BLOCK_VSIZE * 2.6) { const t = randomTx(s); s.mempool.push(t); v += t.vsize; }
  for (let h = 0; h < 3; h++) s.chain.push({ height: 840_000 + h, ids: [], n: 0, vsize: 0, minRate: 0, maxRate: 0, yours: false });
  return s;
}

// ---------- Paket: induk + anak ditambang bersama (fee rate leluhur) ----------
export interface Unit { ids: string[]; rate: number; vsize: number; fee: number }
export function units(mempool: SimTx[]): Unit[] {
  const child = new Map(mempool.filter((t) => t.parent).map((t) => [t.parent!, t]));
  const out: Unit[] = [];
  for (const t of mempool) {
    if (t.parent) continue; // anak ikut unit induknya
    const c = child.get(t.id);
    if (c && packageRate(t.fee, t.vsize, c.fee, c.vsize) > t.fee / t.vsize) out.push({ ids: [t.id, c.id], rate: packageRate(t.fee, t.vsize, c.fee, c.vsize), vsize: t.vsize + c.vsize, fee: t.fee + c.fee });
    else {
      out.push({ ids: [t.id], rate: t.fee / t.vsize, vsize: t.vsize, fee: t.fee });
      if (c) out.push({ ids: [c.id], rate: c.fee / c.vsize, vsize: c.vsize, fee: c.fee }); // sederhana: anak bertarif rendah menyusul
    }
  }
  return out.sort((a, b) => b.rate - a.rate || (a.ids[0] < b.ids[0] ? -1 : 1));
}

export interface Projected { ids: string[]; n: number; vsize: number; minRate: number; maxRate: number }
/** Blok proyeksi: isi blok dari fee rate tertinggi sampai penuh, berulang (seperti blok proyeksi explorer). */
export function project(mempool: SimTx[]): Projected[] {
  const out: Projected[] = [];
  let cur: Projected = { ids: [], n: 0, vsize: 0, minRate: Infinity, maxRate: 0 };
  for (const u of units(mempool)) {
    if (cur.vsize + u.vsize > SIM_BLOCK_VSIZE && cur.n) { out.push(cur); cur = { ids: [], n: 0, vsize: 0, minRate: Infinity, maxRate: 0 }; if (out.length >= MAX_PROJECTED) break; }
    cur.ids.push(...u.ids); cur.n += u.ids.length; cur.vsize += u.vsize; cur.minRate = Math.min(cur.minRate, u.rate); cur.maxRate = Math.max(cur.maxRate, u.rate);
  }
  if (cur.n && out.length < MAX_PROJECTED) out.push(cur);
  return out;
}
/** Indeks blok proyeksi (0 = berikutnya) untuk tiap id, atau tidak ada bila di luar proyeksi. */
export function projectionIndex(mempool: SimTx[]): Map<string, number> {
  const m = new Map<string, number>();
  project(mempool).forEach((b, i) => { for (const id of b.ids) m.set(id, i); });
  return m;
}

export const yourTx = (s: SimState): SimTx | null => s.mempool.find((t) => t.id === s.yours) ?? null;
export const confirmations = (s: SimState): number => (s.yoursHeight === null ? 0 : s.chain[s.chain.length - 1].height - s.yoursHeight + 1);

/** Siarkan transaksi Anda (SIMULASI) dengan fee rate tertentu. */
export function broadcast(s0: SimState, rate: number, signals: boolean): SimState {
  if (s0.yours !== null && s0.yoursHeight === null) return s0; // masih ada transaksi Anda yang menunggu
  const s = clone(s0);
  s.yoursHeight = null;
  s.replaced = [];
  const fee = Math.ceil(rate * YOUR_VSIZE);
  const tx: SimTx = { id: `a${s.next++}`, rate: fee / YOUR_VSIZE, vsize: YOUR_VSIZE, fee, kind: "anda", parent: null, signals };
  s.mempool.push(tx);
  s.yours = tx.id;
  s.rbf = null;
  s.cpfp = null;
  return s;
}

/** Tambang satu blok: isi blok proyeksi pertama keluar dari mempool; transaksi baru berdatangan. */
export function mine(s0: SimState): SimState {
  const s = clone(s0);
  const p = project(s.mempool)[0];
  const tip = s.chain[s.chain.length - 1].height;
  const ids = new Set(p?.ids ?? []);
  const block: SimBlock = { height: tip + 1, ids: [...ids], n: ids.size, vsize: p?.vsize ?? 0, minRate: p ? p.minRate : 0, maxRate: p ? p.maxRate : 0, yours: !!s.yours && ids.has(s.yours) };
  s.mempool = s.mempool.filter((t) => !ids.has(t.id));
  s.chain.push(block);
  if (block.yours) s.yoursHeight = block.height;
  s.lastMined = block;
  let v = 0;
  const target = SIM_BLOCK_VSIZE * ARRIVE[s.traffic] * (0.8 + rand(s) * 0.4);
  while (v < target) { const t = randomTx(s); s.mempool.push(t); v += t.vsize; }
  // Mempool penuh: buang transaksi lain bertarif terendah. (Di node sungguhan transaksi Anda pun bisa terbuang;
  // di SIMULASI ini transaksi Anda dan anaknya sengaja tidak dibuang agar perjalanannya tetap bisa diikuti.)
  let total = s.mempool.reduce((a, t) => a + t.vsize, 0);
  if (total > MEMPOOL_LIMIT) {
    const drop = new Set<string>();
    for (const t of [...s.mempool].filter((x) => x.kind === "lain").sort((a, b) => a.fee / a.vsize - b.fee / b.vsize)) {
      if (total <= MEMPOOL_LIMIT) break;
      drop.add(t.id);
      total -= t.vsize;
    }
    s.mempool = s.mempool.filter((t) => !drop.has(t.id));
  }
  return s;
}

/** Ganti transaksi Anda dengan fee rate lebih tinggi (BIP125 + kebijakan Bitcoin Core lewat core/rbfcpfp). */
export function replaceByFee(s0: SimState, newRate: number, fullRbf: boolean, incrementalRate = INCREMENTAL_RELAY_NEW): SimState {
  const orig = yourTx(s0);
  if (!orig) return s0;
  const s = clone(s0);
  const fee = Math.ceil(newRate * YOUR_VSIZE);
  const kids = s.mempool.filter((t) => t.parent === orig.id);
  const res = checkReplacement(
    { fee: orig.fee, vsize: orig.vsize, signals: orig.signals, inputs: ["koin-anda:0"] },
    { fee, vsize: YOUR_VSIZE, signals: orig.signals, inputs: ["koin-anda:0"] },
    { incrementalRate, newUnconfirmedInputs: false, evictions: 1 + kids.length, fullRbf },
  );
  s.rbf = { ok: res.ok, rules: res.rules, fromRate: orig.fee / orig.vsize, toRate: fee / YOUR_VSIZE };
  if (!res.ok) return s;
  // Penggantian mengusir aslinya BESERTA keturunannya (anak CPFP ikut hilang karena induknya tidak ada lagi).
  const gone = new Set([orig.id, ...kids.map((k) => k.id)]);
  s.mempool = s.mempool.filter((t) => !gone.has(t.id));
  s.replaced.push(orig.id);
  s.evicted = kids.map((k) => k.id);
  const tx: SimTx = { id: `a${s.next++}`, rate: fee / YOUR_VSIZE, vsize: YOUR_VSIZE, fee, kind: "anda", parent: null, signals: orig.signals };
  s.mempool.push(tx);
  s.yours = tx.id;
  s.cpfp = null;
  return s;
}

/** Anak membayar induk: transaksi anak dari kembalian Anda dengan fee cukup agar paket mencapai target. */
export function childPaysForParent(s0: SimState, targetRate: number): SimState {
  const parent = yourTx(s0);
  if (!parent || s0.mempool.some((t) => t.parent === parent.id)) return s0;
  const s = clone(s0);
  const childFee = cpfpChildFee({ parentFee: parent.fee, parentVsize: parent.vsize, childVsize: CHILD_VSIZE, targetRate });
  const child: SimTx = { id: `c${s.next++}`, rate: childFee / CHILD_VSIZE, vsize: CHILD_VSIZE, fee: childFee, kind: "anak", parent: parent.id, signals: true };
  s.mempool.push(child);
  s.cpfp = { parentFee: parent.fee, childFee, childRate: childFee / CHILD_VSIZE, pkgRate: packageRate(parent.fee, parent.vsize, childFee, CHILD_VSIZE), target: targetRate };
  return s;
}

export function setTraffic(s0: SimState, traffic: Traffic): SimState {
  return { ...clone(s0), traffic };
}
