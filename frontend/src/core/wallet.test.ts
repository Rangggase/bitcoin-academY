import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, hexToBytes, utf8ToBytes } from "@noble/hashes/utils.js";
import { describe, expect, it } from "vitest";
import { p2wpkh, toWifTestnet } from "./address";
import { derivePath, HARDENED, masterFromSeed, parsePath, pubKey } from "./bip32";
import { checkMnemonic, entropyToMnemonic, generateEntropy, mnemonicToSeed } from "./bip39";
import { bip84TestPath, walletFromEntropy } from "./wallet";
import { WORDLIST_EN } from "./wordlist-en";

const ABOUT = "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about";
const LEGAL = "legal winner thank year wave sausage worth useful legal winner thank yellow";

describe("daftar kata BIP39", () => {
  it("sama dengan daftar resmi (SHA-256 dari daftar dengan LF)", () => {
    expect(WORDLIST_EN.length).toBe(2048);
    expect(bytesToHex(sha256(utf8ToBytes(WORDLIST_EN.join("\n") + "\n")))).toBe(
      "2f5eed53a4727b4bf8880d8f3f199efc90e58503646d9ff8eff3a2ed3b24dbda",
    );
  });
});

describe("BIP39: vektor resmi (Trezor)", () => {
  it("entropi nol -> 'abandon … about'", () => {
    expect(entropyToMnemonic(new Uint8Array(16)).mnemonic).toBe(ABOUT);
  });
  it("entropi 0x7f.. -> 'legal winner …'", () => {
    expect(entropyToMnemonic(hexToBytes("7f".repeat(16))).mnemonic).toBe(LEGAL);
  });
  it("entropi 32 byte 0xff -> berakhir 'zoo vote' (24 kata)", () => {
    const t = entropyToMnemonic(hexToBytes("ff".repeat(32)));
    expect(t.words.length).toBe(24);
    expect(t.mnemonic.endsWith("zoo zoo zoo vote")).toBe(true);
  });
  it("seed dengan passphrase TREZOR", () => {
    expect(mnemonicToSeed(ABOUT, "TREZOR").seedHex).toBe(
      "c55257c360c07c72029aebc1b53c05ed0362ada38ead3e3e9efa3708e53495531f09a6987599d18264c1e1c92f2cf141630c7a3c4ab7c81b2f001698e7463b04",
    );
    expect(mnemonicToSeed(LEGAL, "TREZOR").seedHex).toBe(
      "2e8905819b8723fe2c1d161860e5ee1830318dbf49a83bd451cfb8440c28bd6fa457fe1296106559a3c80937a1c1069be3a3a5bd381ee6260e8d9739fce1f607",
    );
  });
  it("seed tanpa passphrase", () => {
    expect(mnemonicToSeed(ABOUT).seedHex.startsWith("5eb00bbddcf069084889a8ab9155568165f5c453ccb85e70811aaed6f6da5fc1")).toBe(true);
  });
  it("jejak: 128 bit entropi + 4 bit checksum = 132 bit = 12 grup", () => {
    const t = entropyToMnemonic(new Uint8Array(16));
    expect(t.entropyBits.length).toBe(128);
    expect(t.checksumBits).toBe("0011"); // SHA-256(16 byte nol) diawali 0x37 = 0011 0111
    expect(t.allBits.length).toBe(132);
    expect(t.groups.length).toBe(12);
    expect(t.indices.at(-1)).toBe(3); // "about" = indeks 3
  });
  it("panjang entropi tidak valid ditolak", () => {
    expect(() => entropyToMnemonic(new Uint8Array(15))).toThrow();
  });
  it("entropi acak: 16 byte, dan dua pemanggilan berbeda", () => {
    const a = generateEntropy(16);
    expect(a.length).toBe(16);
    expect(bytesToHex(a)).not.toBe(bytesToHex(generateEntropy(16)));
  });
});

describe("validasi mnemonic (mode eksperimen)", () => {
  it("valid", () => expect(checkMnemonic(ABOUT).ok).toBe(true));
  it("toleran spasi dan huruf besar", () => expect(checkMnemonic("  " + ABOUT.toUpperCase().replace(/ /g, "   ") + " ").ok).toBe(true));
  it("checksum salah dijelaskan", () => {
    const r = checkMnemonic(ABOUT.replace("about", "abandon"));
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.reason).toBe("checksum");
      expect(r.detail!.expected).not.toBe(r.detail!.got);
    }
  });
  it("jumlah kata salah", () => {
    const r = checkMnemonic("abandon abandon abandon");
    expect(!r.ok && r.reason).toBe("jumlah-kata");
  });
  it("kata tak dikenal", () => {
    const r = checkMnemonic(ABOUT.replace("about", "bitcoinlab"));
    expect(!r.ok && r.reason).toBe("kata-tak-dikenal");
  });
  it("round trip: mnemonic dari entropi acak selalu valid", () => {
    for (const n of [16, 20, 24, 28, 32] as const) expect(checkMnemonic(entropyToMnemonic(generateEntropy(n)).mnemonic).ok).toBe(true);
  });
});

