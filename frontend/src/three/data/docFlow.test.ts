import { describe, expect, it } from "vitest";
import { STATIONS, docLayout } from "./docFlow";
import type { StudioSignerView, StudioView } from "./levelViews";

const signer = (n: number, scriptIndex: number, o: Partial<StudioSignerView> = {}): StudioSignerView => ({ n, glyph: "ab".repeat(32), scriptIndex, signed: false, inCombined: false, used: false, ...o });
const view = (o: Partial<StudioView>): StudioView => ({ kind: "studio", m: 2, stage: "kunci", signers: [signer(1, 2), signer(2, 0), signer(3, 1)], combinedValid: null, mode: "sim", canReview: false, ...o });

describe("tata letak dokumen PSBT (Modul 3 Expert)", () => {
  it("tanpa PSBT tidak ada dokumen; setelah disusun hanya dokumen induk di Creator, tanpa cap", () => {
    expect(docLayout(view({ stage: "kosong" })).docs).toEqual([]);
    expect(docLayout(view({})).docs).toEqual([]);
    const l = docLayout(view({ stage: "tersusun" }));
    expect(l.docs.map((d) => d.id)).toEqual(["induk"]);
    expect(l.docs[0]).toMatchObject({ station: "creator", stamps: [], dim: false, ...STATIONS.creator });
  });
  it("tiap penanda tangan mendapat SALINAN sendiri dengan satu cap; induk tidak pernah bertanda tangan", () => {
    const l = docLayout(view({ stage: "tersusun", signers: [signer(1, 2, { signed: true }), signer(2, 0), signer(3, 1, { signed: true })] }));
    expect(l.docs.map((d) => d.id)).toEqual(["induk", "salinan-1", "salinan-3"]);
    expect(l.docs[0].stamps).toEqual([]);
    expect(l.docs[1]).toMatchObject({ station: "s1", from: "induk", stamps: [{ n: 1, state: "ok" }] });
    expect(l.docs[2]).toMatchObject({ station: "s3", stamps: [{ n: 3, state: "ok" }] });
    expect(l.links.filter((k) => k.on).map((k) => `${k.a}>${k.b}`)).toEqual(["creator>s1", "creator>s3"]);
  });
  it("Combiner mengumpulkan cap menurut urutan skrip; slot kosong sampai m; cap ke-(m+1) cadangan", () => {
    const one = docLayout(view({ stage: "digabung", m: 2, combinedValid: true, signers: [signer(1, 2, { signed: true, inCombined: true }), signer(2, 0), signer(3, 1)] }));
    const g1 = one.docs.find((d) => d.id === "gabungan")!;
    expect(g1.stamps).toEqual([{ n: 1, state: "ok" }, { n: null, state: "kosong" }]);
    const all = docLayout(view({ stage: "digabung", m: 2, combinedValid: true, signers: [signer(1, 2, { signed: true, inCombined: true }), signer(2, 0, { signed: true, inCombined: true }), signer(3, 1, { signed: true, inCombined: true })] }));
    const g = all.docs.find((d) => d.id === "gabungan")!;
    expect(g.stamps.map((s) => s.n)).toEqual([2, 3, 1]);
    expect(g.stamps.map((s) => s.state)).toEqual(["ok", "ok", "cadangan"]);
    expect(all.docs.filter((d) => d.kind === "salinan").every((d) => d.dim)).toBe(true);
    const bad = docLayout(view({ stage: "digabung", combinedValid: false, signers: [signer(1, 2, { signed: true, inCombined: true }), signer(2, 0), signer(3, 1)] }));
    expect(bad.docs.find((d) => d.id === "gabungan")!.stamps[0].state).toBe("bad");
  });
  it("Finalizer menyegel cap yang dipakai di witness; siaran memindahkan transaksi ke node", () => {
    const signers = [signer(1, 2, { signed: true, inCombined: true, used: true }), signer(2, 0, { signed: true, inCombined: true, used: true }), signer(3, 1)];
    const f = docLayout(view({ stage: "final", combinedValid: true, signers }));
    const fin = f.docs.find((d) => d.id === "final")!;
    expect(fin).toMatchObject({ station: "final", from: "gabungan", stamps: [{ n: 2, state: "segel" }, { n: 1, state: "segel" }] });
    expect(f.docs.find((d) => d.id === "gabungan")!.dim).toBe(true);
    expect(f.active).not.toContain("node");
    const t = docLayout(view({ stage: "tersiar", combinedValid: true, signers, mode: "node" }));
    expect(t.docs.find((d) => d.id === "final")!.station).toBe("node");
    expect(t.links.find((k) => k.a === "final")!.on).toBe(true);
    expect(t.active).toContain("node");
  });
});
