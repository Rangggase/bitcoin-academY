import { describe, expect, it } from "vitest";
import { RING, activeTxs, chainTo, converged, forkNow, hops, mempoolOf, mineBlock, netStats, newNet, newTx, settle, staleOf, step, tips } from "./netSim";

describe("SIMULASI jaringan (Modul 1 Mahir)", () => {
  it("topologi cincin: penambang berseberangan, Node Anda dekat A", () => {
    expect(hops("A", "B")).toBe(3);
    expect(hops("A", "anda")).toBe(1);
    expect(hops("B", "anda")).toBe(2);
  });

  it("blok menyebar satu lompatan per `delay` langkah", () => {
    const s = newNet(1, 2);
    mineBlock(s, "A");
    expect(s.nodes.n1.tip).toBe("G");
    step(s, { mining: false, traffic: false });
    expect(s.nodes.n1.tip).toBe("G");
    step(s, { mining: false, traffic: false });
    expect([s.nodes.anda.tip, s.nodes.n3.tip, s.nodes.n1.tip]).toEqual(["A1", "A1", "G"]);
    settle(s);
    expect(converged(s)).toBe(true);
  });

  it("fork: dua blok di tinggi sama membelah jaringan menurut first-seen; blok berikutnya memicu reorg", () => {
    const s = newNet(1, 2);
    newTx(s, "A"); // hanya A yang tahu tx1 saat fork terjadi
    forkNow(s);
    mineBlock(s, "B"); // B2 di atas B1, sebelum tx1 sampai ke B
    expect(s.blocks.A1.txs).toContain("tx1");
    expect(s.blocks.B2.txs).not.toContain("tx1");
    // Sebelum B2 menyebar, jaringan terbelah: Node Anda menerima A1 lebih dulu (1 lompatan) dan bertahan di A1.
    for (let i = 0; i < 4; i++) step(s, { mining: false, traffic: false });
    expect(tips(s).length).toBeGreaterThan(1);
    settle(s);
    expect(converged(s)).toBe(true);
    expect(s.nodes.anda.tip).toBe("B2");
    const r = s.reorgs.find((x) => x.node === "anda")!;
    expect(r).toMatchObject({ depth: 1, disconnected: ["A1"], connected: ["B1", "B2"], lostCoinbase: ["coinbase-A1"], returned: ["tx1"] });
    expect(mempoolOf(s, "anda")).toEqual(["tx1"]); // kembali ke mempool, bisa masuk blok berikutnya
    expect(staleOf(s, "anda")).toEqual(["A1"]);
    // Blok berikutnya dari A sekarang dibangun di atas B2 dan memuat tx1 lagi.
    const a2 = mineBlock(s, "A");
    expect(a2.parent).toBe("B2");
    expect(a2.txs).toContain("tx1");
  });

  it("seri tetap di ujung yang pertama diterima (tanpa reorg)", () => {
    const s = newNet(1, 2);
    forkNow(s);
    settle(s);
    expect(s.reorgs).toHaveLength(0);
    expect([s.nodes.anda.tip, s.nodes.n3.tip]).toEqual(["A1", "A1"]);
    expect([s.nodes.n1.tip, s.nodes.n2.tip]).toEqual(["B1", "B1"]);
  });

  it("blok yang tiba sebelum induknya disimpan sebagai yatim lalu disambung", () => {
    const s = newNet(1, 4);
    mineBlock(s, "A");
    s.delay = 1; // A2 menyusul lewat sambungan yang lebih cepat
    mineBlock(s, "A");
    step(s, { mining: false, traffic: false });
    expect(s.nodes.anda.orphans).toEqual(["A2"]);
    settle(s);
    expect(s.nodes.anda.orphans).toEqual([]);
    expect(s.nodes.anda.tip).toBe("A2");
    expect(s.reorgs).toHaveLength(0);
  });

  it("invarian selama 1.500 langkah acak: transaksi unik per rantai, coinbase tidak pernah di mempool", () => {
    const s = newNet(7, 3);
    for (let i = 0; i < 1500; i++) {
      step(s);
      if (i % 50) continue;
      for (const n of RING) {
        const chainTx = chainTo(s, s.nodes[n].tip).flatMap((b) => s.blocks[b].txs);
        expect(new Set(chainTx).size).toBe(chainTx.length);
        expect(mempoolOf(s, n).some((t) => t.startsWith("coinbase-"))).toBe(false);
        expect(mempoolOf(s, n).some((t) => activeTxs(s, n).has(t))).toBe(false);
      }
    }
  });

  it("deterministik untuk benih yang sama; jeda lebih panjang = lebih banyak blok stale", () => {
    const run = (seed: number, delay: number) => { const s = newNet(seed, delay); for (let i = 0; i < 3000; i++) step(s); settle(s); return s; };
    const a = run(3, 2), b = run(3, 2);
    expect(Object.keys(a.blocks)).toEqual(Object.keys(b.blocks));
    expect(a.nodes.anda.tip).toBe(b.nodes.anda.tip);
    const fast = netStats(run(5, 1)), slow = netStats(run(5, 6));
    expect(slow.stale).toBeGreaterThan(fast.stale);
    expect(slow.reorgs).toBeGreaterThan(fast.reorgs);
  });
});