describe("BIP32: vektor 1 resmi (seed 000102…0f)", () => {
  const m = masterFromSeed(hexToBytes("000102030405060708090a0b0c0d0e0f"));
  it("master", () => {
    expect(bytesToHex(m.key)).toBe("e8f32e723decf4051aefac8e2c93c9c5b214313817cdb01a1494b917c8436b35");
    expect(bytesToHex(m.chain)).toBe("873dff81c02f525623fd1fe5167eac3a55a049de3d314bb42ee227ffed37d508");
  });
  it("m/0' (hardened)", () => {
    expect(bytesToHex(derivePath(m, "m/0'").key)).toBe("edb2e14f9ee77d26dd93b4ecede8d16ed408ce149b6cd80b0715a2d911a0afea");
  });
  it("m/0'/1 (normal) berbeda dari anak hardened, dan kedalaman benar", () => {
    const c = derivePath(m, "m/0'/1");
    expect(c.depth).toBe(2);
    expect(c.index).toBe(1);
    expect(bytesToHex(c.key)).not.toBe(bytesToHex(derivePath(m, "m/0'/1'").key));
  });
  it("parsePath", () => {
    expect(parsePath("m/84'/1'/0'/0/0")).toEqual([84 + HARDENED, 1 + HARDENED, HARDENED, 0, 0]);
    expect(() => parsePath("84'/1'")).toThrow();
    expect(() => parsePath("m/x")).toThrow();
  });
});

describe("alamat P2WPKH dan WIF", () => {
  it("vektor BIP173: kunci publik G -> alamat testnet dan mainnet resmi", () => {
    const g = hexToBytes("0279BE667EF9DCBBAC55A06295CE870B07029BFCDB2DCE28D959F2815B16F81798");
    expect(p2wpkh(g, "tb").address).toBe("tb1qw508d6qejxtdg4y5r3zarvary0c5xw7kxpjzsx");
    expect(p2wpkh(g, "bc").address).toBe("bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4"); // hanya tes vektor resmi
  });
  it("WIF testnet untuk kunci privat 1", () => {
    const k = new Uint8Array(32);
    k[31] = 1;
    expect(toWifTestnet(k)).toBe("cMahea7zqjxrtgAbB7LSGbcQUr1uX1ojuat9jZodMN87JcbXMTcA");
    expect(bytesToHex(pubKey(k))).toBe("0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798");
  });
  it("menolak kunci publik tidak terkompresi", () => {
    expect(() => p2wpkh(new Uint8Array(65), "tb")).toThrow();
  });
});

describe("alur lengkap BIP84 testnet (silang dengan implementasi Python di bitcoin-lab)", () => {
  const w0 = walletFromEntropy(new Uint8Array(16));
  it("jalur dan alamat indeks 0", () => {
    expect(w0.path).toBe("m/84'/1'/0'/0/0");
    expect(w0.privateKeyHex).toBe("a9c4134b73560f43fc5c081e5c1daa7ce068adc806d80e1f37cb658e0fea4c8d");
    expect(w0.wif).toBe("cTGhosGriPpuGA586jemcuH9pE9spwUmneMBmYYzrQEbY92DJrbo");
    expect(w0.address.address).toBe("tb1q6rz28mcfaxtmd6v789l9rrlrusdprr9pqcpvkl");
  });
  it("indeks 1", () => {
    const w1 = walletFromEntropy(new Uint8Array(16), "", "tb", bip84TestPath(0, 0, 1));
    expect(w1.address.address).toBe("tb1qd7spv5q28348xl4myc8zmh983w5jx32cjhkn97");
    expect(w1.privateKeyHex).toBe("4f9fb140e0586691de963613549631e2048ab4030d74f4d98405686dd30a9d75");
  });
  it("passphrase menghasilkan dompet berbeda total", () => {
    const wp = walletFromEntropy(new Uint8Array(16), "rahasia");
    expect(wp.address.address).not.toBe(w0.address.address);
    expect(wp.address.address.startsWith("tb1q")).toBe(true);
  });
  it("jejak antara lengkap dan alamat diawali tb1q", () => {
    expect(w0.address.hash160Hex.length).toBe(40);
    expect(w0.seed.iterations).toBe(2048);
    expect(w0.seed.salt).toBe("mnemonic");
    expect(w0.master.iHex.length).toBe(128);
  });
});
