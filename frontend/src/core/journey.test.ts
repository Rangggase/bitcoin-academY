import { describe, expect, it } from "vitest";
import { CapstoneStore, type KeyValueStorage } from "../progress/store";
import { branchSteps, parseHeader, verifyInclusion } from "./blockproof";
import { CONCEPTS, assertPublicFacts, capstoneDone, journeySummary, sanitizeFacts } from "./journey";
import { buildMerkle, merkleProof, txidFromText } from "./merkle";

// Data NYATA mempool.space signet (3 Des 2026, blok 333.498): transaksi di posisi 1, cabang 8 hash.
const TXID = "98aa647e870e997c356f65757f22de30de925ed68fa8799bbc1b5cd50155cb12";
const REAL = {
  block_hash: "00000010b9e09705c7b73f5bf3ae69a847656f204cb6418951d45c53e9d7b7c6",
  header_hex: "00000020bcf6a7b0d634d78020d9e8cc598f92627750f8b70888b891facb35d51300000040868b5a2fb0f963567077593417d9dc54150930299069aee346ef6ee73e21d1dcc4106b8b82141dc8a8cf05",
  pos: 1,
  merkle: ["82c0b26cc95f09530b657d62b88ae041ea12c1bbba3b6b01a3670915ce5c01d8", "5eee6ce48f99adbe92f2c5ce43c026e90d00020e115d07d6e21f445194b217dd",
    "8b9cf30ed741ab92a59cac961c9cbf18063309c53e935fc371ada8cb6f562c1f", "8fb80e73c013c9e0a493ce29066f492f1128a04d5914e253e3158b8d7d67e3a4",
    "06aba1cbaf961d7af87f17ed3d22aa841f553d056361e66ce112946c3de205ed", "7d4e1f663ff6033bba5d0c5e4f35914447a0f81cbf17615871a7b022cc76507b",
    "4b2dcf35becfd729f33c143b9aff0b18c07d37a9527273ac93bc05244d743692", "128cbddcb6ccdaad629e4ee15cf974836ae96d0425afc627bfcbaf383e433f9d"],
};

describe("bukti transaksi di blok", () => {
  it("blok signet nyata: hash header, proof of work, dan akar Merkle cocok", () => {
    const v = verifyInclusion(TXID, REAL);
    expect([v.hashOk, v.powOk, v.rootOk, v.ok]).toEqual([true, true, true, true]);
    expect(v.header.merkleRoot).toBe("d1213ee76eef46e3ae69902930091554dcd917345977705663f9b02f5a8b8640");
    expect(v.path).toHaveLength(9);
    expect(v.steps[0].side).toBe("left"); // pos 1: saudara pertama (coinbase) di kiri
    expect(v.zeroBits).toBeGreaterThanOrEqual(24);
  });
  it("kecurangan terdeteksi: posisi salah, cabang diubah, hash blok lain, txid lain", () => {
    expect(verifyInclusion(TXID, { ...REAL, pos: 0 }).rootOk).toBe(false);
    expect(verifyInclusion(TXID, { ...REAL, merkle: ["00".repeat(32), ...REAL.merkle.slice(1)] }).rootOk).toBe(false);
    expect(verifyInclusion(TXID, { ...REAL, block_hash: "11".repeat(32) }).hashOk).toBe(false);
    expect(verifyInclusion("ab".repeat(32), REAL).ok).toBe(false);
    const easy = REAL.header_hex.slice(0, 144) + "ffff7f20" + REAL.header_hex.slice(152); // bits diganti → hash berubah
    expect(verifyInclusion(TXID, { ...REAL, header_hex: easy }).hashOk).toBe(false);
  });
  it("reorg NYATA di signet: blok 333.498 diganti blok lain yang sama-sama sah, transaksi terbukti di keduanya", () => {
    // Diambil ulang dari mempool.space signet (3 Des 2026, beberapa jam setelah data REAL): tinggi dan induk sama, isi berbeda.
    const AFTER = {
      block_hash: "00000002e4f89b4407c21c04845838eccce779a91647e7e4aa63522125cd356a",
      header_hex: "00000020bcf6a7b0d634d78020d9e8cc598f92627750f8b70888b891facb35d513000000c8119066ff597aeb9f24ca9d9ae5494575ccc0b3e629080a125b7ecd75603765dcc4106b8b82141d665d0e0f",
      pos: 1,
      merkle: ["e74ae2733a3496bb85fe1a5930f492e222baf69ad2dc0adc2098cfaa42c92c9a", "5eee6ce48f99adbe92f2c5ce43c026e90d00020e115d07d6e21f445194b217dd",
        "fb1b8e01e18bf59d8c8163ffdd7db07b62865c9aaf83c9a9e26dae7791e37dc7", "6c846b99a31dca31e048d35da81c81fc5276b56e641f5e8b1dc9d372adb22b36",
        "92181ee71d65762e791060dc98c0dae0fa2cb2203c0e3fc8410252ff63d7d2f1", "c93b3afaa7b771a65cf74661208d427e9d04ad824cfb770901b25247a6e09e36",
        "cd1148ca50fb6e68584a5e5c2fbdaf7f9298d84dd07f90312cee54cbbf6fa83a", "75b39222cfcc6bbc863e9a5c0b24614b74c2c48b9057524a455d14ace9a7305d",
        "30a83cc1a2eeac4052dbcbec090d28d6beaacb670d271038e6f6fc47dc93c013", "03073154dc6d009d21ab271ca047566f515a04aa1f037037ea0ceeea90def66d"],
    };
    const a = verifyInclusion(TXID, REAL), b = verifyInclusion(TXID, AFTER);
    expect([a.ok, b.ok]).toEqual([true, true]);
    expect(a.header.prevHash).toBe(b.header.prevHash);
    expect(a.header.time).toBe(b.header.time);
    expect(a.computedHash).not.toBe(b.computedHash);
    expect(a.header.merkleRoot).not.toBe(b.header.merkleRoot);
    // Bukti satu blok tidak berlaku untuk blok penggantinya: inilah mengapa hash blok diambil dari status terbaru.
    expect(verifyInclusion(TXID, { ...AFTER, merkle: REAL.merkle }).rootOk).toBe(false);
  });
  it("cabang dari pohon buatan sendiri (5 daun, level ganjil) terverifikasi untuk setiap posisi", () => {
    const ids = [0, 1, 2, 3, 4].map((i) => txidFromText(`tx ${i}`));
    const tree = buildMerkle(ids);
    for (let i = 0; i < ids.length; i++) {
      const steps = branchSteps(merkleProof(tree, i).map((s) => s.sibling), i);
      expect(steps).toEqual(merkleProof(tree, i));
    }
  });
  it("masukan tidak sah ditolak", () => {
    expect(() => parseHeader("00".repeat(79))).toThrow(/80 byte/);
    expect(() => branchSteps(["zz"], 0)).toThrow(/64 karakter/);
    expect(() => branchSteps(REAL.merkle.slice(0, 2), 4)).toThrow(/tidak cocok/);
    expect(() => verifyInclusion("x", REAL)).toThrow(/txid/);
  });
});

