import { bytesToHex, hexToBytes } from "@noble/hashes/utils.js";
import { describe, expect, it } from "vitest";
import { type AddressType, MAINNET_FOR_TEST_VECTORS_ONLY as MAIN, TESTNET, accountPath, addressFor, deriveFromMaster, deriveFromXpub, p2shP2wpkhAddress, p2trAddress, pathOf, taggedHash } from "./addresses";
import { derivePath, masterFromSeed } from "./bip32";
import { PUBLIC_TEST_SEED_HEX, generateEntropy, mnemonicToSeed, mnemonicToSeedAsync } from "./bip39";
import { HardenedFromPublicError, deriveChildPub, neuter, parseExtended, recoverParentPrivate, serializePrivate, serializePublic } from "./extkeys";
import { walletFromEntropy } from "./wallet";
import { entropyToMnemonic } from "./bip39";

const ABOUT = "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about";
const seedAbout = mnemonicToSeed(ABOUT).seed;
const rootAbout = masterFromSeed(seedAbout);

describe("BIP32 vektor 1: serialisasi dan derivasi publik", () => {
  const m = masterFromSeed(hexToBytes("000102030405060708090a0b0c0d0e0f"));
  it("master xprv dan xpub", () => {
    expect(serializePrivate(m, "xprv")).toBe("xprv9s21ZrQH143K3QTDL4LXw2F7HEK3wJUD2nW2nRk4stbPy6cq3jPPqjiChkVvvNKmPGJxWUtg6LnF5kejMRNNU3TGtRBeJgk33yuGBxrMPHi");
    expect(serializePublic(neuter(m), "xpub")).toBe("xpub661MyMwAqRbcFtXgS5sYJABqqG9YLmC4Q1Rdap9gSE8NqtwybGhePY2gZ29ESFjqJoCu1Rupje8YtGqsefD265TMg7usUDFdp6W1EGMcet8");
  });
  it("m/0' dan m/0'/1 (xprv dan xpub)", () => {
    const a = derivePath(m, "m/0'");
    expect(serializePrivate(a, "xprv")).toBe("xprv9uHRZZhk6KAJC1avXpDAp4MDc3sQKNxDiPvvkX8Br5ngLNv1TxvUxt4cV1rGL5hj6KCesnDYUhd7oWgT11eZG7XnxHrnYeSvkzY7d2bhkJ7");
    expect(serializePublic(neuter(a), "xpub")).toBe("xpub68Gmy5EdvgibQVfPdqkBBCHxA5htiqg55crXYuXoQRKfDBFA1WEjWgP6LHhwBZeNK1VTsfTFUHCdrfp1bgwQ9xv5ski8PX9rL2dZXvgGDnw");
    const b = derivePath(m, "m/0'/1");
    expect(serializePrivate(b, "xprv")).toBe("xprv9wTYmMFdV23N2TdNG573QoEsfRrWKQgWeibmLntzniatZvR9BmLnvSxqu53Kw1UmYPxLgboyZQaXwTCg8MSY3H2EU4pWcQDnRnrVA1xe8fs");
  });
  it("derivasi PUBLIK dari xpub m/0' ke anak 1 = xpub m/0'/1 resmi (tanpa kunci privat)", () => {
    const parentPub = parseExtended("xpub68Gmy5EdvgibQVfPdqkBBCHxA5htiqg55crXYuXoQRKfDBFA1WEjWgP6LHhwBZeNK1VTsfTFUHCdrfp1bgwQ9xv5ski8PX9rL2dZXvgGDnw");
    expect(parentPub.kind).toBe("public");
    const child = deriveChildPub((parentPub as { key: ReturnType<typeof neuter> }).key, 1);
    expect(serializePublic(child, "xpub")).toBe("xpub6ASuArnXKPbfEwhqN6e3mwBcDTgzisQN1wXN9BJcM47sSikHjJf3UFHKkNAWbWMiGj7Wf5uMash7SyYq527Hqck2AxYysAA7xmALppuCkwQ");
  });
  it("m/0'/1/2' (xpub resmi)", () => {
    expect(serializePublic(neuter(derivePath(m, "m/0'/1/2'")), "xpub")).toBe("xpub6D4BDPcP2GT577Vvch3R8wDkScZWzQzMMUm3PWbmWvVJrZwQY4VUNgqFJPMM3No2dFDFGTsxxpG5uJh7n7epu4trkrX7x7DogT5Uv6fcLW5");
  });
});

