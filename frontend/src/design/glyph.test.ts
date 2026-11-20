import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import { describe, expect, it } from "vitest";
import { glyphDistance, glyphFromHash } from "./glyph";

const h = (s: string) => bytesToHex(sha256(utf8ToBytes(s)));

describe("glif hash", () => {
  it("deterministik dan 32 jari-jari di dalam kotak 100×100", () => {
    const a = glyphFromHash(h("blok 1"));
    expect(glyphFromHash(h("blok 1"))).toEqual(a);
    expect(a.points.length).toBe(32);
    for (const [x, y] of a.points) for (const v of [x, y]) expect(v >= 2 && v <= 98).toBe(true);
    expect(a.path.startsWith("M") && a.path.endsWith("Z")).toBe(true);
  });
  it("efek avalanche: ubah satu karakter input → hampir semua jari-jari berubah", () => {
    expect(glyphDistance(h("blok 1"), h("blok 2"))).toBeGreaterThan(25);
  });
  it("menolak masukan yang bukan hash 32 byte (mis. kunci WIF atau teks)", () => {
    expect(() => glyphFromHash("cVt4o7BGAig1UXywgGSmARhxMdzP5qvQsxKkSsc1XEkw3tDTQFpy")).toThrow();
    expect(() => glyphFromHash("ab")).toThrow();
  });
  it("byte nol dan 0xff tetap menghasilkan jari-jari 12 dan 48", () => {
    const g = glyphFromHash("00".repeat(16) + "ff".repeat(16));
    const r = (p: [number, number]) => Math.hypot(p[0] - 50, p[1] - 50);
    expect(r(g.points[0])).toBeCloseTo(12, 1);
    expect(r(g.points[31])).toBeCloseTo(48, 1);
  });
});
