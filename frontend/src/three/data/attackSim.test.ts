import { describe, expect, it } from "vitest";
import { attackerSuccess, simulateAttack } from "../../core/consensus";
import { selfishRevenue, simulateSelfish } from "../../core/security";
import { GIVE_UP, LOG_KEEP, finishRace, newDoubleSpend, newSelfish, nextRace, raceExact, raceMany, selfishShare, stepDouble, stepSelfish } from "./attackSim";

describe("double spend: hitungan pasti", () => {
  it("z = 0: lebih panjang = q/p (gambler's ruin satu langkah); menyusul = pasti", () => {
    expect(raceExact(0.25, 0, true)).toBeCloseTo(0.25 / 0.75, 12);
    expect(raceExact(0.25, 0, false)).toBe(1);
  });
  it("mayoritas (q ≥ 0,5) selalu berhasil, q = 0 tidak pernah", () => {
    expect(raceExact(0.5, 6)).toBe(1);
    expect(raceExact(0.55, 6)).toBe(1);
    expect(raceExact(0, 6)).toBe(0);
  });
  it("versi 'menyusul' cocok dengan Monte Carlo core/consensus.simulateAttack (aturan menyusul)", () => {
    for (const [q, z] of [[0.1, 2], [0.3, 3], [0.4, 5]] as const) {
      const mc = simulateAttack(q, z, 60_000, 11);
      const exact = raceExact(q, z, false);
      const se = Math.sqrt((exact * (1 - exact)) / mc.trials);
      expect(Math.abs(mc.rate - exact)).toBeLessThan(4 * se + 1e-4);
    }
  });
  it("rumus Poisson whitepaper hanya pendekatan: orde sama, tetapi meremehkan untuk q kecil (Rosenfeld 2012)", () => {
    // q = 10%, z = 5: whitepaper 0,0009137 (tabelnya), hitungan pasti 0,0017818.
    expect(attackerSuccess(0.1, 5)).toBeCloseTo(0.0009137, 7);
    expect(raceExact(0.1, 5, false)).toBeCloseTo(0.0017818, 7);
    for (const [q, z] of [[0.1, 5], [0.3, 6], [0.45, 6]] as const) {
      const ratio = raceExact(q, z, false) / attackerSuccess(q, z);
      expect(ratio).toBeGreaterThan(0.5);
      expect(ratio).toBeLessThan(2.5);
    }
  });
  it("aturan 'harus lebih panjang' selalu lebih kecil dari 'menyusul' dan turun dengan z", () => {
    let prev = 1;
    for (let z = 0; z <= 8; z++) {
      const s = raceExact(0.3, z, true);
      expect(s).toBeLessThan(raceExact(0.3, z, false));
      expect(s).toBeLessThan(prev);
      prev = s;
    }
  });
  it("Monte Carlo raceMany (aturan simulasi) cocok dengan hitungan pasti", () => {
    for (const [q, z] of [[0.2, 1], [0.3, 2], [0.4, 4], [0.45, 6]] as const) {
      const mc = raceMany(q, z, 40_000, 5);
      const exact = raceExact(q, z, true);
      const se = Math.sqrt((exact * (1 - exact)) / mc.trials);
      // Batas menyerah 60 blok mengurangi peluang sangat sedikit: (q/p)^61 ≤ 0,0005 untuk q = 0,45.
      expect(Math.abs(mc.rate - exact)).toBeLessThan(4 * se + 0.001);
    }
  });
});

