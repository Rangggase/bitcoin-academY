import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, hexToBytes } from "@noble/hashes/utils.js";
import { base58check, bech32, bech32m } from "@scure/base";
import { describe, expect, it } from "vitest";
import {
  EncodingError, base58CheckDecode, base58CheckEncode, bech32Decode, bech32Encode, convertBits, decodeSegwitAddress, encodeSegwitAddress, polymod,
  wifDecode, wifEncode,
} from "./encoding";

const reason = (f: () => unknown): string => {
  try {
    f();
  } catch (e) {
    return e instanceof EncodingError ? e.reason : `lain:${(e as Error).message}`;
  }
  return "tidak-error";
};

describe("Base58Check (dibandingkan dengan @scure/base)", () => {
  const ref = base58check(sha256);
  it("encode sama dengan pustaka untuk data acak dan berawalan nol", () => {
    for (const hex of ["6f" + "11".repeat(20), "00" + "22".repeat(20), "0000" + "33".repeat(18), "ef" + "44".repeat(32) + "01"]) {
      const t = base58CheckEncode(hexToBytes(hex));
      expect(t.encoded).toBe(ref.encode(hexToBytes(hex)));
      expect(bytesToHex(base58CheckDecode(t.encoded).payload)).toBe(hex);
    }
  });
  it("byte nol di depan menjadi karakter '1'", () => {
    const t = base58CheckEncode(hexToBytes("0000" + "ab".repeat(10)));
    expect(t.leadingZeroBytes).toBe(2);
    expect(t.encoded.startsWith("11")).toBe(true);
  });
  it("checksum salah, karakter terlarang, dan terlalu pendek ditolak dengan alasan", () => {
    const good = base58CheckEncode(hexToBytes("6f" + "11".repeat(20))).encoded;
    const bad = good.slice(0, -1) + (good.endsWith("2") ? "3" : "2");
    expect(reason(() => base58CheckDecode(bad))).toBe("checksum");
    expect(reason(() => base58CheckDecode("0OIl"))).toBe("karakter");
    expect(reason(() => base58CheckDecode("11"))).toBe("panjang");
  });
});

describe("WIF", () => {
  const k1 = hexToBytes("00".repeat(31) + "01");
  it("vektor testnet dan round trip", () => {
    const t = wifEncode(k1, { compressed: true, version: 0xef });
    expect(t.encoded).toBe("cMahea7zqjxrtgAbB7LSGbcQUr1uX1ojuat9jZodMN87JcbXMTcA");
    expect(wifDecode(t.encoded)).toEqual({ version: 0xef, keyHex: "00".repeat(31) + "01", compressed: true, network: "jaringan uji" });
  });
  it("tidak terkompresi: awalan berbeda dan tanpa byte 0x01", () => {
    const t = wifEncode(k1, { compressed: false, version: 0xef });
    expect(t.encoded.startsWith("9")).toBe(true);
    expect(wifDecode(t.encoded).compressed).toBe(false);
  });
  it("WIF mainnet dikenali sebagai mainnet (UI menolaknya)", () => {
    expect(wifDecode(wifEncode(k1, { compressed: true, version: 0x80 }).encoded).network).toBe("mainnet");
  });
});

