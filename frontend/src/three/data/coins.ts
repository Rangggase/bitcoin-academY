// Tata letak koin UTXO untuk visual Modul 3 Pemula. Murni dan hanya data PUBLIK (nilai, konfirmasi, txid).
// Diameter koin mengikuti nilai (skala logaritmik); TEBAL semua koin sama, jadi tinggi tumpukan = jumlah koin, bukan nilai.
import { coinScale } from "../../core/utxo";
import type { CoinView } from "./levelViews";

export const MAX_COINS = 24; // sisanya dihitung di saldo tetapi tidak digambar (UI menyebutkannya)
export const COIN_R = 0.9; // jari-jari koin terbesar

export type CoinGroup = "dompet" | "input" | "output" | "penambang";
export interface PlacedCoin {
  key: string; // "coin:<id>", "out:pay", "out:change", "out:fee"
  role: "coin" | "pay" | "change" | "fee";
  group: CoinGroup;
  value: number;
  x: number;
  y: number;
  z: number;
  r: number;
  flat: boolean; // rebah (tumpukan) atau tegak menghadap kamera
  muted: boolean; // diredupkan: koin lain sedang difokuskan, atau koin tidak ikut dibayarkan
}

const THICK = 0.34;
/** Jarak vertikal antar koin di tumpukan; merapat bila koin banyak agar tumpukan tetap masuk layar. */
export const stackStep = (n: number): number => Math.min(THICK + 0.07, 4.6 / Math.max(1, n));
/** Tebal koin saat rebah (tidak boleh melebihi jarak tumpukan). */
export const coinThickness = (n: number): number => Math.min(THICK, stackStep(n) * 0.84);

const gridCols = (n: number): number => (n <= 3 ? n : n <= 8 ? 4 : n <= 15 ? 5 : 6);

/** Susun `items` dalam grid berpusat di (cx, cy); jari-jari dikecilkan bila selnya sempit. */
function grid(items: { r: number }[], cols: number, cell: number, cx: number, cy: number): { x: number; y: number; r: number }[] {
  const rows = Math.ceil(items.length / Math.max(1, cols));
  const k = Math.min(1, (cell * 0.46) / COIN_R);
  return items.map((it, i) => {
    const row = Math.floor(i / cols);
    const inRow = row === rows - 1 ? items.length - row * cols : cols;
    return { x: cx + ((i % cols) - (inRow - 1) / 2) * cell, y: cy + ((rows - 1) / 2 - row) * cell, r: it.r * k };
  });
}

export const GROUP_X: Record<CoinGroup, number> = { dompet: -2.65, input: 0, output: 2.65, penambang: 0 };

export function coinLayout(v: CoinView): PlacedCoin[] {
  const coins = v.coins.slice(0, MAX_COINS);
  const max = Math.max(1, ...coins.map((c) => c.value));
  const items = coins.map((c) => ({ c, r: coinScale(c.value, max) * COIN_R }));
  const out: PlacedCoin[] = [];
  if (v.mode === "tumpuk") {
    // Terbesar di dasar, seperti menumpuk koin sungguhan.
    const sorted = [...items].sort((a, b) => b.c.value - a.c.value);
    const step = stackStep(sorted.length);
    sorted.forEach((it, i) => out.push({ key: `coin:${it.c.id}`, role: "coin", group: "dompet", value: it.c.value, x: 0, y: (i - (sorted.length - 1) / 2) * step, z: 0, r: it.r, flat: true, muted: v.focus !== null && v.focus !== it.c.id }));
    return out;
  }
  if (v.mode === "pisah") {
    grid(items, gridCols(items.length), 2.1, 0, 0).forEach((p, i) => {
      const id = items[i].c.id;
      const on = v.focus === id;
      out.push({ key: `coin:${id}`, role: "coin", group: "dompet", value: items[i].c.value, x: p.x, y: p.y, z: on ? 1 : 0, r: p.r, flat: false, muted: v.focus !== null && !on });
    });
    return out;
  }
  // bayar: kiri = tetap di dompet, tengah = input (dihabiskan utuh), kanan = output baru
  const picked = new Set(v.picked);
  const place = (list: typeof items, group: CoinGroup, muted: boolean) => {
    if (!list.length) return;
    const cols = Math.ceil(Math.sqrt(list.length));
    const cell = Math.min(1.9, 2.3 / cols);
    grid(list, cols, cell, GROUP_X[group], 0).forEach((p, i) => out.push({ key: `coin:${list[i].c.id}`, role: "coin", group, value: list[i].c.value, x: p.x, y: p.y, z: 0, r: p.r, flat: false, muted }));
  };
  place(items.filter((it) => !picked.has(it.c.id)), "dompet", true);
  place(items.filter((it) => picked.has(it.c.id)), "input", false);
  if (v.plan) {
    const outs: { role: "pay" | "change"; value: number }[] = [{ role: "pay", value: v.plan.payment }];
    if (v.plan.change > 0) outs.push({ role: "change", value: v.plan.change });
    const top = Math.max(max, v.plan.payment, v.plan.change);
    outs.forEach((o, i) => out.push({ key: `out:${o.role}`, role: o.role, group: "output", value: o.value, x: GROUP_X.output, y: outs.length === 1 ? 0 : 1.35 - i * 2.7, z: 0, r: coinScale(o.value, top) * COIN_R, flat: false, muted: false }));
    if (v.plan.fee > 0) out.push({ key: "out:fee", role: "fee", group: "penambang", value: v.plan.fee, x: GROUP_X.penambang, y: -2.35, z: 0, r: 0.45, flat: false, muted: false });
  }
  return out;
}

export interface Bounds { minX: number; maxX: number; minY: number; maxY: number }
export function coinBounds(p: PlacedCoin[]): Bounds {
  if (!p.length) return { minX: -1.5, maxX: 1.5, minY: -1, maxY: 1 };
  return {
    minX: Math.min(...p.map((c) => c.x - c.r)), maxX: Math.max(...p.map((c) => c.x + c.r)),
    minY: Math.min(...p.map((c) => c.y - (c.flat ? THICK / 2 : c.r))), maxY: Math.max(...p.map((c) => c.y + (c.flat ? THICK / 2 : c.r))),
  };
}