describe("parseExtended", () => {
  const m = masterFromSeed(hexToBytes("000102030405060708090a0b0c0d0e0f"));
  it("round trip tprv/tpub", () => {
    const tprv = serializePrivate(derivePath(m, "m/0'/1"), "tprv");
    const p = parseExtended(tprv);
    expect(p).toMatchObject({ kind: "private", version: "tprv", testnet: true });
    expect(serializePrivate((p as { key: ReturnType<typeof derivePath> }).key, "tprv")).toBe(tprv);
  });
  it("mainnet dikenali tetapi ditandai testnet=false (UI menolaknya)", () => {
    expect(parseExtended("xpub661MyMwAqRbcFtXgS5sYJABqqG9YLmC4Q1Rdap9gSE8NqtwybGhePY2gZ29ESFjqJoCu1Rupje8YtGqsefD265TMg7usUDFdp6W1EGMcet8").testnet).toBe(false);
  });
  it("checksum salah, panjang salah, dan sampah ditolak", () => {
    const good = serializePublic(neuter(m), "tpub");
    expect(() => parseExtended(good.slice(0, -1) + (good.endsWith("a") ? "b" : "a"))).toThrow(/checksum|Base58/i);
    expect(() => parseExtended("bukan xpub")).toThrow();
    expect(() => parseExtended("")).toThrow();
  });
  it("vektor tidak valid dari BIP32 ditolak (awalan kunci publik 04)", () => {
    expect(() => parseExtended("xpub661MyMwAqRbcEYS8w7XLSVeEsBXy79zSzH1J8vCdxAZningWLdN3zgtU6LBpB85b3D2yc8sfvZU521AAwdZafEz7mnzBBsz4wKY5fTtTQBm")).toThrow();
  });
});

describe("BIP49 (vektor resmi jaringan uji)", () => {
  const acct = derivePath(rootAbout, "m/49'/1'/0'");
  it("uprv dan upub tingkat akun", () => {
    expect(serializePrivate(acct, "uprv")).toBe("uprv91G7gZkzehuMVxDJTYE6tLivdF8e4rvzSu1LFfKw3b2Qx1Aj8vpoFnHdfUZ3hmi9jsvPifmZ24RTN2KhwB8BfMLTVqaBReibyaFFcTP1s9n");
    expect(serializePublic(neuter(acct), "upub")).toBe("upub5EFU65HtV5TeiSHmZZm7FUffBGy8UKeqp7vw43jYbvZPpoVsgU93oac7Wk3u6moKegAEWtGNF8DehrnHtv21XXEMYRUocHqguyjknFHYfgY");
  });
  it("kunci, alamat P2SH-P2WPKH testnet m/49'/1'/0'/0/0", () => {
    const n = derivePath(rootAbout, "m/49'/1'/0'/0/0");
    expect(bytesToHex(n.key)).toBe("c9bdb49cfbaedca21c4b1f3a7803c34636b1d7dc55a717132443fc3f4c5867e8");
    const pub = neuter(n).pub;
    expect(bytesToHex(pub)).toBe("03a1af804ac108a8a51782198c2d034b28bf90c8803f5a53f76276fa69a4eae77f");
    const a = p2shP2wpkhAddress(pub, TESTNET);
    expect(a.address).toBe("2Mww8dCYPUpKHofjgcXcBCEGmniw9CoaiD2");
    expect(a.steps[0].hex).toBe("38971f73930f6c141d977ac4fd4a727c854935b3");
    expect(a.steps[2].hex).toBe("336caa13e08b96080a32b5d818d59b4ab3b36742");
  });
});

