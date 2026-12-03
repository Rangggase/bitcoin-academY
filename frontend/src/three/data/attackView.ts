// Ubah keadaan SIMULASI serangan (attackSim) menjadi data tampilan publik untuk ruang 3D Modul 1 Expert. Murni, dites.
import { selfishRevenue } from "../../core/security";
import { type AtkBlock, type DoubleSpend, type Selfish, raceExact, selfishShare } from "./attackSim";
import type { AtkBarView, AtkBlockView, AttackView } from "./levelViews";

/** Jumlah kolom tinggi blok yang digambar (jendela bergeser ke kanan). */
export const COLS = 10;

export function laneOf(b: AtkBlock): number {
  if (b.status === "utama") return 0;
  if (b.status === "yatim") return b.owner === "penyerang" ? -2 : 2;
  return b.owner === "penyerang" ? -1 : 1;
}

export function windowBlocks(all: AtkBlock[], cols = COLS): AtkBlockView[] {
  const maxH = Math.max(...all.map((b) => b.height));
  const minH = maxH - cols + 1;
  return all.filter((b) => b.height >= minH).map((b) => ({ id: b.id, owner: b.owner, height: b.height, lane: laneOf(b), status: b.status, tx: b.tx }));
}

export interface ObservedRaces { wins: number; total: number }

export function doubleView(s: DoubleSpend, observed: ObservedRaces): AttackView {
  const pay = s.pub[0] ?? null;
  const exact = raceExact(s.q, s.z, true);
  const bars: AtkBarView[] = [
    { key: "hash", label: "Hashrate penyerang", short: "hashrate", pct: s.q * 100, tone: "danger" },
    { key: "exact", label: "Peluang berhasil (hitungan pasti)", short: "peluang", pct: exact * 100, tone: "orange" },
  ];
  if (observed.total > 0) bars.push({ key: "obs", label: `Balapan teramati (${observed.wins}/${observed.total})`, short: "teramati", pct: (observed.wins / observed.total) * 100, tone: "cyan" });
  return {
    kind: "attack", scenario: "double", step: s.step, share: s.q,
    blocks: windowBlocks([...s.main, ...s.pub, ...s.priv]),
    merchant: { block: pay?.id ?? null, conf: s.pub.length, z: s.z, delivered: s.delivered !== null, voided: s.outcome === "menang" },
    outcome: s.outcome, tie: false, bars, fairPct: null,
    eventKey: `${s.race}:${s.outcome ?? "-"}`,
  };
}

export function selfishView(s: Selfish): AttackView {
  const share = selfishShare(s);
  const bars: AtkBarView[] = [
    { key: "hash", label: "Hashrate pool", short: "hashrate", pct: s.alpha * 100, tone: "danger" },
    { key: "share", label: "Porsi blok pool (SIMULASI)", short: "porsi blok", pct: share * 100, tone: "orange" },
    { key: "formula", label: "Rumus Eyal & Sirer", short: "rumus", pct: selfishRevenue(s.alpha, s.gamma) * 100, tone: "cyan" },
  ];
  return {
    kind: "attack", scenario: "selfish", step: s.step, share: s.alpha,
    blocks: windowBlocks([...s.main, ...s.orphans, ...s.pub, ...s.priv]),
    merchant: null, outcome: null, tie: s.tie, bars, fairPct: s.alpha * 100,
    eventKey: `${s.main.at(-1)!.id}:${s.orphans.at(-1)?.id ?? "-"}`,
  };
}
