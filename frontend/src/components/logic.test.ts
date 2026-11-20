import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import { describe, expect, it } from "vitest";
import { type PaletteItem, loaderHash, maskedPlaceholder, searchPalette, stepProgress, tabKeyTarget } from "./logic";

describe("navigasi tab", () => {
  it("panah berputar, Home/End ke ujung, tombol lain diabaikan", () => {
    expect(tabKeyTarget("ArrowRight", 2, 3)).toBe(0);
    expect(tabKeyTarget("ArrowLeft", 0, 3)).toBe(2);
    expect(tabKeyTarget("Home", 2, 3)).toBe(0);
    expect(tabKeyTarget("End", 0, 3)).toBe(2);
    expect(tabKeyTarget("Enter", 1, 3)).toBeNull();
    expect(tabKeyTarget("ArrowRight", 0, 0)).toBeNull();
  });
});

describe("command palette", () => {
  const items: PaletteItem[] = [
    { id: "g1", title: "Hash", group: "Glosarium", href: "#/glosarium", hint: "Sidik jari digital" },
    { id: "m1", title: "Modul 1 · Edukasi", group: "Modul", href: "#/modul/m1" },
    { id: "g2", title: "Merkle root", group: "Glosarium", href: "#/glosarium", keywords: "akar hash" },
    { id: "g3", title: "Testnet / signet / regtest", group: "Glosarium", href: "#/glosarium" },
    { id: "p1", title: "Keamanan", group: "Halaman", href: "#/keamanan" },
  ];
  it("awalan judul paling atas, lalu awal kata, lalu kata kunci", () => {
    expect(searchPalette(items, "hash").map((i) => i.id)).toEqual(["g1", "g2"]);
    expect(searchPalette(items, "signet").map((i) => i.id)).toEqual(["g3"]);
    expect(searchPalette(items, "edukasi").map((i) => i.id)).toEqual(["m1"]);
  });
  it("semua kata harus ada; tidak peka huruf besar dan aksen; kueri kosong = urutan asli", () => {
    expect(searchPalette(items, "MERKLE akar").map((i) => i.id)).toEqual(["g2"]);
    expect(searchPalette(items, "merkle zzz")).toEqual([]);
    expect(searchPalette(items, "kéamanan").map((i) => i.id)).toEqual(["p1"]);
    expect(searchPalette(items, "  ", 2).map((i) => i.id)).toEqual(["g1", "m1"]);
  });
});

describe("rahasia tertutup", () => {
  it("placeholder tidak bergantung pada isi rahasia", () => {
    expect(maskedPlaceholder("seed").split(" ").length).toBe(12);
    expect(maskedPlaceholder("seed")).not.toMatch(/[a-z0-9]/i);
    expect(maskedPlaceholder("key")).toMatch(/^•+$/);
  });
});

describe("loader", () => {
  it("hash loader adalah SHA-256 ganda sungguhan dan bit nol dihitung benar", () => {
    const r = loaderHash(7);
    expect(r.hash).toBe(bytesToHex(sha256(sha256(utf8ToBytes("Bitcoin Academy memuat | nonce 7")))));
    const first = parseInt(r.hash.slice(0, 2), 16);
    if (first !== 0) expect(r.zeroBits).toBe(Math.clz32(first) - 24);
    // Cari nonce dengan ≥ 8 bit nol: byte pertama = 0
    let n = 0;
    while (loaderHash(n).zeroBits < 8) n++;
    expect(loaderHash(n).hash.startsWith("00")).toBe(true);
  });
  it("progres langkah dibatasi 0..total", () => {
    expect(stepProgress(1, 3)).toEqual({ pct: 33, label: "1 dari 3 langkah" });
    expect(stepProgress(5, 3).pct).toBe(100);
    expect(stepProgress(-1, 3).pct).toBe(0);
  });
});
