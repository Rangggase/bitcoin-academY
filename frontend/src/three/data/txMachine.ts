// Tata letak dan linimasa "mesin transaksi" (visual Modul 3 Menengah). Murni, hanya data publik.
// Kiri: koin dompet; antrean: koin input terpilih; tengah: mesin; kanan: output baru; atas: penambang (tujuan fee).
// Setelah transaksi tersusun, linimasa 0..1 diputar: input masuk mesin dan dilebur, output keluar, serpihan fee terbang.
import { coinScale } from "../../core/utxo";
import type { MachineView } from "./levelViews";

export const MACHINE = { x: 0, y: 0, half: 1.05 };
export const MINER = { x: 0, y: 3.1 };
const WALLET_X = -5.4, QUEUE_X = -2.75, OUT_X = 2.9;
const R_MAX = 0.8;

export interface MachineItem {
  key: string; // "w:<id>", "in:<i>", "out:<i>" (dipakai untuk label, sorotan, dan klik)
  id: string; // identitas objek: koin tetap objek yang sama saat pindah dari dompet ke antrean
  kind: "wallet" | "input" | "pay" | "change";
  value: number;
  txid: string | null;
  from: { x: number; y: number; r: number };
  to: { x: number; y: number; r: number };
  window: [number, number]; // bagian linimasa saat item bergerak dari `from` ke `to`
}

/** Fase linimasa (0..1). Dipakai juga oleh teks status agar label sama dengan gambar. */
export const PHASE = { masuk: [0, 0.35], lebur: [0.3, 0.6], keluar: [0.55, 0.9], fee: [0.6, 1] } as const;

function column(n: number, x: number, maxCell: number, span: number): { x: number; y: number; cell: number }[] {
  const cols = n > 6 ? 2 : 1;
  const rows = Math.ceil(n / cols);
  const cell = Math.min(maxCell, span / Math.max(1, rows));
  return Array.from({ length: n }, (_, i) => {
    const r = Math.floor(i / cols), c = i % cols;
    return { x: x + (cols === 2 ? (c - 0.5) * cell : 0), y: ((rows - 1) / 2 - r) * cell, cell };
  });
}

export function machineLayout(v: MachineView): MachineItem[] {
  const all = [...v.wallet.map((c) => c.value), ...v.inputs.map((c) => c.value), ...v.outs.map((o) => o.value)];
  const max = Math.max(1, ...all);
  const R = (value: number, cell: number) => Math.min(coinScale(value, max) * R_MAX, cell * 0.46);
  const built = v.state === "tersusun" || v.state === "tidak-valid" || v.state === "tersiar";
  const out: MachineItem[] = [];
  column(v.wallet.length, WALLET_X, 1.7, 5.6).forEach((p, i) => {
    const c = v.wallet[i];
    const at = { x: p.x, y: p.y, r: R(c.value, p.cell) };
    out.push({ key: `w:${c.id}`, id: c.id, kind: "wallet", value: c.value, txid: c.txid, from: at, to: at, window: [0, 0] });
  });
  column(v.inputs.length, QUEUE_X, 1.9, 5.6).forEach((p, i) => {
    const c = v.inputs[i];
    const queued = { x: p.x, y: p.y, r: R(c.value, p.cell) };
    // Masuk berurutan, lalu mengecil di dalam mesin (dilebur).
    const s = PHASE.masuk[0] + (i / Math.max(1, v.inputs.length)) * 0.1;
    out.push({ key: `in:${i}`, id: c.id, kind: "input", value: c.value, txid: c.txid, from: queued, to: built ? { x: MACHINE.x, y: MACHINE.y, r: 0.05 } : queued, window: [s, PHASE.masuk[1]] });
  });
  if (built) {
    column(v.outs.length, OUT_X, 2.1, 5.6).forEach((p, i) => {
      const o = v.outs[i];
      out.push({ key: `out:${i}`, id: `out:${i}:${o.role}`, kind: o.role, value: o.value, txid: null, from: { x: MACHINE.x, y: MACHINE.y, r: 0.05 }, to: { x: p.x, y: p.y, r: R(o.value, p.cell) }, window: [PHASE.keluar[0] + i * 0.05, PHASE.keluar[1]] });
    });
  }
  return out;
}

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
/** Posisi item pada linimasa `p` (0..1). */
export function itemAt(it: MachineItem, p: number): { x: number; y: number; r: number } {
  const [a, b] = it.window;
  const k = b <= a ? 1 : ease(Math.min(1, Math.max(0, (p - a) / (b - a))));
  return { x: it.from.x + (it.to.x - it.from.x) * k, y: it.from.y + (it.to.y - it.from.y) * k, r: it.from.r + (it.to.r - it.from.r) * k };
}

/** Pendaran inti mesin: naik saat koin dilebur, turun setelah output keluar. 0..1. */
export function meltGlow(p: number): number {
  const [a, b] = PHASE.lebur;
  if (p <= a || p >= 1) return 0;
  if (p < b) return (p - a) / (b - a);
  return Math.max(0, 1 - (p - b) / (1 - b));
}

/** Kekekalan nilai: jumlah input = jumlah output + fee (bila transaksi tersusun). */
export function conserved(v: MachineView): boolean {
  if (v.fee === null) return false;
  return v.inputs.reduce((a, c) => a + c.value, 0) === v.outs.reduce((a, o) => a + o.value, 0) + v.fee;
}
