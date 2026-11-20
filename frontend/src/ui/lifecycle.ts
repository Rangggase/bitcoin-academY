// Halaman yang memegang sumber daya (scene 3D, timer, pendengar global) mendaftarkan pembersihnya di sini.
// main.ts memanggil leavePage() sebelum merender halaman berikutnya.
let cleanup: (() => void) | null = null;

export function onLeave(fn: () => void): void {
  cleanup = fn;
}

export function leavePage(): void {
  const f = cleanup;
  cleanup = null;
  f?.();
}
