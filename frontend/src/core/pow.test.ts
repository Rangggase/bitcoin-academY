import { describe, expect, it } from "vitest";
import { buildChain, hashOf, mineBlock, mineChain, PRESET_NONCES, remine, validateChain, ZERO_HASH } from "./chain";
import { buildMerkle, merkleProof, pathToRoot, txidFromText, verifyProof } from "./merkle";
import {
  bitsToTarget, blockHash, DIFFICULTY_1_TARGET, difficultyOf, expectedAttempts, type Header, leadingZeroBits, mineRange,
  serializeHeader, targetForZeroBits, targetHex, targetToBits, zeroBitsToCompact,
} from "./pow";

const REGTEST_GENESIS: Header = {
  version: 1, prevHash: ZERO_HASH, merkleRoot: "4a5e1e4baab89f3a32518a88c31bc87f618f76673e2cc77ab2127b7afdeda33b",
  time: 1296688602, bits: 0x207fffff, nonce: 2,
};

describe("header dan hash blok (vektor genesis regtest)", () => {
  it("header 80 byte", () => expect(serializeHeader(REGTEST_GENESIS).length).toBe(80));
  it("hash blok genesis regtest", () => {
    expect(blockHash(REGTEST_GENESIS)).toBe("0f9188f13cb7b2c71f2a335e3a4fc328bf5beb436012afca590b1a11466e2206");
  });
  it("nonce 2 pada blok genesis regtest memang memenuhi target", () => {
    const r = mineRange({ ...REGTEST_GENESIS, nonce: 0 }, bitsToTarget(0x207fffff), 2, 1);
    expect(r.nonce).toBe(2);
    expect(r.hash).toBe("0f9188f13cb7b2c71f2a335e3a4fc328bf5beb436012afca590b1a11466e2206");
    expect(r.attempts).toBe(1);
  });
  it("mengubah satu bit header mengubah hash total", () => {
    expect(blockHash({ ...REGTEST_GENESIS, nonce: 3 })).not.toBe(blockHash(REGTEST_GENESIS));
  });
});

describe("target format compact (bits)", () => {
  it("0x1d00ffff = target kesulitan 1", () => {
    expect(targetHex(bitsToTarget(0x1d00ffff))).toBe("00000000ffff" + "0".repeat(52));
    expect(difficultyOf(DIFFICULTY_1_TARGET)).toBe(1);
  });
  it("0x207fffff (regtest)", () => expect(targetHex(bitsToTarget(0x207fffff))).toBe("7fffff" + "0".repeat(58)));
  it("0x1b0404cb (contoh wiki Bitcoin)", () => expect(targetHex(bitsToTarget(0x1b0404cb))).toBe("0".repeat(10) + "0404cb" + "0".repeat(48)));
  it("round trip target <-> bits", () => {
    for (const b of [0x1d00ffff, 0x207fffff, 0x1b0404cb, 0x170e2e5a]) expect(targetToBits(bitsToTarget(b))).toBe(b);
  });
  it("bits negatif atau terlalu besar ditolak", () => {
    expect(() => bitsToTarget(0x04923456)).toThrow();
    expect(() => bitsToTarget(0x2200ffff)).toThrow();
  });
  it("target n bit nol: perkiraan percobaan = 2^n", () => {
    expect(expectedAttempts(targetForZeroBits(10))).toBe(1024);
    expect(leadingZeroBits(targetHex(targetForZeroBits(12)))).toBe(12);
    expect(leadingZeroBits("0000f")).toBe(16);
    expect(leadingZeroBits("1")).toBe(3);
  });
});

describe("proof of work", () => {
  const base: Header = { ...REGTEST_GENESIS, bits: zeroBitsToCompact(10), nonce: 0 };
  it("nonce yang ditemukan memang memenuhi target dan hash sama dengan blockHash", () => {
    const t = bitsToTarget(base.bits);
    const r = mineRange(base, t, 0, 1_000_000);
    expect(r.nonce).not.toBeNull();
    expect(r.hash).toBe(blockHash({ ...base, nonce: r.nonce! }));
    expect(BigInt("0x" + r.hash!) <= t).toBe(true);
    expect(leadingZeroBits(r.hash!)).toBeGreaterThanOrEqual(10);
  });
  it("rentang pendek bisa gagal (nonce null)", () => {
    expect(mineRange({ ...base, bits: zeroBitsToCompact(30) }, bitsToTarget(zeroBitsToCompact(30)), 0, 50).nonce).toBeNull();
  });
  it("rata-rata percobaan mendekati 2^bit (40 header berbeda, 8 bit)", () => {
    let total = 0;
    for (let i = 0; i < 40; i++) {
      const h: Header = { ...base, time: 1_000_000 + i, bits: zeroBitsToCompact(8) };
      total += mineRange(h, bitsToTarget(h.bits), 0, 100_000).attempts;
    }
    const avg = total / 40;
    expect(avg).toBeGreaterThan(130);
    expect(avg).toBeLessThan(500);
  });
});

