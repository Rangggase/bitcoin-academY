import { describe, expect, it } from "vitest";
import { BLOCK_FIELDS, assertPublicView, blockState, chainStates, pipeStages } from "./levelViews";

describe("tampilan rantai Modul 1", () => {
  const b = { index: 1, time: 1, data: "x", prevHash: "00", nonce: 1, hash: "ab", powOk: true, linkOk: true };
  it("status: data rusak didahulukan, lalu sambungan", () => {
    expect(blockState(b)).toBe("valid");
    expect(blockState({ ...b, powOk: false, linkOk: false })).toBe("rusak-data");
    expect(blockState({ ...b, linkOk: false })).toBe("rusak-sambungan");
  });
  it("di dalam rantai: blok di belakang blok rusak ikut tidak sah (leluhur rusak)", () => {
    expect(chainStates([b, { ...b, powOk: false }, { ...b, linkOk: false }, b])).toEqual(["valid", "rusak-data", "rusak-sambungan", "rusak-leluhur"]);
    expect(chainStates([b, b])).toEqual(["valid", "valid"]);
  });
  it("enam field sesuai spesifikasi (indeks, waktu, data, hash sebelumnya, nonce, hash)", () => {
    expect(BLOCK_FIELDS.map((f) => f.key)).toEqual(["index", "time", "data", "prev", "nonce", "hash"]);
  });
});

describe("tampilan pipa Modul 2", () => {
  it("128 bit → checksum 4 bit, 12 kata; 256 bit → 8 bit, 24 kata (BIP39)", () => {
    const a = pipeStages(128);
    expect(a.find((s) => s.id === "checksum")!.size).toBe(4);
    expect(a.find((s) => s.id === "mnemonic")!.size).toBe(12);
    const b = pipeStages(256);
    expect(b.find((s) => s.id === "checksum")!.size).toBe(8);
    expect(b.find((s) => s.id === "mnemonic")!.size).toBe(24);
    expect(() => pipeStages(100)).toThrow();
  });
  it("tahap rahasia ditandai; kunci publik, hash160, dan alamat publik", () => {
    const s = pipeStages();
    expect(s.filter((x) => x.secret).map((x) => x.id)).toEqual(["entropi", "checksum", "mnemonic", "seed", "master", "privat"]);
    expect(s.filter((x) => !x.secret).map((x) => x.id)).toEqual(["publik", "hash160", "alamat"]);
  });
  it("penjaga menolak tampilan yang memuat nilai rahasia", () => {
    const v = { kind: "pipe" as const, stages: pipeStages(), current: 0, hasWallet: true, publicGlyphHash: "a".repeat(64) };
    expect(() => assertPublicView(v, ["abandon abandon abandon", "deadbeefcafebabe"])).not.toThrow();
    expect(() => assertPublicView({ ...v, publicGlyphHash: "deadbeefcafebabe".padEnd(64, "0") }, ["deadbeefcafebabe"])).toThrow();
  });
});