describe("BIP86 Taproot (vektor resmi; parameter mainnet HANYA untuk tes vektor)", () => {
  const root = rootAbout;
  it("kunci root", () => {
    expect(serializePrivate(root, "xprv")).toBe("xprv9s21ZrQH143K3GJpoapnV8SFfukcVBSfeCficPSGfubmSFDxo1kuHnLisriDvSnRRuL2Qrg5ggqHKNVpxR86QEC8w35uxmGoggxtQTPvfUu");
    expect(serializePublic(neuter(derivePath(root, "m/86'/0'/0'")), "xpub")).toBe("xpub6BgBgsespWvERF3LHQu6CnqdvfEvtMcQjYrcRzx53QJjSxarj2afYWcLteoGVky7D3UKDP9QyrLprQ3VCECoY49yfdDEHGCtMMj92pReUsQ");
  });
  it("penerimaan 0, penerimaan 1, kembalian 0", () => {
    const addr = (path: string) => p2trAddress(neuter(derivePath(root, path)).pub, MAIN);
    const a0 = addr("m/86'/0'/0'/0/0");
    expect(a0.steps[0].hex).toBe("cc8a4bc64d897bddc5fbc2f670f7a8ba0b386779106cf1223c6fc5d7cd6fc115");
    expect(a0.steps[2].hex).toBe("a60869f0dbcf1dc659c9cecbaf8050135ea9e8cdc487053f1dc6880949dc684c");
    expect(a0.scriptPubKey).toBe("5120a60869f0dbcf1dc659c9cecbaf8050135ea9e8cdc487053f1dc6880949dc684c");
    expect(a0.address).toBe("bc1p5cyxnuxmeuwuvkwfem96lqzszd02n6xdcjrs20cac6yqjjwudpxqkedrcr");
    expect(addr("m/86'/0'/0'/0/1").address).toBe("bc1p4qhjn9zdvkux4e44uhx8tc55attvtyu358kutcqkudyccelu0was9fqzwh");
    expect(addr("m/86'/0'/0'/1/0").address).toBe("bc1p3qkhfews2uk44qtvauqyr2ttdsw7svhkl9nkm9s9c3x4ax5h60wqwruhk7");
  });
  it("di jaringan uji alamat P2TR berawalan tb1p", () => {
    expect(p2trAddress(neuter(derivePath(rootAbout, "m/86'/1'/0'/0/0")).pub, TESTNET).address.startsWith("tb1p")).toBe(true);
  });
  it("TaggedHash dari BIP340 (panjang 32 byte, deterministik)", () => {
    expect(taggedHash("TapTweak", new Uint8Array(32)).length).toBe(32);
  });
});

describe("silang dengan implementasi Python di bitcoin-lab (jaringan uji)", () => {
  it("BIP44 P2PKH m/44'/1'/0'/0/{0,1}", () => {
    const { list } = deriveFromMaster(rootAbout, 44, 0, 0, 0, 2, TESTNET);
    expect(list.map((x) => x.addr.address)).toEqual(["mkpZhYtJu2r87Js3pDiWJDmPte2NRZ8bJV", "mzpbWabUQm1w8ijuJnAof5eiSTep27deVH"]);
    expect(list[0].path).toBe("m/44'/1'/0'/0/0");
  });
  it("BIP84 tpub/tprv tingkat akun, penerimaan 2, kembalian 0", () => {
    const acct = derivePath(rootAbout, accountPath(84, 1, 0));
    expect(serializePublic(neuter(acct), "tpub")).toBe("tpubDC8msFGeGuwnKG9Upg7DM2b4DaRqg3CUZa5g8v2SRQ6K4NSkxUgd7HsL2XVWbVm39yBA4LAxysQAm397zwQSQoQgewGiYZqrA9DsP4zbQ1M");
    expect(serializePrivate(acct, "tprv")).toBe("tprv8fSjiqEQ8YG7Ro7gw2ScwcvweYuuWi1ZzGUtrPz918HvDtBzL5s2voFTrN4y3yUwj5cYD54pLhxk6NKCzHUjcka3zbKjbTEcsuAnkzbjhkL");
    expect(deriveFromMaster(rootAbout, 84, 0, 0, 2, 1, TESTNET).list[0].addr.address).toBe("tb1qxdyjf6h5d6qxap4n2dap97q4j5ps6ua8sll0ct");
    expect(deriveFromMaster(rootAbout, 84, 0, 1, 0, 1, TESTNET).list[0].addr.address).toBe("tb1q9u62588spffmq4dzjxsr5l297znf3z6j5p2688");
  });
  it("jalur BIP84 indeks 0 sama dengan alur Pemula", () => {
    expect(deriveFromMaster(rootAbout, 84, 0, 0, 0, 1, TESTNET).list[0].addr.address).toBe(walletFromEntropy(new Uint8Array(16)).address.address);
  });
});

