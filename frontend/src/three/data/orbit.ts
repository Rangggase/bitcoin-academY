// Logika murni peta modul (orbit stasiun) dan penerbangan kamera antar ruang. Tanpa three.js, diuji unit.

export type LevelStatus = "selesai" | "terbuka" | "terkunci" | "belum-ada";
export const LEVEL_IDS = ["pemula", "menengah", "mahir", "expert"] as const;
export const LEVEL_NAMES: Record<(typeof LEVEL_IDS)[number], string> = { pemula: "Pemula", menengah: "Menengah", mahir: "Mahir", expert: "Expert" };

export interface StationData {
  id: "m1" | "m2" | "m3" | "m4";
  title: string;
  levels: LevelStatus[]; // 4 nilai, urut Pemula → Expert
}

/** Status level dari fakta progres: konten ada? terbuka? selesai? */
export function levelStatus(f: { hasContent: boolean; unlocked: boolean; complete: boolean }): LevelStatus {
  if (!f.hasContent) return "belum-ada";
  if (f.complete) return "selesai";
  return f.unlocked ? "terbuka" : "terkunci";
}

/** Penjelasan cara membuka level terkunci (untuk tooltip dan pembaca layar). */
export function unlockHint(levels: LevelStatus[], i: number): string {
  const s = levels[i];
  if (s === "belum-ada") return "Level ini belum dibuat. Akan terbuka setelah kontennya tersedia.";
  if (s !== "terkunci") return "";
  const prev = LEVEL_NAMES[LEVEL_IDS[i - 1]];
  return `Terkunci. Selesaikan level ${prev}: semua latihan ditandai, semua checklist dicentang, dan kuis ≥ 70%.`;
}

export function stationSummary(levels: LevelStatus[]): { done: number; total: number; text: string } {
  const done = levels.filter((s) => s === "selesai").length;
  const available = levels.filter((s) => s !== "belum-ada").length;
  return { done, total: levels.length, text: `${done} dari ${levels.length} level selesai${available < levels.length ? ` · ${levels.length - available} belum tersedia` : ""}` };
}

/** Posisi stasiun di orbit (bidang XZ), urut searah jarum jam sesuai urutan belajar, mulai dari depan kamera. */
export function stationAngle(index: number, count: number, rotation = 0): number {
  return rotation + Math.PI / 2 + (index / count) * Math.PI * 2;
}
export function stationPosition(index: number, count: number, radius: number, rotation = 0): [number, number, number] {
  const a = stationAngle(index, count, rotation);
  return [Math.cos(a) * radius, 0, Math.sin(a) * radius];
}

/** Durasi terbang: 1,2 s untuk jarak dekat, naik linear sampai 1,8 s untuk jarak ≥ 60 satuan. */
export function flightDuration(distance: number): number {
  return 1.2 + 0.6 * Math.min(1, Math.max(0, distance / 60));
}

/** Kurva Bezier kubik CSS (x1,y1,x2,y2) → fungsi easing; dipecahkan dengan Newton + biseksi (seperti browser). */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number): (t: number) => number {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const sx = (t: number) => ((ax * t + bx) * t + cx) * t;
  const sy = (t: number) => ((ay * t + by) * t + cy) * t;
  const dx = (t: number) => (3 * ax * t + 2 * bx) * t + cx;
  return (x: number) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 8; i++) {
      const e = sx(t) - x;
      const d = dx(t);
      if (Math.abs(e) < 1e-6) return sy(t);
      if (Math.abs(d) < 1e-6) break;
      t -= e / d;
    }
    let lo = 0, hi = 1;
    t = x;
    for (let i = 0; i < 40; i++) {
      const v = sx(t);
      if (Math.abs(v - x) < 1e-7) break;
      if (v < x) lo = t; else hi = t;
      t = (lo + hi) / 2;
    }
    return sy(t);
  };
}
/** Easing masuk-keluar dari token desain: cubic-bezier(0.65, 0, 0.35, 1). */
export const easeInOut = cubicBezier(0.65, 0, 0.35, 1);

type V3 = [number, number, number];
/**
 * Titik kontrol penerbangan: tengah kedua pose, diangkat dan dimundurkan sebanding jarak, agar kamera "terbang" melengkung
 * di atas ruang (bukan menembus objek). Kurva Bezier kuadrat A → C → B.
 */
export function flightControl(a: V3, b: V3): V3 {
  const d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 0.35 * d, (a[2] + b[2]) / 2 + 0.25 * d];
}
export function quadBezier(a: V3, c: V3, b: V3, t: number): V3 {
  const u = 1 - t;
  return [0, 1, 2].map((i) => u * u * a[i] + 2 * u * t * c[i] + t * t * b[i]) as V3;
}
