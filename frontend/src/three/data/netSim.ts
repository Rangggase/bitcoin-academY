// SIMULASI jaringan Modul 1 Mahir: enam node dalam cincin, jeda propagasi per sambungan, mempool per node, fork, dan
// reorganisasi. Aturannya sama dengan core/forksim.ts (dan Bitcoin Core): setiap node mengikuti rantai dengan kerja
// terbanyak; bila seri, ujung yang lebih dulu diterima tetap dipakai (first-seen). Setiap blok di sini bernilai kerja
// yang sama, jadi "terberat" = "terpanjang". Waktu SIMULASI dalam langkah (tick), jauh lebih cepat dari 10 menit/blok,
// supaya fork terlihat. Deterministik: benih yang sama memberi jalannya yang sama.
import { mulberry32 } from "../../core/consensus";

export type NetNodeId = "A" | "n1" | "anda" | "n2" | "B" | "n3";
export type MinerId = "A" | "B";
/** Urutan cincin: A – anda – n1 – B – n2 – n3 – A. Penambang A dan B berseberangan (3 lompatan); Node Anda 1 lompatan dari A, 2 dari B. */
export const RING: NetNodeId[] = ["A", "anda", "n1", "B", "n2", "n3"];
export const NODE_LABEL: Record<NetNodeId, string> = { A: "Penambang A", n1: "Node 1", anda: "Node Anda", n2: "Node 2", B: "Penambang B", n3: "Node 3" };
export const MINERS: MinerId[] = ["A", "B"];
/** Porsi hashrate (SIMULASI). */
export const SHARE: Record<MinerId, number> = { A: 0.55, B: 0.45 };
/** Peluang SALAH SATU penambang menemukan blok per langkah (rata-rata ±1 blok tiap 7 langkah). */
export const BLOCK_RATE = 0.14;
/** Peluang transaksi baru muncul di node acak per langkah. */
export const TX_RATE = 0.9;
export const MAX_BLOCK_TXS = 6;

export interface NetBlock { id: string; parent: string | null; height: number; miner: MinerId | "genesis"; txs: string[]; minedAt: number }
interface Msg { kind: "blk" | "tx"; id: string; to: NetNodeId; from: NetNodeId; at: number; seq: number }
export interface NetReorg { node: NetNodeId; tick: number; depth: number; disconnected: string[]; connected: string[]; returned: string[]; lostCoinbase: string[] }
export interface NodeState {
  tip: string;
  seen: string[]; // blok, urutan diterima (first-seen)
  txs: string[]; // transaksi yang diketahui (lewat relay atau dari isi blok)
  orphans: string[]; // blok yang induknya belum dikenal (jarang: headers-first)
}
export interface NetSim {
  tick: number;
  delay: number; // langkah per sambungan
  blocks: Record<string, NetBlock>;
  nodes: Record<NetNodeId, NodeState>;
  inflight: Msg[];
  counters: Record<MinerId, number>;
  txCount: number;
  rand: () => number;
  seq: number;
  reorgs: NetReorg[];
  /** Jejak sambungan yang dilewati pesan blok pada langkah terakhir (untuk animasi gelombang). */
  wave: { from: NetNodeId; to: NetNodeId; id: string; at: number; sent: number }[];
}

export const neighbors = (n: NetNodeId): NetNodeId[] => {
  const i = RING.indexOf(n);
  return [RING[(i + RING.length - 1) % RING.length], RING[(i + 1) % RING.length]];
};
/** Jumlah lompatan terpendek antara dua node di cincin. */
export const hops = (a: NetNodeId, b: NetNodeId) => { const d = Math.abs(RING.indexOf(a) - RING.indexOf(b)); return Math.min(d, RING.length - d); };

export function newNet(seed = 1, delay = 2): NetSim {
  const nodes = Object.fromEntries(RING.map((n): [NetNodeId, NodeState] => [n, { tip: "G", seen: ["G"], txs: [], orphans: [] }])) as Record<NetNodeId, NodeState>;
  return {
    tick: 0, delay, blocks: { G: { id: "G", parent: null, height: 0, miner: "genesis", txs: ["coinbase-G"], minedAt: 0 } },
    nodes, inflight: [], counters: { A: 0, B: 0 }, txCount: 0, rand: mulberry32(seed), seq: 0, reorgs: [], wave: [],
  };
}

export function chainTo(s: NetSim, id: string): string[] {
  const out: string[] = [];
  for (let cur: string | null = id; cur; cur = s.blocks[cur].parent) out.push(cur);
  return out.reverse();
}
const work = (s: NetSim, id: string) => s.blocks[id].height + 1;
export function activeTxs(s: NetSim, n: NetNodeId): Set<string> {
  return new Set(chainTo(s, s.nodes[n].tip).flatMap((b) => s.blocks[b].txs));
}
/** Mempool node: transaksi yang ia ketahui tetapi belum ada di rantai aktifnya (urutan diketahui). Coinbase tidak pernah masuk mempool. */
export function mempoolOf(s: NetSim, n: NetNodeId): string[] {
  const act = activeTxs(s, n);
  return s.nodes[n].txs.filter((t) => !t.startsWith("coinbase-") && !act.has(t));
}
/** Blok yang dikenal node tetapi tidak di rantai aktifnya. */
export function staleOf(s: NetSim, n: NetNodeId): string[] {
  const act = new Set(chainTo(s, s.nodes[n].tip));
  return s.nodes[n].seen.filter((b) => !act.has(b));
}
export const converged = (s: NetSim) => RING.every((n) => s.nodes[n].tip === s.nodes.anda.tip) && !s.inflight.some((m) => m.kind === "blk");
/** Ujung-ujung yang sedang diikuti node (lebih dari satu = jaringan sedang terbelah). */
export const tips = (s: NetSim) => [...new Set(RING.map((n) => s.nodes[n].tip))];