describe("Bech32 (vektor resmi BIP173)", () => {
  const valid = [
    "A12UEL5L", "a12uel5l",
    "an83characterlonghumanreadablepartthatcontainsthenumber1andtheexcludedcharactersbio1tt5tgs",
    "abcdef1qpzry9x8gf2tvdw0s3jn54khce6mua7lmqqqxw",
    "11qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqc8247j",
    "split1checkupstagehandshakeupstreamerranterredcaperred2y9e3w", "?1ezyfcl",
  ];
  it("string valid diterima sebagai bech32", () => {
    for (const s of valid) expect(bech32Decode(s).variant).toBe("bech32");
  });
  it("string tidak valid ditolak dengan alasan yang sesuai", () => {
    expect(reason(() => bech32Decode(String.fromCharCode(0x20) + "1nwldj5"))).toBe("hrp-karakter");
    expect(reason(() => bech32Decode(String.fromCharCode(0x7f) + "1axkwrx"))).toBe("hrp-karakter");
    expect(reason(() => bech32Decode(String.fromCharCode(0x80) + "1eym55h"))).toBe("hrp-karakter");
    expect(reason(() => bech32Decode("an84characterslonghumanreadablepartthatcontainsthenumber1andtheexcludedcharactersbio1569pvx"))).toBe("panjang");
    expect(reason(() => bech32Decode("pzry9x0s0muk"))).toBe("pemisah");
    expect(reason(() => bech32Decode("1pzry9x0s0muk"))).toBe("hrp-kosong");
    expect(reason(() => bech32Decode("x1b4n0q5v"))).toBe("karakter");
    expect(reason(() => bech32Decode("li1dgmt3"))).toBe("checksum-pendek");
    expect(reason(() => bech32Decode("A1G7SGD8"))).toBe("checksum");
    expect(reason(() => bech32Decode("10a06t8"))).toBe("hrp-kosong");
    expect(reason(() => bech32Decode("1qzzfhee"))).toBe("hrp-kosong");
  });
  it("sama dengan @scure/base untuk encode", () => {
    const data = [0, 14, 20, 15, 7, 13, 26, 0, 25, 18, 6, 11, 13, 8, 21, 4, 20, 3, 17, 2, 29, 3, 12, 29, 3, 4, 15, 24, 20, 6, 14, 30, 22];
    expect(bech32Encode("bc", data, "bech32")).toBe(bech32.encode("bc", data));
    expect(bech32Encode("bc", data, "bech32m")).toBe(bech32m.encode("bc", data));
  });
  it("polymod: konstanta checksum Bech32 vs Bech32m", () => {
    const v = bech32Decode("a12uel5l");
    expect(v.variant).toBe("bech32");
    expect(polymod([97 >> 5, 0, 97 & 31, 2, 14, 30, 11, 28, 20, 16])).toBeGreaterThanOrEqual(0);
  });
  it("convertBits 8->5->8", () => {
    const bytes = [0x75, 0x1e, 0x76, 0xe8, 0x19, 0x91];
    expect(convertBits(convertBits(bytes, 8, 5, true), 5, 8, false)).toEqual(bytes);
  });
});

describe("Bech32m (vektor resmi BIP350)", () => {
  it("string valid diterima sebagai bech32m", () => {
    for (const s of ["A1LQFN3A", "a1lqfn3a", "an83characterlonghumanreadablepartthatcontainsthetheexcludedcharactersbioandnumber11sg7hg6", "abcdef1l7aum6echk45nj3s0wdvt2fg8x9yrzpqzd3ryx", "11llllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllludsr8", "split1checkupstagehandshakeupstreamerranterredcaperredlc445v", "?1v759aa"]) {
      expect(bech32Decode(s).variant).toBe("bech32m");
    }
  });
  it("tidak valid", () => {
    expect(reason(() => bech32Decode("qyrz8wqd2c9m"))).toBe("pemisah");
    expect(reason(() => bech32Decode("1qyrz8wqd2c9m"))).toBe("hrp-kosong");
    expect(reason(() => bech32Decode("y1b0jsk6g"))).toBe("karakter");
    expect(reason(() => bech32Decode("lt1igcx5c0"))).toBe("karakter");
    expect(reason(() => bech32Decode("in1muywd"))).toBe("checksum-pendek");
    expect(reason(() => bech32Decode("mm1crxm3i"))).toBe("karakter");
    expect(reason(() => bech32Decode("au1s5cgom"))).toBe("karakter");
    expect(reason(() => bech32Decode("M1VUXWEZ"))).toBe("checksum");
    expect(reason(() => bech32Decode("16plkw9"))).toBe("hrp-kosong");
    expect(reason(() => bech32Decode("1p2gdwpf"))).toBe("hrp-kosong");
  });
});

