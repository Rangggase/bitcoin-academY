// Hemat daya saat diam: keadaan loop render menurut waktu sejak aktivitas terakhir (murni, tanpa three.js).
/**
 * Hemat daya saat diam (gerak normal). Setelah IDLE_FULL_MS tanpa aktivitas, animasi ambien digambar 30 FPS; setelah
 * IDLE_STOP_MS render berhenti sampai ada aktivitas. Aktivitas = input pengguna (pointer, sentuh, roda, tombol, gulir),
 * penerbangan kamera, atau invalidate() dari ruang (data/visual berubah). Gerak dikurangi tetap render sesuai permintaan.
 */
export const IDLE_FULL_MS = 4000;
export const IDLE_STOP_MS = 15000;
export const SLOW_FRAME_MS = 1000 / 30;
export type IdleState = "aktif" | "hemat" | "diam";
/** Keadaan loop menurut waktu sejak aktivitas terakhir (ms). Murni, untuk diuji. */
export function idleState(sinceActivityMs: number, flying: boolean): IdleState {
  if (flying || sinceActivityMs < IDLE_FULL_MS) return "aktif";
  return sinceActivityMs < IDLE_STOP_MS ? "hemat" : "diam";
}
