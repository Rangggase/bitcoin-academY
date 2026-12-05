// Web Worker kriptografi widget Materi (bagian 20 tahap 5): menjalankan fungsi murni dari core/cryptoCalc atas permintaan
// halaman (core/cryptoAsync). Satu Worker untuk semua widget, sehingga tabel prakomputasi secp256k1 dibangun sekali.
// Tanpa jaringan, tanpa penyimpanan, tanpa log. Kunci demo hanya lewat di memori tab ini.
import { CALC, type CalcName } from "./cryptoCalc";

interface Req { id: number; fn: CalcName; args: unknown[] }
const ctx = self as unknown as { onmessage: ((e: MessageEvent<Req>) => void) | null; postMessage: (m: unknown) => void };
ctx.onmessage = (e) => {
  const { id, fn, args } = e.data;
  try {
    const f = CALC[fn] as (...a: unknown[]) => unknown;
    if (typeof f !== "function") throw new Error(`fungsi tidak dikenal: ${String(fn)}`);
    ctx.postMessage({ id, ok: true, r: f(...args) });
  } catch (err) {
    ctx.postMessage({ id, ok: false, error: err instanceof Error ? err.message : String(err) });
  }
};
