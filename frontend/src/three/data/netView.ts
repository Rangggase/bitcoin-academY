// Ubah keadaan SIMULASI jaringan (netSim) menjadi data tampilan publik untuk ruang 3D Modul 1 Mahir. Murni dan dites.
// Pohon blok: jalur 0 = rantai aktif Node Anda; cabang lain mendapat jalur ±1, ±2, ±3 menurut urutan muncul.
import { MAX_SUPPLY_SAT, eras } from "../../core/consensus";
import type { HalvingEraView, NetBlockView, NetView } from "./levelViews";
import { type NetSim, NODE_LABEL, RING, chainTo, mempoolOf } from "./netSim";

export const WINDOW = 8;
export const HALVING_ERAS = 10;
const LANES = [1, -1, 2, -2, 3, -3];

export function laneBlocks(s: NetSim, window = WINDOW): NetBlockView[] {
  const active = new Set(chainTo(s, s.nodes.anda.tip));
  const seen = new Set(s.nodes.anda.seen);
  const all = Object.values(s.blocks);
  const maxH = Math.max(...all.map((b) => b.height));
  const inWin = all.filter((b) => b.height > maxH - window).sort((a, b) => a.height - b.height || a.minedAt - b.minedAt || a.id.localeCompare(b.id));
  const lane = new Map<string, number>();
  const childTaken = new Set<string>();
  let next = 0;
  const lane0 = new Set<number>(); // tinggi yang sudah terisi di jalur 0
  for (const b of inWin) if (active.has(b.id)) lane0.add(b.height);
  for (const b of inWin) {
    if (active.has(b.id)) { lane.set(b.id, 0); continue; }
    // Blok yang belum sampai ke Node Anda tetapi memperpanjang rantai aktifnya tetap di jalur 0 (bukan cabang).
    if (!seen.has(b.id) && b.parent !== null && lane.get(b.parent) === 0 && !lane0.has(b.height)) { lane.set(b.id, 0); lane0.add(b.height); continue; }
    const pl = b.parent !== null ? lane.get(b.parent) : undefined;
    if (pl !== undefined && pl !== 0 && !childTaken.has(b.parent!)) { lane.set(b.id, pl); childTaken.add(b.parent!); continue; }
    lane.set(b.id, LANES[Math.min(next++, LANES.length - 1)]);
  }
  const chains = RING.map((n) => new Set(chainTo(s, s.nodes[n].tip)));
  return inWin.map((b) => ({
    id: b.id, parent: b.parent, height: b.height, miner: b.miner, lane: lane.get(b.id)!, active: active.has(b.id),
    status: active.has(b.id) ? "aktif" : seen.has(b.id) ? "stale" : "belum-sampai",
    holders: chains.filter((c) => c.has(b.id)).length, ntx: b.txs.length - 1,
  }));
}

export function halvingEras(n = HALVING_ERAS): HalvingEraView[] {
  return eras().slice(0, n).map((e) => ({
    era: e.era, start: e.startHeight, subsidyBtc: Number(e.subsidy) / 1e8,
    cumulativePct: Number((e.cumulative * 1_000_000n) / MAX_SUPPLY_SAT) / 10_000,
  }));
}

export function netView(s: NetSim, mode: NetView["mode"], stepMs: number, halvingHeight: number): NetView {
  const andaTip = s.nodes.anda.tip;
  const last = [...s.reorgs].reverse().find((r) => r.node === "anda") ?? null;
  return {
    kind: "net", mode, tick: s.tick, stepMs,
    nodes: RING.map((n) => ({ id: n, label: NODE_LABEL[n], miner: n === "A" || n === "B", tip: s.nodes[n].tip, height: s.blocks[s.nodes[n].tip].height, mempool: mempoolOf(s, n).slice(-24), splitSide: s.nodes[n].tip !== andaTip })),
    blocks: laneBlocks(s),
    waves: s.wave.map((w) => ({ ...w, miner: s.blocks[w.id].miner })),
    reorg: last ? { key: `${last.tick}:${last.disconnected.join(",")}`, node: last.node, disconnected: last.disconnected, connected: last.connected, returned: last.returned } : null,
    halving: { height: halvingHeight, eras: halvingEras() },
  };
}