describe("Merkle tree (silang dengan implementasi Python di bitcoin-lab)", () => {
  const ids = (xs: string[]) => xs.map(txidFromText);
  it("txid edukatif", () => expect(txidFromText("A")).toBe("425ea523fee4a4451246a49a08174424ee3fdc03d40926ad46ffe0e671efd61c"));
  it("1 tx: akar = txid", () => expect(buildMerkle(ids(["A"])).root).toBe("425ea523fee4a4451246a49a08174424ee3fdc03d40926ad46ffe0e671efd61c"));
  it("2 tx", () => expect(buildMerkle(ids(["A", "B"])).root).toBe("5f0a69d3193c46c40787ab032fcc1a788cc9ca7246e9413fa1bb3c8a6f034743"));
  it("3 tx (ganjil: duplikasi elemen terakhir)", () => {
    const t = buildMerkle(ids(["A", "B", "C"]));
    expect(t.root).toBe("84388139ab9878ce3a5aaa31978368b2fddf06a5286102feeb3366594e6b86d4");
    expect(t.duplicated).toEqual([true, false]);
  });
  it("5 tx", () => expect(buildMerkle(ids(["A", "B", "C", "D", "E"])).root).toBe("3f1046a4e011b6be90292057d1b8368cd3c3ab49e3a9d24181a7a38f66fa6ba4"));
  it("mengubah satu transaksi mengubah akar; jalur ke akar benar", () => {
    const a = buildMerkle(ids(["A", "B", "C", "D"]));
    const b = buildMerkle(ids(["A", "B", "X", "D"]));
    expect(a.root).not.toBe(b.root);
    expect(a.levels[1][0]).toBe(b.levels[1][0]); // cabang kiri tidak berubah
    expect(a.levels[1][1]).not.toBe(b.levels[1][1]);
    expect(pathToRoot(a, 2)).toEqual([2, 1, 0]);
  });
  it("tanpa transaksi ditolak", () => expect(() => buildMerkle([])).toThrow());
  it("bukti Merkle valid untuk tiap transaksi, dengan ~log2(n) hash", () => {
    const leaves = ids(["A", "B", "C", "D", "E"]);
    const t = buildMerkle(leaves);
    leaves.forEach((id, i) => {
      const p = merkleProof(t, i);
      expect(p.length).toBe(3);
      expect(verifyProof(id, p, t.root).ok).toBe(true);
    });
  });
  it("bukti gagal untuk transaksi palsu atau akar lain", () => {
    const t = buildMerkle(ids(["A", "B", "C", "D"]));
    const p = merkleProof(t, 1);
    expect(verifyProof(txidFromText("palsu"), p, t.root).ok).toBe(false);
    expect(verifyProof(txidFromText("B"), p, buildMerkle(ids(["A", "B", "C", "Z"])).root).ok).toBe(false);
  });
  it("indeks di luar rentang ditolak", () => expect(() => merkleProof(buildMerkle(ids(["A"])), 3)).toThrow());
});

describe("rantai blok edukatif", () => {
  const make = () => buildChain(["Alice → Bob 1", "Bob → Carol 0,5", "Carol → Dave 0,2", "Dave → Eve 0,1"]);
  it("rantai baru valid seluruhnya, hash memenuhi target", () => {
    const { chain, attempts } = make();
    expect(validateChain(chain).every((s) => s.valid)).toBe(true);
    expect(attempts).toBeGreaterThan(4);
    expect(chain[1].prevHash).toBe(hashOf(chain[0]));
  });
  it("ubah data blok 1: blok 1 gagal PoW dan blok 2 putus sambungan", () => {
    const { chain } = make();
    chain[1].data = "Bob → Mallory 100";
    const s = validateChain(chain);
    expect(s[0].valid).toBe(true);
    expect(s[1].powOk).toBe(false);
    expect(s[2].linkOk).toBe(false);
    expect(s[1].valid || s[2].valid).toBe(false);
  });
  it("tambang ulang hanya blok yang diubah: blok itu valid, tetapi blok berikutnya masih putus", () => {
    const { chain } = make();
    chain[1].data = "Bob → Mallory 100";
    mineBlock(chain[1]);
    const s = validateChain(chain);
    expect(s[1].powOk).toBe(true);
    expect(s[1].linkOk).toBe(true);
    expect(s[2].linkOk).toBe(false);
  });
  it("tambang ulang dari blok yang diubah sampai akhir memulihkan rantai (dengan biaya berkali-kali lipat)", () => {
    const { chain } = make();
    chain[1].data = "Bob → Mallory 100";
    const cost = remine(chain, 1, 3);
    expect(validateChain(chain).every((s) => s.valid)).toBe(true);
    expect(cost).toBeGreaterThan(3);
  });
  it("blok genesis harus menunjuk hash nol", () => {
    const { chain } = make();
    chain[0].prevHash = "1".repeat(64);
    expect(validateChain(chain)[0].linkOk).toBe(false);
  });
});

describe("nonce prasetel rantai bawaan", () => {
  it("sama persis dengan hasil menambang dari nol (nonce dan jumlah percobaan)", () => {
    expect(PRESET_NONCES.size).toBeGreaterThan(0);
    for (const [key, nonces] of PRESET_NONCES) {
      const datas = key.split("\n");
      const mined = mineChain(datas);
      expect(mined.chain.map((b) => b.nonce)).toEqual([...nonces]);
      expect(buildChain(datas)).toEqual(mined);
    }
  });
  it("nonce yang tidak lolos verifikasi diabaikan: rantai tetap ditambang dan valid", () => {
    const datas = ["Alice → Bob 1", "Bob → Carol 0,5", "Carol → Dave 0,2", "Dave → Eve 0,1"];
    const map = PRESET_NONCES as Map<string, readonly number[]>;
    const saved = map.get(datas.join("\n"))!;
    map.set(datas.join("\n"), [1, 2, 3, 4]);
    try {
      const r = buildChain(datas);
      expect(validateChain(r.chain).every((s) => s.valid)).toBe(true);
      expect(r.chain.map((b) => b.nonce)).toEqual([...saved]);
    } finally {
      map.set(datas.join("\n"), saved);
    }
  });
});