const FACTS = {
  network: "signet", address: "tb1qw508d6qejxtdg4y5r3zarvary0c5xw7kxpjzsx", path: "m/84'/1'/0'/0/0",
  coin: { txid: "5e".repeat(32), vout: 1, value: 10_000, confirmations: 2 },
  tx: { txid: TXID, wtxid: "7c".repeat(32), inputs: 1, inputTotal: 10_000, pay: 4_000, payTo: "tb1qexample", change: 5_718, fee: 282, feeRate: 2, vsize: 141, weight: 561 },
  sentTxid: TXID,
  status: { confirmed: true, confirmations: 3, blockHeight: 333498 },
  proof: { blockHash: REAL.block_hash, blockHeight: 333498, pos: 1, branch: 8, zeroBits: 27, hashOk: true, powOk: true, rootOk: true },
};

describe("ringkasan perjalanan", () => {
  it("memakai angka perjalanan sendiri; input − output = fee tertulis", () => {
    const s = journeySummary(FACTS);
    expect(s.map((x) => x.concept)).toEqual(CONCEPTS.map((c) => c.id));
    expect(s.every((x) => x.done)).toBe(true);
    expect(s[3].text).toContain(FACTS.address);
    expect(s[5].text).toContain("fee 282 sat = 2,00 sat/vB × 141 vB");
    expect(10_000 - 4_000 - 5_718).toBe(282);
    expect(s[7].text).toContain("blok 333.498");
  });
  it("langkah yang belum terjadi ditandai, tidak dikarang", () => {
    const s = journeySummary({ network: "signet" });
    expect(s.some((x) => x.done)).toBe(false);
    expect(s[4].text).toMatch(/Belum ada koin/);
    expect(journeySummary({ ...FACTS, proof: undefined, status: { confirmed: false, confirmations: 0, blockHeight: null } })[7].text).toMatch(/mempool/);
  });
  it("syarat selesai: siar sendiri, bukti blok sah, penjelasan ≥ 200 karakter, semua konsep", () => {
    const all = Object.fromEntries(CONCEPTS.map((c) => [c.id, true]));
    expect(capstoneDone(FACTS, "x".repeat(200), all).done).toBe(true);
    expect(capstoneDone(FACTS, "pendek", all).missing).toHaveLength(1);
    expect(capstoneDone({ ...FACTS, proof: { ...FACTS.proof, powOk: false } }, "x".repeat(200), all).done).toBe(false);
    expect(capstoneDone(FACTS, "x".repeat(200), { ...all, utxo: false }).missing[0]).toMatch(/UTXO/);
  });
  it("sanitasi membuang field asing dan nilai salah bentuk; penjaga menolak rahasia", () => {
    const f = sanitizeFacts({ ...FACTS, mnemonicLeak: "abandon abandon", address: "bc1qmainnet", coin: { txid: "x" } });
    expect(f).not.toHaveProperty("mnemonicLeak");
    expect(f.address).toBeUndefined();
    expect(f.coin).toBeUndefined();
    expect(f.tx?.fee).toBe(282);
    expect(() => assertPublicFacts({ ...FACTS, address: "tb1qrahasiarahasia" }, ["rahasiarahasia"])).toThrow(/rahasia/);
    expect(() => assertPublicFacts(FACTS, ["deadbeefcafebabe"])).not.toThrow();
  });
});

describe("penyimpanan Capstone", () => {
  const mem = (): KeyValueStorage & { data: Map<string, string> } => {
    const data = new Map<string, string>();
    return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
  };
  it("fakta, penjelasan, dan centang bertahan setelah dimuat ulang; perjalanan baru menghapus fakta saja", () => {
    const st = mem();
    const a = new CapstoneStore(st);
    a.mergeFacts({ network: "signet", sentTxid: TXID });
    a.setExplanation("penjelasan saya");
    a.setConcept("utxo", true);
    const b = new CapstoneStore(st);
    expect(b.get().facts.sentTxid).toBe(TXID);
    expect(b.get().explanation).toBe("penjelasan saya");
    b.newJourney("testnet4");
    expect(b.get().facts).toEqual({ network: "testnet4" });
    expect(b.get().concepts).toEqual({ utxo: true });
  });
  it("data rusak tidak membuat crash", () => {
    const st = mem();
    st.setItem("bitcoin-academy:capstone:v1", "{rusak");
    expect(new CapstoneStore(st).get().facts).toEqual({});
  });
});
