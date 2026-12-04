// Lab sighash tanpa membekukan halaman: dikirim ke satu Web Worker (core/sighashWorker). Bila Worker tidak tersedia atau
// gagal dimuat (mis. lingkungan uji), jatuh ke perhitungan sinkron yang sama, jadi hasilnya tetap setara.
import { type LabResult, runSighashLabFresh } from "./sighashlab";

type Pending = { scriptA: Uint8Array; scriptB: Uint8Array; ok: (r: LabResult) => void; fail: (e: Error) => void };
let worker: Worker | null = null;
let broken = false;
let nextId = 1;
const pending = new Map<number, Pending>();

function syncRun(p: Pending) {
  setTimeout(() => { try { p.ok(runSighashLabFresh(p.scriptA, p.scriptB)); } catch (e) { p.fail(e instanceof Error ? e : new Error(String(e))); } }, 0);
}

function getWorker(): Worker | null {
  if (broken || typeof Worker === "undefined") return null;
  if (worker) return worker;
  try {
    worker = new Worker(new URL("./sighashWorker.ts", import.meta.url), { type: "module" });
  } catch {
    broken = true;
    return null;
  }
  worker.onmessage = (e: MessageEvent<{ id: number; r?: LabResult; error?: string }>) => {
    const p = pending.get(e.data.id);
    if (!p) return;
    pending.delete(e.data.id);
    if (e.data.r) p.ok(e.data.r);
    else p.fail(new Error(e.data.error ?? "galat lab sighash"));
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

/** Sama dengan `runSighashLabFresh()`, tetapi asinkron (kunci acak baru tiap panggilan). */
export function runSighashLabAsync(scriptA: Uint8Array, scriptB: Uint8Array): Promise<LabResult> {
  return new Promise((ok, fail) => {
    const p: Pending = { scriptA, scriptB, ok, fail };
    const w = getWorker();
    if (!w) { syncRun(p); return; }
    const id = nextId++;
    pending.set(id, p);
    w.postMessage({ id, scriptA, scriptB });
  });
}
