// Simulasi Monte Carlo tanpa membekukan halaman: dikirim ke satu Web Worker bersama (core/mcWorker). Bila Worker tidak
// tersedia atau gagal dimuat (mis. lingkungan uji), jatuh ke perhitungan sinkron yang sama, jadi hasilnya tetap identik.
import { type McInput, type McResult, simulate, validateMc } from "./montecarlo";

type Pending = { inp: McInput; ok: (r: McResult) => void; fail: (e: Error) => void };
let worker: Worker | null = null;
let broken = false;
let nextId = 1;
const pending = new Map<number, Pending>();

function syncRun(p: Pending) {
  setTimeout(() => { try { p.ok(simulate(p.inp)); } catch (e) { p.fail(e instanceof Error ? e : new Error(String(e))); } }, 0);
}

function getWorker(): Worker | null {
  if (broken || typeof Worker === "undefined") return null;
  if (worker) return worker;
  try {
    worker = new Worker(new URL("./mcWorker.ts", import.meta.url), { type: "module" });
  } catch {
    broken = true;
    return null;
  }
  worker.onmessage = (e: MessageEvent<{ id: number; r?: McResult; error?: string }>) => {
    const p = pending.get(e.data.id);
    if (!p) return;
    pending.delete(e.data.id);
    if (e.data.r) p.ok(e.data.r);
    else p.fail(new Error(e.data.error ?? "galat simulasi"));
  };
  worker.onerror = (ev) => {
    // Worker gagal dimuat/berjalan: semua permintaan yang tertunda dihitung ulang secara sinkron.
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

/** Sama dengan `simulate()`, tetapi asinkron. Galat validasi dilempar sebagai penolakan Promise. */
export function simulateAsync(inp: McInput): Promise<McResult> {
  return new Promise((ok, fail) => {
    const err = validateMc(inp);
    if (err) { fail(new Error(err)); return; }
    const p: Pending = { inp, ok, fail };
    const w = getWorker();
    if (!w) { syncRun(p); return; }
    const id = nextId++;
    pending.set(id, p);
    w.postMessage({ id, inp });
  });
}
