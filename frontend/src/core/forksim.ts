// SIMULASI fork dan reorganisasi rantai. Tiga “node” (Penambang A, Penambang B, Node Anda) masing-masing
// menyimpan blok yang sudah mereka terima dan memilih ujung rantai dengan total kerja terbanyak; bila seri,
// ujung yang lebih dulu diterima tetap dipakai (first-seen). Setiap blok di demo punya kerja yang sama,
// jadi “kerja terbanyak” = “terpanjang”. Di Bitcoin asli yang dibandingkan adalah total kerja (chainwork).

export type NodeId = "A" | "B" | "anda";
export type MinerId = "A" | "B";
export const PAYMENT_TX = "tx-bayar";

export interface SimBlock {
  id: string; // mis. "A1", "B2"
  parent: string | null; // null = genesis
  height: number;
  miner: MinerId | "genesis";
  txs: string[]; // coinbase + transaksi pembayaran bila belum terkonfirmasi di rantai penambang
}

export interface NodeView {
  seen: string[]; // urutan blok diterima (first-seen)
  tip: string;
}

export interface ReorgEvent {
  node: NodeId;
  depth: number; // jumlah blok yang dilepas
  disconnected: string[];
  connected: string[];
  returnedToMempool: string[]; // transaksi biasa yang kembali ke mempool (coinbase blok stale hilang)
  lostCoinbase: string[];
}

export interface ForkState {
  blocks: Record<string, SimBlock>;
  views: Record<NodeId, NodeView>;
  pending: Record<NodeId, string[]>; // blok yang sudah ditambang tetapi belum sampai ke node ini
  counters: Record<MinerId, number>;
  autoRelay: boolean;
  log: ReorgEvent[];
  /** Node yang sudah menerima transaksi pembayaran (transaksi juga butuh waktu untuk menyebar). */
  paymentAt: NodeId[];
}

const NODES: NodeId[] = ["A", "B", "anda"];

export function newForkSim(autoRelay = true): ForkState {
  const g: SimBlock = { id: "G", parent: null, height: 0, miner: "genesis", txs: ["coinbase-G"] };
  const view = (): NodeView => ({ seen: ["G"], tip: "G" });
  return {
    blocks: { G: g },
    views: { A: view(), B: view(), anda: view() },
    pending: { A: [], B: [], anda: [] },
    counters: { A: 0, B: 0 },
    autoRelay,
    log: [],
    paymentAt: [],
  };
}

/** Rantai dari genesis sampai blok `id` (inklusif). */
export function chainTo(s: ForkState, id: string): string[] {
  const out: string[] = [];
  for (let cur: string | null = id; cur; cur = s.blocks[cur].parent) out.push(cur);
  return out.reverse();
}

/** Total kerja rantai sampai `id`. Di demo setiap blok bernilai 1 kerja. */
export const chainWork = (s: ForkState, id: string) => s.blocks[id].height + 1;

/** Transaksi di rantai aktif sebuah node. */
export function activeTxs(s: ForkState, node: NodeId): Set<string> {
  return new Set(chainTo(s, s.views[node].tip).flatMap((b) => s.blocks[b].txs));
}

/** Mempool sebuah node: transaksi pembayaran yang sudah disiarkan tetapi belum ada di rantai aktifnya. */
export function mempoolOf(s: ForkState, node: NodeId): string[] {
  return s.paymentAt.includes(node) && !activeTxs(s, node).has(PAYMENT_TX) ? [PAYMENT_TX] : [];
}

/** Jumlah konfirmasi transaksi pembayaran menurut sebuah node (0 = belum masuk blok di rantai aktif). */
export function confirmations(s: ForkState, node: NodeId, tx = PAYMENT_TX): number {
  const chain = chainTo(s, s.views[node].tip);
  const idx = chain.findIndex((b) => s.blocks[b].txs.includes(tx));
  return idx < 0 ? 0 : chain.length - idx;
}

