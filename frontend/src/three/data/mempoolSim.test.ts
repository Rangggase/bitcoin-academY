import { describe, expect, it } from "vitest";
import { CHILD_VSIZE, MEMPOOL_LIMIT, SIM_BLOCK_VSIZE, YOUR_VSIZE, broadcast, childPaysForParent, confirmations, mine, newSim, project, projectionIndex, replaceByFee, units, yourTx } from "./mempoolSim";

describe("SIMULASI mempool (Modul 3 Mahir)", () => {
  it("blok proyeksi terurut menurut fee rate dan tidak melebihi kapasitas", () => {
    const s = newSim(11, "normal");
    const p = project(s.mempool);
    expect(p.length).toBeGreaterThanOrEqual(2);
    for (let i = 0; i < p.length; i++) {
      expect(p[i].vsize).toBeLessThanOrEqual(SIM_BLOCK_VSIZE);
      if (i > 0) expect(p[i].maxRate).toBeLessThanOrEqual(p[i - 1].minRate + 1e-9);
    }
    const u = units(s.mempool);
    for (let i = 1; i < u.length; i++) expect(u[i].rate).toBeLessThanOrEqual(u[i - 1].rate);
  });
  it("menambang mengeluarkan tepat blok proyeksi pertama; deterministik untuk benih yang sama", () => {
    const s = newSim(3);
    const first = new Set(project(s.mempool)[0].ids);
    const m = mine(s);
    expect(m.lastMined!.ids.every((id) => first.has(id))).toBe(true);
    expect(m.lastMined!.n).toBe(first.size);
    expect(m.mempool.some((t) => first.has(t.id))).toBe(false);
    expect(m.chain.length).toBe(s.chain.length + 1);
    expect(mine(newSim(3)).mempool.map((t) => t.id)).toEqual(m.mempool.map((t) => t.id));
    expect(s.mempool.length).toBe(newSim(3).mempool.length); // keadaan lama tidak diubah
  });
  it("fee tinggi masuk blok berikutnya, lalu konfirmasi menumpuk", () => {
    let s = broadcast(newSim(5), 150, true);
    expect(projectionIndex(s.mempool).get(s.yours!)).toBe(0);
    s = mine(s);
    expect(confirmations(s)).toBe(1);
    for (let i = 0; i < 5; i++) s = mine(s);
    expect(confirmations(s)).toBe(6);
    expect(s.chain.find((b) => b.height === s.yoursHeight)!.yours).toBe(true);
  });
  it("fee 1 sat/vB saat mempool sibuk tertinggal", () => {
    let s = broadcast(newSim(5, "sibuk"), 1, true);
    expect(projectionIndex(s.mempool).get(s.yours!) ?? 99).toBeGreaterThan(0);
    s = mine(s);
    expect(yourTx(s)).not.toBeNull();
    expect(confirmations(s)).toBe(0);
  });
  it("RBF: tanpa sinyal ditolak (kecuali full-RBF); kenaikan terlalu kecil ditolak; penggantian sah mengganti transaksi", () => {
    const base = broadcast(newSim(9, "sibuk"), 1, false);
    const noSig = replaceByFee(base, 20, false);
    expect(noSig.rbf!.ok).toBe(false);
    expect(noSig.rbf!.rules.find((r) => r.id === "sinyal")!.ok).toBe(false);
    expect(noSig.yours).toBe(base.yours);
    const tiny = replaceByFee(base, 1.05, true);
    expect(tiny.rbf!.rules.find((r) => r.id === "bandwidth")!.ok).toBe(false);
    const ok = replaceByFee(base, 30, true);
    expect(ok.rbf!.ok).toBe(true);
    expect(ok.replaced).toEqual([base.yours]);
    expect(ok.mempool.some((t) => t.id === base.yours)).toBe(false);
    expect(yourTx(ok)!.fee).toBe(Math.ceil(30 * YOUR_VSIZE));
  });
  it("CPFP: fee anak membuat paket mencapai target dan keduanya ditambang bersama; RBF induk mengusir anak", () => {
    let s = broadcast(newSim(9, "sibuk"), 1, true);
    s = childPaysForParent(s, 60);
    const child = s.mempool.find((t) => t.kind === "anak")!;
    expect(child.fee).toBe(Math.ceil(60 * (YOUR_VSIZE + CHILD_VSIZE)) - yourTx(s)!.fee);
    expect(s.cpfp!.pkgRate).toBeGreaterThanOrEqual(60);
    const u = units(s.mempool).find((x) => x.ids.includes(s.yours!))!;
    expect(u.ids).toEqual([s.yours, child.id]);
    const r = replaceByFee(s, 5, false);
    expect(r.evicted).toEqual([child.id]);
    expect(r.mempool.some((t) => t.kind === "anak")).toBe(false);
    const m = mine(s);
    expect(m.lastMined!.ids).toContain(child.id);
    expect(confirmations(m)).toBe(1);
  });
  it("mempool sibuk dibatasi: transaksi bertarif terendah dibuang, transaksi Anda tetap", () => {
    let s = broadcast(newSim(4, "sibuk"), 1, true);
    for (let i = 0; i < 40; i++) s = mine(s);
    expect(s.mempool.reduce((a, t) => a + t.vsize, 0)).toBeLessThanOrEqual(MEMPOOL_LIMIT + YOUR_VSIZE);
    expect(yourTx(s)).not.toBeNull();
  });
});