function send(s: NetSim, kind: Msg["kind"], id: string, from: NetNodeId, except?: NetNodeId) {
  for (const to of neighbors(from)) {
    if (to === except) continue;
    s.inflight.push({ kind, id, to, from, at: s.tick + s.delay, seq: s.seq++ });
    if (kind === "blk") s.wave.push({ from, to, id, at: s.tick + s.delay, sent: s.tick });
  }
}

function learnTx(s: NetSim, n: NetNodeId, id: string): boolean {
  const st = s.nodes[n];
  if (st.txs.includes(id)) return false;
  st.txs.push(id);
  return true;
}

/** Node menerima blok: simpan, pilih ujung kerja terbanyak (seri → first-seen), catat reorg, teruskan ke tetangga. */
function receiveBlock(s: NetSim, n: NetNodeId, id: string, from?: NetNodeId): void {
  const st = s.nodes[n];
  if (st.seen.includes(id) || st.orphans.includes(id)) return;
  const b = s.blocks[id];
  if (b.parent && !st.seen.includes(b.parent)) { st.orphans.push(id); return; }
  st.seen.push(id);
  for (const t of b.txs) learnTx(s, n, t);
  const old = st.tip;
  if (work(s, id) > work(s, old)) {
    const oldChain = chainTo(s, old), newChain = chainTo(s, id);
    let c = 0;
    while (c < oldChain.length && c < newChain.length && oldChain[c] === newChain[c]) c++;
    const disconnected = oldChain.slice(c), connected = newChain.slice(c);
    st.tip = id;
    if (disconnected.length) {
      const nowActive = new Set(newChain.flatMap((x) => s.blocks[x].txs));
      const dTxs = disconnected.flatMap((x) => s.blocks[x].txs);
      s.reorgs.push({ node: n, tick: s.tick, depth: disconnected.length, disconnected, connected,
        returned: dTxs.filter((t) => !t.startsWith("coinbase-") && !nowActive.has(t)), lostCoinbase: dTxs.filter((t) => t.startsWith("coinbase-")) });
    }
  }
  send(s, "blk", id, n, from);
  // Yatim yang induknya baru tiba.
  for (const o of [...st.orphans]) if (s.blocks[o].parent === id) { st.orphans = st.orphans.filter((x) => x !== o); receiveBlock(s, n, o); }
}

/** Penambang menemukan blok di atas ujung yang ia lihat, memuat transaksi tertua di mempool-nya. */
export function mineBlock(s: NetSim, miner: MinerId): NetBlock {
  const parent = s.nodes[miner].tip;
  const id = `${miner}${++s.counters[miner]}`;
  const b: NetBlock = { id, parent, height: s.blocks[parent].height + 1, miner, txs: [`coinbase-${id}`, ...mempoolOf(s, miner).slice(0, MAX_BLOCK_TXS)], minedAt: s.tick };
  s.blocks[id] = b;
  receiveBlock(s, miner, id);
  return b;
}

/** Transaksi baru muncul di sebuah node lalu menyebar. */
export function newTx(s: NetSim, at: NetNodeId): string {
  const id = `tx${++s.txCount}`;
  learnTx(s, at, id);
  send(s, "tx", id, at);
  return id;
}

export interface StepOptions { mining?: boolean; traffic?: boolean }
/** Satu langkah waktu: kirimkan pesan yang tiba, lalu (opsional) transaksi baru dan penambangan acak. */
export function step(s: NetSim, o: StepOptions = {}): { mined: string[] } {
  s.tick++;
  s.wave = s.wave.filter((w) => w.at >= s.tick);
  const due = s.inflight.filter((m) => m.at <= s.tick);
  s.inflight = s.inflight.filter((m) => m.at > s.tick);
  // Dalam satu langkah: blok rendah dulu, lalu urutan kirim (supaya first-seen deterministik).
  due.sort((a, b) => (a.kind === b.kind ? 0 : a.kind === "tx" ? -1 : 1) || (a.kind === "blk" ? s.blocks[a.id].height - s.blocks[b.id].height : 0) || a.seq - b.seq);
  for (const m of due) {
    if (m.kind === "tx") { if (learnTx(s, m.to, m.id)) send(s, "tx", m.id, m.to, m.from); }
    else receiveBlock(s, m.to, m.id, m.from);
  }
  const mined: string[] = [];
  if (o.traffic !== false && s.rand() < TX_RATE) newTx(s, RING[Math.floor(s.rand() * RING.length)]);
  if (o.mining !== false && s.rand() < BLOCK_RATE) mined.push(mineBlock(s, s.rand() < SHARE.A ? "A" : "B").id);
  return { mined };
}

/** Skenario fork: Penambang A dan B sama-sama menemukan blok di langkah yang sama, di atas ujung masing-masing. */
export function forkNow(s: NetSim): [string, string] {
  return [mineBlock(s, "A").id, mineBlock(s, "B").id];
}

/** Jalankan tanpa penambangan dan tanpa transaksi baru sampai semua pesan blok tiba (maks. `limit` langkah). */
export function settle(s: NetSim, limit = 40): void {
  for (let i = 0; i < limit && s.inflight.some((m) => m.kind === "blk"); i++) step(s, { mining: false, traffic: false });
}

export interface NetStats { mined: number; stale: number; reorgs: number; deepest: number; split: boolean }
export function netStats(s: NetSim): NetStats {
  const mined = Object.keys(s.blocks).length - 1;
  return { mined, stale: staleOf(s, "anda").length, reorgs: s.reorgs.length, deepest: s.reorgs.reduce((a, r) => Math.max(a, r.depth), 0), split: tips(s).length > 1 };
}