describe("watch-only dengan xpub", () => {
  const types: [number, AddressType][] = [[44, "p2pkh"], [49, "p2sh-p2wpkh"], [84, "p2wpkh"], [86, "p2tr"]];
  it("alamat dari xpub tingkat akun = alamat dari seed, untuk keempat jenis, penerimaan dan kembalian", () => {
    const seed = mnemonicToSeed(entropyToMnemonic(generateEntropy(16)).mnemonic).seed;
    const master = masterFromSeed(seed);
    for (const [purpose, type] of types) {
      for (const change of [0, 1] as const) {
        const full = deriveFromMaster(master, purpose, 0, change, 0, 6, TESTNET);
        const xpubStr = serializePublic(neuter(full.account), "tpub");
        const parsed = parseExtended(xpubStr);
        expect(parsed.kind).toBe("public");
        const watch = deriveFromXpub((parsed as { key: ReturnType<typeof neuter> }).key, type, change, 0, 6, TESTNET);
        expect(watch.map((x) => x.addr.address)).toEqual(full.list.map((x) => x.addr.address));
        expect(watch.every((x) => x.priv === undefined)).toBe(true);
      }
    }
  });
  it("derivasi hardened dari kunci publik ditolak dengan penjelasan", () => {
    const pub = neuter(derivePath(rootAbout, "m/84'/1'/0'"));
    expect(() => deriveChildPub(pub, 0x80000000)).toThrow(HardenedFromPublicError);
    expect(() => deriveChildPub(pub, 0x80000000)).toThrow(/hardened/i);
  });
  it("kebocoran: xpub induk + SATU kunci privat anak normal membuka kunci privat induk", () => {
    const acct = derivePath(rootAbout, "m/84'/1'/0'");
    const child = derivePath(acct, "m/0");
    const recovered = recoverParentPrivate(neuter(acct), child.key, 0);
    expect(bytesToHex(recovered)).toBe(bytesToHex(acct.key));
  });
  it("kebocoran dua tingkat: kunci alamat (…/0/0) + xpub akun => kunci privat akun", () => {
    const acct = derivePath(rootAbout, "m/84'/1'/0'");
    const addrPriv = derivePath(acct, "m/0/0").key;
    const chainPriv = recoverParentPrivate(deriveChildPub(neuter(acct), 0), addrPriv, 0);
    expect(bytesToHex(chainPriv)).toBe(bytesToHex(derivePath(acct, "m/0").key));
    expect(bytesToHex(recoverParentPrivate(neuter(acct), chainPriv, 0))).toBe(bytesToHex(acct.key));
  });
  it("kebocoran tidak mungkin untuk anak hardened", () => {
    const acct = derivePath(rootAbout, "m/84'/1'/0'");
    expect(() => recoverParentPrivate(neuter(acct), acct.key, 0x80000000)).toThrow(HardenedFromPublicError);
  });
});

describe("pembantu", () => {
  it("pathOf", () => expect(pathOf(86, 1, 2, 1, 7)).toBe("m/86'/1'/2'/1/7"));
  it("addressFor menolak tipe lewat tipe yang valid", () => {
    const pub = neuter(derivePath(rootAbout, "m/84'/1'/0'/0/0")).pub;
    for (const t of ["p2pkh", "p2sh-p2wpkh", "p2wpkh", "p2tr"] as const) expect(addressFor(t, pub, TESTNET).address.length).toBeGreaterThan(25);
  });
});

describe("seed: varian asinkron dan konstanta vektor uji publik", () => {
  it("PUBLIC_TEST_SEED_HEX sama dengan PBKDF2 atas mnemonic abandon … about tanpa passphrase", () => {
    expect(PUBLIC_TEST_SEED_HEX).toBe(mnemonicToSeed(ABOUT).seedHex);
  });
  it("mnemonicToSeedAsync identik dengan mnemonicToSeed (tanpa dan dengan passphrase, termasuk NFKD)", async () => {
    for (const pp of ["", "rahasia", "Rahasia", "TREZOR", "páss"]) {
      const a = await mnemonicToSeedAsync(ABOUT, pp);
      const b = mnemonicToSeed(ABOUT, pp);
      expect(a.seedHex).toBe(b.seedHex);
      expect(a.salt).toBe(b.salt);
      expect(bytesToHex(a.seed)).toBe(b.seedHex);
    }
  });
});
