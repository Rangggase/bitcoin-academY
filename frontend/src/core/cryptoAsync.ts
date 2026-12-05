// Klien Worker kriptografi (core/cryptoWorker): `calc("ecdsaRun", …)` mengembalikan Promise berisi hasil fungsi yang sama
// di core/cryptoCalc. Bila Worker tidak tersedia atau gagal dimuat (mis. lingkungan uji), fungsi yang sama dijalankan di
// thread utama di tugas berikutnya, jadi hasilnya tetap setara. Permintaan diproses berurutan oleh satu Worker.
import type { Calc, CalcName } from "./cryptoCalc";

type Pending = { fn: CalcName; args: unknown[]; ok: (r: unknown) => void; fail: (e: Error) => void };
let worker: Worker | null = null;
let broken = false;
let nextId = 1;
const pending = new Map<number, Pending>();

function syncRun(p: Pending) {
  setTimeout(() => {
    import("./cryptoCalc").then(({ CALC }) => {
      try { p.ok((CALC[p.fn] as (...a: unknown[]) => unknown)(...p.args)); } catch (e) { p.fail(e instanceof Error ? e : new Error(String(e))); }
    }, (e: unknown) => p.fail(e instanceof Error ? e : new Error(String(e))));
  }, 0);
}

function getWorker(): Worker | null {
  if (broken || typeof Worker === "undefined") return null;
  if (worker) return worker;
  try {
    worker = new Worker(new URL("./cryptoWorker.ts", import.meta.url), { type: "module" });
  } catch {
    broken = true;
    return null;
  }
  worker.onmessage = (e: MessageEvent<{ id: number; ok: boolean; r?: unknown; error?: string }>) => {
    const p = pending.get(e.data.id);
    if (!p) return;
    pending.delete(e.data.id);
    if (e.data.ok) p.ok(e.data.r);
    else p.fail(new Error(e.data.error ?? "galat perhitungan kriptografi"));
  };
  worker.onerror = (ev) => {
    // Worker gagal dimuat/berjalan: semua permintaan yang tertunda dihitung ulang di thread utama.
    ev.preventDefault();
    broken = true;
    worker?.terminate();
    worker = null;
    const all = [...pending.values()];
    pending.clear();
    all.forEach(syncRun);
  };
  return worker;
}

/** Jalankan `CALC[fn](...args)` di Worker kriptografi. */
export function calc<K extends CalcName>(fn: K, ...args: Parameters<Calc[K]>): Promise<ReturnType<Calc[K]>> {
  return new Promise((ok, fail) => {
    const p: Pending = { fn, args, ok: ok as (r: unknown) => void, fail };
    const w = getWorker();
    if (!w) { syncRun(p); return; }
    const id = nextId++;
    pending.set(id, p);
    w.postMessage({ id, fn, args });
  });
}

/**
 * Penjaga hasil usang untuk satu widget: `latest(p)` hanya meneruskan hasil permintaan TERBARU; hasil permintaan yang
 * sudah tergantikan (pengguna terus mengetik) dibuang. `cancel()` membuang permintaan yang sedang berjalan (mis. masukan
 * baru tidak valid dan pesan galatnya tidak boleh tertimpa hasil lama).
 */
export function latest(): (<T>(p: Promise<T>) => Promise<T>) & { cancel(): void } {
  let seq = 0;
  const guard = <T>(p: Promise<T>) => {
    const my = ++seq;
    return new Promise<T>((ok, fail) => p.then((r) => { if (my === seq) ok(r); }, (e) => { if (my === seq) fail(e); }));
  };
  return Object.assign(guard, { cancel: () => { seq++; } });
}
