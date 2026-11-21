import { bytesToHex } from "@noble/hashes/utils.js";
import { describe, expect, it } from "vitest";
import { TESTNET, deriveFromMaster } from "../core/addresses";
import { masterFromSeed } from "../core/bip32";
import { mnemonicToSeed } from "../core/bip39";
import { publicHdView, startSession } from "./hdWidgets";

const MN = "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about";

describe("tampilan 3D pohon BIP32 (Modul 2 Menengah) tidak membawa rahasia", () => {
  startSession(MN);
  const v = publicHdView();
  const json = JSON.stringify(v);
  it("struktur + SHA-256 kunci publik tiap daun", () => {
    expect(v.hasWallet).toBe(true);
    expect(v.leafGlyphs.length).toBe(v.sel.leaves);
    for (const g of v.leafGlyphs) expect(g).toMatch(/^[0-9a-f]{64}$/);
  });
  it("tanpa mnemonic, kunci master, chain code, kunci akun, atau kunci privat daun", () => {
    const master = masterFromSeed(mnemonicToSeed(MN).seed);
    const { account, list } = deriveFromMaster(master, v.sel.purpose, v.sel.account, v.sel.change, 0, v.sel.leaves, TESTNET);
    for (const secret of [MN, bytesToHex(master.key), bytesToHex(master.chain), bytesToHex(account.key), bytesToHex(account.chain), ...list.map((d) => bytesToHex(d.priv!))]) {
      expect(json.includes(secret)).toBe(false);
    }
    expect(json.includes("abandon")).toBe(false);
  });
});
