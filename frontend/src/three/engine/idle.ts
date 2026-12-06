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

/** Jenis `<input>` tempat pengguna mengetik teks (bukan kontrol seperti slider, checkbox, atau tombol). */
const TEXT_INPUTS = new Set(["text", "search", "number", "email", "password", "url", "tel", ""]);
export type KeyTarget = { tagName?: string; type?: string; isContentEditable?: boolean } | null;
/**
 * Apakah tombol yang ditekan di `target` dihitung sebagai aktivitas scene. Mengetik di kolom teks, textarea, atau
 * elemen contenteditable (mis. widget Materi) tidak menyentuh scene 3D, jadi tidak membangunkan render penuh 60 FPS
 * (bagian 21 tahap 5). Bila ketikan itu mengubah data yang ditampilkan visual, ruangnya tetap memanggil invalidate().
 */
export function keyWakesScene(target: KeyTarget): boolean {
  if (!target) return true;
  if (target.isContentEditable) return false;
  const tag = (target.tagName ?? "").toUpperCase();
  if (tag === "TEXTAREA") return false;
  if (tag === "INPUT") return !TEXT_INPUTS.has((target.type ?? "").toLowerCase());
  return true;
}

/**
 * Waktu "aktivitas terakhir" setelah pengguna mengetik di kolom teks (keputusan pemilik proyek, bagian 21b tahap 5):
 * scene yang sedang aktif langsung turun ke hemat (30 FPS), tanpa menunggu IDLE_FULL_MS sejak gerak pointer atau klik
 * terakhir. Mengetik tidak memperbarui aktivitas, jadi scene yang sudah hemat atau diam tetap menua menuju diam.
 */
export function typingActivity(lastActivity: number, now: number): number {
  return Math.min(lastActivity, now - IDLE_FULL_MS);
}

/**
 * Waktu aktivitas terakhir setelah invalidate(). Biasanya "sekarang" (aktif). Selama mode mengetik (tombol terakhir di
 * kolom teks, belum ada pointer/roda/sentuh/gulir sesudahnya), perubahan dari ruang atau tata letak (mis. animasi kurva
 * yang diputar ulang oleh ketikan) hanya menjaga scene di hemat: tetap tergambar 30 FPS, tidak kembali aktif 60 FPS.
 */
export function invalidateActivity(lastActivity: number, now: number, typing: boolean): number {
  return typing ? Math.max(lastActivity, now - IDLE_FULL_MS) : now;
}
