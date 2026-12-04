// Web Worker lab sighash: 48 verifikasi ECDSA (6 jenis × 8 keadaan) dengan core/ec memakan ±0,5 dtk di mesin uji, lebih
// lama di ponsel; di sini halaman tidak membeku. Kunci acak sesaat dibuat dan dibuang di dalam Worker (tidak dikirim ke
// halaman). Kode perhitungan SAMA dengan versi sinkron. Tanpa jaringan, tanpa penyimpanan.
import { runSighashLabFresh } from "./sighashlab";

interface Req { id: number; scriptA: Uint8Array; scriptB: Uint8Array }
const ctx = self as unknown as { onmessage: ((e: MessageEvent<Req>) => void) | null; postMessage: (m: unknown) => void };
ctx.onmessage = (e) => {
  const { id, scriptA, scriptB } = e.data;
  try {
    ctx.postMessage({ id, r: runSighashLabFresh(scriptA, scriptB) });
  } catch (err) {
    ctx.postMessage({ id, error: err instanceof Error ? err.message : String(err) });
  }
};
