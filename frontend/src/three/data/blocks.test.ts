import { describe, expect, it } from "vitest";
import { type ChainBlock, blockVisuals, checkChain, headerLayers, simulatedChain } from "./blocks";

// Blok 1 dan 2 mainnet (data publik, hanya di tes): memastikan perhitungan ulang hash memakai field sesuai urutan Esplora.
const B1: ChainBlock = {
  hash: "00000000839a8e6886ab5951d76f411475428afc90947ee320161bbf18eb6048", height: 1, version: 1,
  prev_hash: "000000000019d6689c085ae165831e934ff763ae46a2a6c172b3f1b60a8ce26f",
  merkle_root: "0e3e2357e806b6cdb1f70b54c3a3a17b6714ee1f0e68bebb44a74b1efd512098",
  time: 1231469665, bits: 486604799, nonce: 2573394689, tx_count: 1, size: 215, weight: 860,
};
const B2: ChainBlock = {
  hash: "000000006a625f06636b8bb6ac7b960a8d03705d1ace08b1a19da3fdcc99ddbd", height: 2, version: 1,
  prev_hash: B1.hash, merkle_root: "9b0fc92260312ce44e74ef369f5c66bbb85848f2eddd5a7a1cde251e54ccfdd5",
  time: 1231469744, bits: 486604799, nonce: 1639830024, tx_count: 1, size: 215, weight: 860,
};

describe("verifikasi rantai di browser", () => {
  it("blok nyata: hash, PoW, dan tautan cocok", () => {
    expect(checkChain([B1, B2])).toEqual([{ hashOk: true, powOk: true, linkOk: null }, { hashOk: true, powOk: true, linkOk: true }]);
  });
  it("satu field diubah → hash tidak cocok; tautan putus terdeteksi", () => {
    expect(checkChain([{ ...B1, nonce: B1.nonce + 1 }])[0].hashOk).toBe(false);
    expect(checkChain([B1, { ...B2, prev_hash: "00".repeat(32) }])[1]).toMatchObject({ hashOk: false, linkOk: false });
    expect(checkChain([B1, { ...B2, height: 5 }])[1].linkOk).toBe(false);
  });
  it("rantai simulasi lolos semua pemeriksaan (ditambang sungguhan dengan target mudah)", () => {
    const c = simulatedChain(6);
    expect(c.map((b) => b.height)).toEqual([1, 2, 3, 4, 5, 6]);
    for (const r of checkChain(c)) expect(r.hashOk && r.powOk && r.linkOk !== false).toBe(true);
  });
});

describe("pemetaan data → visual", () => {
  it("terbaru paling terang; blok lebih penuh lebih besar", () => {
    const v = blockVisuals([{ ...B1, weight: 400_000 }, { ...B2, weight: 4_000_000 }]);
    expect(v[1].glow).toBe(1);
    expect(v[0].glow).toBeLessThan(v[1].glow);
    expect(v[1].scale).toBeGreaterThan(v[0].scale);
    expect(v[1].fullness).toBe(1);
  });
  it("lapisan header: 6 field, total 80 byte", () => {
    const l = headerLayers(B1);
    expect(l.map((x) => x.key)).toEqual(["version", "prev", "merkle", "time", "bits", "nonce"]);
    expect(l.reduce((a, x) => a + x.bytes, 0)).toBe(80);
    expect(l[3].value).toBe("2009-01-09 02:54:25 UTC");
  });
});