describe("double spend: langkah demi langkah", () => {
  it("balapan menang: barang dikirim setelah z konfirmasi, cabang rahasia lebih panjang dirilis, tx-bayar batal", () => {
    let won = null;
    for (let seed = 1; seed < 200 && !won; seed++) {
      const s = newDoubleSpend(0.45, 2, seed);
      finishRace(s);
      if (s.outcome === "menang") won = s;
    }
    expect(won).not.toBeNull();
    const s = won!;
    expect(s.delivered).not.toBeNull();
    expect(s.priv.length).toBeGreaterThan(s.pub.length);
    expect(s.pub.length).toBeGreaterThanOrEqual(2);
    expect(s.pub[0].tx).toBe("tx-bayar");
    expect(s.priv[0].tx).toBe("tx-balik");
    expect(s.priv.every((b) => b.status === "utama") && s.pub.every((b) => b.status === "yatim")).toBe(true);
    expect(s.log.at(-1)).toMatch(/tx-bayar batal/);
  });
  it("cabang rahasia yang lebih panjang SEBELUM barang dikirim tidak dirilis", () => {
    for (let seed = 1; seed < 300; seed++) {
      const s = newDoubleSpend(0.4, 3, seed);
      while (!s.outcome) {
        stepDouble(s);
        if (s.delivered === null) expect(s.priv.every((b) => b.status === "rahasia")).toBe(true);
        if (s.outcome === "menang") expect(s.delivered).not.toBeNull();
      }
    }
  });
  it("seri tidak cukup: rilis hanya saat lebih panjang", () => {
    for (let seed = 1; seed < 300; seed++) {
      const s = newDoubleSpend(0.35, 1, seed);
      while (!s.outcome) {
        stepDouble(s);
        if (!s.outcome) expect(s.delivered === null || s.priv.length <= s.pub.length).toBe(true);
      }
    }
  });
  it("penyerang menyerah setelah tertinggal lebih dari batas; tidak ada langkah setelah selesai", () => {
    const s = newDoubleSpend(0.05, 1, 3);
    finishRace(s);
    expect(s.outcome).toBe("gagal");
    expect(s.pub.length - s.priv.length).toBe(GIVE_UP + 1);
    const st = s.step;
    stepDouble(s);
    expect(s.step).toBe(st);
    nextRace(s);
    expect(s.outcome).toBeNull();
    expect(s.race).toBe(2);
    expect(s.history).toEqual({ wins: 0, total: 1 });
    expect(s.main.at(-1)!.owner).toBe("jujur");
  });
  it("z = 0: barang langsung dikirim, blok penyerang pertama yang membuatnya unggul langsung dirilis", () => {
    const s = newDoubleSpend(0.3, 0, 9);
    expect(s.delivered).toBe(0);
    while (!s.outcome) stepDouble(s);
    if (s.outcome === "menang") expect(s.priv.length).toBe(s.pub.length + 1);
  });
  it("deterministik per benih", () => {
    const a = newDoubleSpend(0.3, 3, 42), b = newDoubleSpend(0.3, 3, 42);
    finishRace(a); finishRace(b);
    expect(a.log).toEqual(b.log);
  });
});

describe("selfish mining: blok eksplisit = core/security.simulateSelfish", () => {
  it("hitungan pool, jujur, dan yatim sama persis untuk benih dan parameter yang sama", () => {
    for (const [alpha, gamma, steps, seed] of [[0.35, 0.5, 5000, 3], [0.25, 0, 3000, 8], [0.45, 1, 4000, 13], [0.3, 0.25, 777, 1]] as const) {
      const s = newSelfish(alpha, gamma, seed);
      for (let i = 0; i < steps; i++) stepSelfish(s);
      const ref = simulateSelfish(alpha, gamma, steps, seed);
      expect([s.pool, s.honest, s.orphH, s.orphP]).toEqual([ref.poolBlocks, ref.honestBlocks, ref.orphanedHonest, ref.orphanedPool]);
      expect(selfishShare(s)).toBeCloseTo(ref.share, 12);
    }
  });
  it("invarian: tinggi rantai utama menerus, cabang konsisten, status benar", () => {
    const s = newSelfish(0.4, 0.5, 21);
    for (let i = 0; i < 3000; i++) {
      stepSelfish(s);
      for (let k = 1; k < s.main.length; k++) expect(s.main[k].height).toBe(s.main[k - 1].height + 1);
      const base = s.main.at(-1)!.height;
      s.priv.forEach((b, k) => expect(b.height).toBe(base + k + 1));
      s.pub.forEach((b, k) => expect(b.height).toBe(base + k + 1));
      if (s.tie) expect([s.priv.length, s.pub.length, s.priv[0].status]).toEqual([1, 1, "publik"]);
      else if (s.priv.length) expect(s.priv.length - s.pub.length).toBeGreaterThanOrEqual(2 - (s.pub.length === 0 ? 1 : 0));
      expect(s.orphans.every((b) => b.status === "yatim")).toBe(true);
    }
  });
  it("pendapatan jangka panjang mendekati rumus Eyal & Sirer dan di atas α bila α di atas ambang", () => {
    const s = newSelfish(0.35, 0.5, 4);
    for (let i = 0; i < 200_000; i++) stepSelfish(s);
    expect(Math.abs(selfishShare(s) - selfishRevenue(0.35, 0.5))).toBeLessThan(0.01);
    expect(selfishShare(s)).toBeGreaterThan(0.35);
  });
  it("seri lalu γ: cabang yang menang menentukan blok yatim", () => {
    let sawPoolWin = false, sawHonestWin = false;
    for (let seed = 1; seed < 200 && !(sawPoolWin && sawHonestWin); seed++) {
      const s = newSelfish(0.3, 0.5, seed);
      for (let i = 0; i < 40; i++) {
        const wasTie = s.tie;
        const before = { orphH: s.orphH, orphP: s.orphP };
        stepSelfish(s);
        if (wasTie && s.orphP > before.orphP) { sawHonestWin = true; expect(s.orphans.at(-1)!.owner).toBe("penyerang"); }
        if (wasTie && s.orphH > before.orphH) { sawPoolWin = true; expect(s.orphans.at(-1)!.owner).toBe("jujur"); }
      }
    }
    expect(sawPoolWin && sawHonestWin).toBe(true);
  });
  it("parameter tidak sah ditolak", () => {
    expect(() => newSelfish(0.5, 0.5)).toThrow();
    expect(() => newSelfish(0.3, 1.2)).toThrow();
    expect(() => newDoubleSpend(0, 1)).toThrow();
    expect(() => newDoubleSpend(0.3, -1)).toThrow();
  });
});

