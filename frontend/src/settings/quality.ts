// Tingkat kualitas scene 3D: deteksi awal dan gubernur yang menurunkan kualitas bila FPS di bawah target.
import type { QualityChoice } from "./store";

export type QualityLevel = "high" | "medium" | "low" | "off";

export interface QualityParams {
  dprMax: number;
  mapPoints: number;
  nodes: number;
  arcs: number;
  packets: number;
  bloom: boolean;
  vignette: boolean;
  grain: boolean;
  chromatic: boolean;
  transmission: boolean;
  targetFps: number; // di bawah ini selama 2 detik → turun satu tingkat
}

export const QUALITY: Record<Exclude<QualityLevel, "off">, QualityParams> = {
  high: { dprMax: 2, mapPoints: 20000, nodes: 24, arcs: 40, packets: 400, bloom: true, vignette: true, grain: true, chromatic: true, transmission: true, targetFps: 50 },
  medium: { dprMax: 1.5, mapPoints: 10000, nodes: 16, arcs: 24, packets: 150, bloom: true, vignette: true, grain: false, chromatic: false, transmission: false, targetFps: 40 },
  low: { dprMax: 1, mapPoints: 4000, nodes: 8, arcs: 10, packets: 40, bloom: false, vignette: true, grain: false, chromatic: false, transmission: false, targetFps: 26 },
};
export const LOWER: Record<QualityLevel, QualityLevel> = { high: "medium", medium: "low", low: "low", off: "off" };

export interface DeviceInfo {
  webgl: boolean;
  width: number;
  cores: number;
  coarsePointer: boolean; // layar sentuh utama (ponsel/tablet)
  rendererName: string; // dari WEBGL_debug_renderer_info bila tersedia, "" bila tidak
}

const SOFTWARE = /swiftshader|llvmpipe|software|basic render/i;

/** Pilihan pengguna → tingkat awal. "auto" memakai sifat perangkat; tanpa WebGL selalu "off". */
export function initialQuality(choice: QualityChoice, d: DeviceInfo): QualityLevel {
  if (!d.webgl || choice === "off") return "off";
  if (choice !== "auto") return choice;
  if (SOFTWARE.test(d.rendererName)) return "off"; // renderer perangkat lunak terlalu lambat untuk scene 3D
  if (d.coarsePointer || d.width < 768) return "low";
  if (d.cores > 0 && d.cores <= 4) return "medium";
  if (/intel|iris|uhd|adreno|mali|apple gpu/i.test(d.rendererName)) return "medium";
  return "high";
}

/**
 * Gubernur kualitas: menerima durasi tiap frame. Bila rata-rata FPS jendela 2 detik di bawah target tingkat saat ini,
 * kembalikan tingkat lebih rendah. Hanya TURUN otomatis: FPS dibatasi vsync sehingga "ruang lebih" tidak dapat diukur
 * dengan andal; menaikkan kualitas dilakukan pengguna lewat pengaturan (mencegah naik-turun berulang).
 * Setelah turun, gubernur menunggu `cooldownMs` sebelum menilai lagi.
 */
export class QualityGovernor {
  private frames: { t: number; dt: number }[] = [];
  private holdUntil = 0;

  constructor(public level: QualityLevel, private windowMs = 2000, private cooldownMs = 4000) {}

  /** dt = durasi frame (ms), now = waktu (ms). Mengembalikan tingkat baru bila berubah, null bila tidak. */
  frame(dt: number, now: number): QualityLevel | null {
    if (this.level === "off" || this.level === "low") return null;
    if (now < this.holdUntil) return null;
    if (dt > 250) { this.frames = []; return null; } // jeda panjang (tab berpindah, debugger): abaikan
    this.frames.push({ t: now, dt });
    while (this.frames.length && now - this.frames[0].t > this.windowMs) this.frames.shift();
    const span = this.frames.length ? now - this.frames[0].t : 0;
    if (span < this.windowMs * 0.9) return null; // belum cukup data
    const avg = this.frames.reduce((a, f) => a + f.dt, 0) / this.frames.length;
    const fps = 1000 / avg;
    if (fps >= QUALITY[this.level as Exclude<QualityLevel, "off">].targetFps) return null;
    this.level = LOWER[this.level];
    this.frames = [];
    this.holdUntil = now + this.cooldownMs;
    return this.level;
  }

  /** Dipanggil saat render berhenti (scene diam): jangan menilai jeda sebagai frame lambat. */
  reset(): void {
    this.frames = [];
  }
}
