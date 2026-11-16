import { describe, expect, it } from "vitest";
import { bitDifference, GENESIS_PREV, hashText, simpleBlockHash } from "./hashdemo";

describe("hashText (vektor SHA-256 resmi FIPS 180-4)", () => {
  it("string kosong", () => {
    expect(hashText("").hashHex).toBe("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
  });
  it('"abc"', () => {
    const t = hashText("abc");
    expect(t.hashHex).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    expect(t.inputBytesHex).toBe("616263");
    expect(t.byteLength).toBe(3);
  });
  it("UTF-8 multi-byte dihitung per byte", () => {
    expect(hashText("é").byteLength).toBe(2);
  });
  it("deterministik", () => {
    expect(hashText("halo").hashHex).toBe(hashText("halo").hashHex);
  });
});

describe("bitDifference (efek longsor)", () => {
  it("sama = 0", () => expect(bitDifference("ff", "ff")).toBe(0));
  it("menghitung bit", () => expect(bitDifference("0f", "f0")).toBe(8));
  it("panjang beda ditolak", () => expect(() => bitDifference("ff", "f")).toThrow());
  it("mengubah 1 karakter mengubah sekitar separuh dari 256 bit", () => {
    const d = bitDifference(hashText("Bitcoin").hashHex, hashText("bitcoin").hashHex);
    expect(d).toBeGreaterThan(90);
    expect(d).toBeLessThan(166);
  });
});

describe("simpleBlockHash", () => {
  it("berubah jika data diubah, dan jika hash sebelumnya berbeda", () => {
    const a = simpleBlockHash({ index: 1, data: "A kirim ke B", prevHash: GENESIS_PREV }).hashHex;
    const b = simpleBlockHash({ index: 1, data: "A kirim ke C", prevHash: GENESIS_PREV }).hashHex;
    const c = simpleBlockHash({ index: 1, data: "A kirim ke B", prevHash: "1".repeat(64) }).hashHex;
    expect(new Set([a, b, c]).size).toBe(3);
  });
});