/** Blok yang diketahui sebuah node tetapi tidak ada di rantai aktifnya (stale/orphan menurut node itu). */
export function staleBlocks(s: ForkState, node: NodeId): string[] {
  const active = new Set(chainTo(s, s.views[node].tip));
  return s.views[node].seen.filter((b) => !active.has(b));
}

/**
 * Siarkan transaksi pembayaran. Dengan siaran otomatis semua node langsung menerimanya; tanpa itu transaksi baru
 * sampai ke Penambang A dan Node Anda, dan Penambang B menerimanya saat blok berikutnya disebarkan.
 */
export function broadcastPayment(s: ForkState): void {
  s.paymentAt = s.autoRelay ? [...NODES] : ["A", "anda"];
}

function receive(s: ForkState, node: NodeId, id: string): void {
  const v = s.views[node];
  if (v.seen.includes(id)) return;
  v.seen.push(id);
  const oldTip = v.tip;
  // Kerja terbanyak menang; seri → tetap di ujung yang lebih dulu diterima.
  if (chainWork(s, id) <= chainWork(s, oldTip)) return;
  const oldChain = chainTo(s, oldTip);
  const newChain = chainTo(s, id);
  let common = 0;
  while (common < oldChain.length && common < newChain.length && oldChain[common] === newChain[common]) common++;
  const disconnected = oldChain.slice(common);
  const connected = newChain.slice(common);
  v.tip = id;
  if (disconnected.length === 0) return; // perpanjangan biasa
  const nowActive = new Set(newChain.flatMap((b) => s.blocks[b].txs));
  const dTxs = disconnected.flatMap((b) => s.blocks[b].txs);
  s.log.push({
    node,
    depth: disconnected.length,
    disconnected,
    connected,
    returnedToMempool: dTxs.filter((t) => !t.startsWith("coinbase-") && !nowActive.has(t)),
    lostCoinbase: dTxs.filter((t) => t.startsWith("coinbase-")),
  });
}

/** Penambang menemukan blok di atas ujung rantai yang ia lihat. */
export function mine(s: ForkState, miner: MinerId): SimBlock {
  const parent = s.views[miner].tip;
  const n = ++s.counters[miner];
  const id = `${miner}${n}`;
  const txs = [`coinbase-${id}`];
  if (s.paymentAt.includes(miner) && !activeTxs(s, miner).has(PAYMENT_TX)) txs.push(PAYMENT_TX);
  const b: SimBlock = { id, parent, height: s.blocks[parent].height + 1, miner, txs };
  s.blocks[id] = b;
  receive(s, miner, id);
  for (const other of NODES) if (other !== miner) s.pending[other].push(id);
  if (s.autoRelay) relayAll(s);
  return b;
}

/** Kirim semua blok tertunda ke node tujuan, dalam urutan ditambang. */
export function relayAll(s: ForkState): void {
  if (s.paymentAt.length) s.paymentAt = [...NODES];
  for (const node of NODES) {
    const q = s.pending[node];
    s.pending[node] = [];
    for (const id of q) receive(s, node, id);
  }
}

/** Kirim SATU blok tertunda (yang paling awal ditambang) ke semua node yang belum menerimanya. */
export function relayNext(s: ForkState): string | null {
  const order = Object.values(s.blocks).filter((b) => b.miner !== "genesis").map((b) => b.id);
  const next = order.find((id) => NODES.some((n) => s.pending[n].includes(id)));
  if (!next) return null;
  if (s.paymentAt.length) s.paymentAt = [...NODES];
  for (const node of NODES) {
    if (!s.pending[node].includes(next)) continue;
    s.pending[node] = s.pending[node].filter((x) => x !== next);
    receive(s, node, next);
  }
  return next;
}

/** Semua node sepakat bila ujung rantainya sama. */
export const converged = (s: ForkState) => NODES.every((n) => s.views[n].tip === s.views.anda.tip);

/** Skenario siap pakai: pembayaran masuk blok A1, lalu rantai B (dua blok, tanpa pembayaran) menang. */
export function reorgScenario(): ForkState {
  const s = newForkSim(false);
  broadcastPayment(s);
  mine(s, "A");
  mine(s, "B");
  mine(s, "B");
  return s;
}
