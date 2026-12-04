// Halaman yang memegang sumber daya (scene 3D, timer, pendengar global) mendaftarkan pembersihnya di sini.
// main.ts memanggil leavePage() sebelum merender halaman berikutnya.
let cleanup: (() => void) | null = null;

export function onLeave(fn: () => void): void {
  cleanup = fn;
}

/**
 * Cakupan pembersih widget. Widget mendaftarkan pembersihnya (lepas langganan sesi, pendengar global, timer) lewat
 * onDispose() saat dibangun; pembersih dijalankan ketika widget dibuang:
 * - widget yang disimpan di cache level (pages.ts) dibuang saat pengguna MENINGGALKAN level itu;
 * - widget lain dibuang saat halaman berikutnya dirender (leavePage).
 * Sebelumnya widget melepas langganannya sendiri hanya bila menerima pemberitahuan setelah terlepas dari DOM; tanpa
 * pemberitahuan itu setiap kunjungan menahan satu salinan halaman lama (terukur ±0,6 MB per 16 level, bagian 14j).
 */
export type Scope = Set<() => void>;
let building: Scope | null = null;
const renderScope: Scope = new Set();

/** Bangun sesuatu dengan pembersih yang didaftarkan ke `scope` (bukan ke cakupan render). */
export function withScope<T>(scope: Scope, build: () => T): T {
  const prev = building;
  building = scope;
  try {
    return build();
  } finally {
    building = prev;
  }
}

/** Daftarkan pembersih milik widget yang sedang dibangun. */
export function onDispose(fn: () => void): void {
  (building ?? renderScope).add(fn);
}

/** Jalankan semua pembersih dalam cakupan lalu kosongkan. Satu pembersih yang gagal tidak menghentikan yang lain. */
export function disposeScope(scope: Scope): void {
  const fns = [...scope];
  scope.clear();
  let err: unknown = null;
  for (const f of fns) {
    try {
      f();
    } catch (e) {
      err ??= e;
    }
  }
  if (err) throw err;
}

export function leavePage(): void {
  const f = cleanup;
  cleanup = null;
  try {
    f?.();
  } finally {
    disposeScope(renderScope);
  }
}
