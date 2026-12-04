import { describe, expect, it } from "vitest";
import { hexToBytes } from "@noble/hashes/utils.js";
import { runSighashLabAsync } from "./sighashAsync";
import { HASH_TYPES, runSighashLab } from "./sighashlab";

// Skrip P2WPKH tiruan (0014 + 20 byte); lab hanya memakainya sebagai isi output.
const SCRIPT = hexToBytes("0014" + "ab".repeat(20));

// Tiap lab = 48 verifikasi ECDSA dengan core/ec (±0,5 dtk, lebih lama saat semua berkas uji berjalan paralel).
describe("lab sighash asinkron (Worker, atau cadangan sinkron bila Worker tidak ada)", { timeout: 60_000 }, () => {
  it("pola valid/batal sama dengan versi sinkron, dan semua tanda tangan dasar valid", async () => {
    const a = await runSighashLabAsync(SCRIPT, SCRIPT);
    const s = runSighashLab(hexToBytes("11".repeat(32)), SCRIPT, SCRIPT);
    expect(a.matrix).toEqual(s.matrix);
    for (const t of HASH_TYPES) {
      expect(a.baseValid[t.id]).toBe(true);
      expect(a.sigs[t.id].at(-1)).toBe(t.code); // byte terakhir = kode jenis sighash
    }
  });

  it("kunci acak baru tiap panggilan: tanda tangan berbeda", async () => {
    const [a, b] = await Promise.all([runSighashLabAsync(SCRIPT, SCRIPT), runSighashLabAsync(SCRIPT, SCRIPT)]);
    expect(a.sigs.ALL).not.toEqual(b.sigs.ALL);
  });
});