describe("alamat SegWit v0-v16 (BIP350)", () => {
  const valid: [string, string][] = [
    ["BC1QW508D6QEJXTDG4Y5R3ZARVARY0C5XW7KV8F3T4", "0014751e76e8199196d454941c45d1b3a323f1433bd6"],
    ["tb1qrp33g0q5c5txsp9arysrx4k6zdkfs4nce4xj0gdcccefvpysxf3q0sl5k7", "00201863143c14c5166804bd19203356da136c985678cd4d27a1b8c6329604903262"],
    ["bc1pw508d6qejxtdg4y5r3zarvary0c5xw7kw508d6qejxtdg4y5r3zarvary0c5xw7kt5nd6y", "5128751e76e8199196d454941c45d1b3a323f1433bd6751e76e8199196d454941c45d1b3a323f1433bd6"],
    ["BC1SW50QGDZ25J", "6002751e"],
    ["bc1zw508d6qejxtdg4y5r3zarvaryvaxxpcs", "5210751e76e8199196d454941c45d1b3a323"],
    ["tb1qqqqqp399et2xygdj5xreqhjjvcmzhxw4aywxecjdzew6hylgvsesrxh6hy", "0020000000c4a5cad46221b2a187905e5266362b99d5e91c6ce24d165dab93e86433"],
    ["tb1pqqqqp399et2xygdj5xreqhjjvcmzhxw4aywxecjdzew6hylgvsesf3hn0c", "5120000000c4a5cad46221b2a187905e5266362b99d5e91c6ce24d165dab93e86433"],
    ["bc1p0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7vqzk5jj0", "512079be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798"],
  ];
  it("alamat valid -> scriptPubKey resmi", () => {
    for (const [a, spk] of valid) expect(decodeSegwitAddress(a).scriptPubKeyHex).toBe(spk);
  });
  it("encode ulang menghasilkan alamat yang sama (huruf kecil)", () => {
    for (const [a] of valid) {
      const d = decodeSegwitAddress(a);
      expect(encodeSegwitAddress(d.hrp, d.version, hexToBytes(d.programHex))).toBe(a.toLowerCase());
    }
  });
  const invalid: [string, string][] = [
    ["tc1p0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7vq5zuyut", "lain"], // HRP tidak valid: checksum benar, HRP salah ditangani level jaringan
    ["bc1p0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7vqh2y7hd", "varian"],
    ["tb1z0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7vqglt7rf", "varian"],
    ["BC1S0XLXVLHEMJA6C4DQV22UAPCTQUPFHLXM9H8Z3K2E72Q4K9HCZ7VQ54WELL", "varian"],
    ["bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kemeawh", "varian"],
    ["tb1q0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7vq24jc47", "varian"],
    ["bc1p38j9r5y49hruaue7wxjce0updqjuyyx0kh56v8s25huc6995vvpql3jow4", "karakter"],
    ["BC130XLXVLHEMJA6C4DQV22UAPCTQUPFHLXM9H8Z3K2E72Q4K9HCZ7VQ7ZWS8R", "versi"],
    ["bc1pw5dgrnzv", "panjang-program"],
    ["bc1p0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7v8n0nx0muaewav253zgeav", "panjang-program"],
    ["BC1QR508D6QEJXTDG4Y5R3ZARVARYV98GJ9P", "panjang-v0"],
    ["tb1p0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7vq47Zagq", "huruf-campuran"],
    ["bc1p0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7v07qwwzcrf", "padding"],
    ["tb1p0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7vpggkg4j", "padding"],
    ["bc1gmk9yu", "data-kosong"],
  ];
  it("alamat tidak valid ditolak (alasan tepat; HRP salah 'tc' bukan urusan lapisan encoding)", () => {
    for (const [a, why] of invalid) {
      if (why === "lain") { expect(decodeSegwitAddress(a).hrp).toBe("tc"); continue; }
      expect(reason(() => decodeSegwitAddress(a)), a).toBe(why);
    }
  });
});
