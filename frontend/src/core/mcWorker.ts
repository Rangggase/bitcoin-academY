// Web Worker Monte Carlo: menjalankan core/montecarlo.simulate di luar thread utama agar halaman tidak membeku
// (5.000 jalur × 260 minggu ±0,2–0,7 dtk di mesin uji, lebih lama di ponsel). Kode perhitungan SAMA dengan versi sinkron,
// jadi hasilnya identik per benih. Tanpa jaringan, tanpa penyimpanan.
import { type McInput, simulate } from "./montecarlo";

interface Req { id: number; inp: McInput }
const ctx = self as unknown as { onmessage: ((e: MessageEvent<Req>) => void) | null; postMessage: (m: unknown, t?: Transferable[]) => void };
ctx.onmessage = (e) => {
  const { id, inp } = e.data;
  try {
    const r = simulate(inp);
    ctx.postMessage({ id, r }, [r.dca.buffer, r.lump.buffer, r.kept.buffer]);
  } catch (err) {
    ctx.postMessage({ id, error: err instanceof Error ? err.message : String(err) });
  }
};
