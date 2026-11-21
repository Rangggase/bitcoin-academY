import { describe, expect, it } from "vitest";
import { buildMerkle, merkleProof, txidFromText } from "../../core/merkle";
import { hashNibbles, odometerDigits, proofHighlights, targetNibbles, treeLayout } from "./mineMerkle";

describe("odometer dan batang hash", () => {
  it("nonce → 10 digit; menolak di luar uint32", () => {
    expect(odometerDigits(1158)).toEqual([0, 0, 0, 0, 0, 0, 1, 1, 5, 8]);
    expect(odometerDigits(0xffffffff)).toEqual([4, 2, 9, 4, 9, 6, 7, 2, 9, 5]);
    expect(() => odometerDigits(-1)).toThrow();
    expect(() => odometerDigits(2 ** 32)).toThrow();
  });
  it("64 nibble dari hash; target 12 bit = 3 nibble nol, 14 bit = 3 nol + nibble ke-4 ≤ 3", () => {
    expect(hashNibbles("000f" + "a".repeat(60)).slice(0, 4)).toEqual([0, 0, 0, 15]);
    expect(targetNibbles(12)).toEqual({ zeroNibbles: 3, partialMax: null });
    expect(targetNibbles(14)).toEqual({ zeroNibbles: 3, partialMax: 3 });
    expect(targetNibbles(1)).toEqual({ zeroNibbles: 0, partialMax: 7 });
  });
});

describe("tata letak pohon Merkle", () => {
  const txs = ["a", "b", "c", "d", "e"].map(txidFromText);
  const tree = buildMerkle(txs);
  const nodes = treeLayout(tree);
  it("5 daun → level 5, 3, 2, 1; duplikat digambar di level ganjil", () => {
    expect(tree.levels.map((l) => l.length)).toEqual([5, 3, 2, 1]);
    expect(nodes.filter((n) => n.duplicate).map((n) => n.level)).toEqual([0, 1]);
    expect(nodes.filter((n) => !n.duplicate).length).toBe(11);
  });
  it("induk tepat di tengah kedua anaknya; akar paling atas", () => {
    const at = (l: number, i: number, dup = false) => nodes.find((n) => n.level === l && n.index === i && n.duplicate === dup)!;
    expect(at(1, 0).x).toBeCloseTo((at(0, 0).x + at(0, 1).x) / 2, 9);
    expect(at(1, 2).x).toBeCloseTo((at(0, 4).x + at(0, 5, true).x) / 2, 9);
    expect(at(3, 0).y).toBeGreaterThan(at(2, 0).y);
  });
  it("sorotan bukti sama dengan merkleProof: jumlah saudara = langkah bukti, satu akar", () => {
    for (let i = 0; i < txs.length; i++) {
      const hl = proofHighlights(tree, i);
      const proof = merkleProof(tree, i);
      const sibs = hl.filter((x) => x.role === "saudara");
      expect(sibs.length).toBe(proof.length);
      sibs.forEach((s, k) => expect(s.duplicate ? tree.levels[s.level].at(-1) : tree.levels[s.level][s.index]).toBe(proof[k].sibling));
      expect(hl.filter((x) => x.role === "akar").length).toBe(1);
    }
  });
  it("transaksi terakhir di level ganjil: saudaranya duplikat dirinya", () => {
    const hl = proofHighlights(tree, 4);
    expect(hl.find((x) => x.level === 0 && x.role === "saudara")).toMatchObject({ index: 5, duplicate: true });
  });
});
