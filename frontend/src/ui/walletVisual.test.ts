import { hexToBytes } from "@noble/hashes/utils.js";
import { describe, expect, it } from "vitest";
import { walletFromEntropy } from "../core/wallet";
import { publicWalletView } from "./walletWidgets";

describe("tampilan 3D dompet (Modul 2 Pemula) tidak membawa rahasia", () => {
  const t = walletFromEntropy(hexToBytes("00".repeat(16)), "", "tb");
  const v = publicWalletView(t, 6);
  const json = JSON.stringify(v);
  it("hanya struktur + SHA-256 kunci publik", () => {
    expect(v.hasWallet).toBe(true);
    expect(v.publicGlyphHash).toBe(t.address.sha256Hex);
    expect(v.stages.map((s) => s.size).slice(0, 3)).toEqual([128, 4, 12]);
  });
  it("tidak memuat mnemonic, entropi, seed, kunci master, kunci privat, atau WIF", () => {
    for (const secret of [t.mnemonic.mnemonic, t.mnemonic.entropyHex, t.mnemonic.entropyBits, t.seed.seedHex, t.master.keyHex, t.master.chainHex, t.privateKeyHex, t.wif]) {
      expect(json.includes(secret)).toBe(false);
    }
    for (const w of new Set(t.mnemonic.words)) expect(json.includes(`"${w}"`)).toBe(false);
  });
  it("tanpa dompet: struktur bawaan 128 bit, tanpa glif", () => {
    const e = publicWalletView(null, 0);
    expect(e.hasWallet).toBe(false);
    expect(e.publicGlyphHash).toBeNull();
  });
});