describe("tampilan jaringan (netView)", async () => {
  const { laneBlocks, halvingEras, netView } = await import("./netView");
  it("jalur 0 = rantai aktif Node Anda; cabang kalah pindah ke jalur lain setelah reorg", () => {
    const s = newNet(1, 2);
    forkNow(s);
    settle(s);
    const before = laneBlocks(s);
    expect(before.find((b) => b.id === "A1")!.lane).toBe(0); // Node Anda di A1
    expect(before.find((b) => b.id === "B1")!.lane).toBe(1);
    expect(before.find((b) => b.id === "A1")!.holders).toBe(3); // A, Node Anda, Node 3
    mineBlock(s, "B");
    settle(s);
    const after = laneBlocks(s);
    expect(after.filter((b) => b.lane === 0).map((b) => b.id)).toEqual(["G", "B1", "B2"]);
    expect(after.find((b) => b.id === "A1")).toMatchObject({ lane: 1, active: false, holders: 0 });
    const v = netView(s, "jaringan", 600, 840_000);
    expect(v.reorg).toMatchObject({ node: "anda", disconnected: ["A1"], connected: ["B1", "B2"] });
    expect(v.nodes.every((n) => !n.splitSide)).toBe(true);
  });
  it("jendela 8 tinggi terakhir; setiap tinggi di jalur 0 tepat satu blok", () => {
    const s = newNet(9, 3);
    for (let i = 0; i < 600; i++) step(s);
    const bs = laneBlocks(s);
    const hs = bs.map((b) => b.height);
    expect(Math.max(...hs) - Math.min(...hs)).toBeLessThan(8);
    const lane0 = bs.filter((b) => b.lane === 0).map((b) => b.height);
    expect(new Set(lane0).size).toBe(lane0.length);
  });
  it("era halving dari aturan konsensus: 50 → 25 → 12,5 BTC, pasokan kumulatif mendekati batas", () => {
    const e = halvingEras();
    expect(e.slice(0, 5).map((x) => x.subsidyBtc)).toEqual([50, 25, 12.5, 6.25, 3.125]);
    expect(e[4].start).toBe(840_000);
    expect(e[0].cumulativePct).toBe(50);
    expect(e[3].cumulativePct).toBe(93.75);
    expect(e[9].cumulativePct).toBeGreaterThan(99.9);
  });
});

describe("status blok menurut Node Anda", async () => {
  const { laneBlocks } = await import("./netView");
  it("blok yang masih menyebar = belum sampai (bukan stale), di jalur 0 bila memperpanjang rantai aktif", () => {
    const s = newNet(1, 2);
    mineBlock(s, "B"); // B1 butuh 2 lompatan ke Node Anda
    let b1 = laneBlocks(s).find((b) => b.id === "B1")!;
    expect(b1).toMatchObject({ status: "belum-sampai", lane: 0, active: false });
    settle(s);
    b1 = laneBlocks(s).find((b) => b.id === "B1")!;
    expect(b1).toMatchObject({ status: "aktif", lane: 0 });
    forkNow(s); // A1 dan B2 di tinggi 2: A1 sampai lebih dulu ke Node Anda (1 lompatan)
    settle(s);
    const bs = laneBlocks(s);
    expect(bs.find((b) => b.id === "A1")!.status).toBe("aktif");
    expect(bs.find((b) => b.id === "B2")).toMatchObject({ status: "stale", lane: 1 });
  });
});