describe("log simulasi dibatasi (simulasi yang dibiarkan berjalan)", () => {
  it("selfish: 5.000 langkah tidak menumpuk 5.000 baris log; baris terakhir tetap kejadian terbaru", () => {
    const a = newSelfish(0.35, 0.5, 7), b = newSelfish(0.35, 0.5, 7);
    for (let i = 0; i < 5000; i++) stepSelfish(a);
    for (let i = 0; i < 37; i++) stepSelfish(b);
    expect(a.log.length).toBeGreaterThanOrEqual(LOG_KEEP);
    expect(a.log.length).toBeLessThanOrEqual(LOG_KEEP * 2);
    expect(a.log.at(-1)).toMatch(/^Langkah 5000: /);
    expect(b.log).toHaveLength(37); // di bawah batas: tidak ada yang dipangkas
  });
  it("double spend: banyak balapan, log tetap terbatas", () => {
    const s = newDoubleSpend(0.3, 2, 7);
    for (let i = 0; i < 20000; i++) { if (s.outcome) nextRace(s); else stepDouble(s); }
    expect(s.race).toBeGreaterThan(100);
    expect(s.log.length).toBeLessThanOrEqual(LOG_KEEP * 2);
    expect(s.log.at(-1)).toMatch(/Balapan|konfirmasi|merilis|menyerah/);
  });
});

describe("tampilan serangan (attackView)", () => {
  it("jalur: utama 0, cabang jujur +1, penyerang −1, yatim ±2; jendela maksimal COLS tinggi", async () => {
    const { COLS, doubleView, selfishView } = await import("./attackView");
    const s = newSelfish(0.4, 0.5, 2);
    for (let i = 0; i < 400; i++) stepSelfish(s);
    const v = selfishView(s);
    const hs = v.blocks.map((b) => b.height);
    expect(Math.max(...hs) - Math.min(...hs)).toBeLessThan(COLS);
    for (const b of v.blocks) {
      if (b.status === "utama") expect(b.lane).toBe(0);
      if (b.status === "yatim") expect(b.lane).toBe(b.owner === "penyerang" ? -2 : 2);
      if (b.status === "rahasia" || b.status === "publik") expect(b.lane).toBe(b.owner === "penyerang" ? -1 : 1);
    }
    expect(v.fairPct).toBeCloseTo(40, 9);
    expect(v.bars.map((b) => b.key)).toEqual(["hash", "share", "formula"]);
    const d = newDoubleSpend(0.3, 2, 4);
    const v0 = doubleView(d, { wins: 0, total: 0 });
    expect(v0.bars.map((b) => b.key)).toEqual(["hash", "exact"]);
    expect(v0.merchant).toMatchObject({ block: null, conf: 0, z: 2, delivered: false, voided: false });
    finishRace(d);
    const v1 = doubleView(d, { wins: d.history.wins, total: d.history.total });
    expect(v1.bars.at(-1)!.key).toBe("obs");
    expect(v1.merchant!.block).toBe(d.pub[0].id);
    expect(v1.merchant!.voided).toBe(d.outcome === "menang");
    expect(v1.eventKey).not.toBe(v0.eventKey);
  });
});
