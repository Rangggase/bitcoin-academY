import { describe, expect, it } from "vitest";
import type { MachineView } from "./levelViews";
import { MACHINE, conserved, itemAt, machineLayout, meltGlow } from "./txMachine";

const t = (n: number) => n.toString(16).padStart(2, "0").repeat(32);
const base: MachineView = {
  kind: "machine", state: "tersusun", focus: null, buildKey: "ab".repeat(32),
  wallet: [{ id: `${t(3)}:0`, value: 8_000, usable: true, txid: t(3) }],
  inputs: [{ id: `${t(1)}:0`, value: 100_000, txid: t(1) }, { id: `${t(2)}:1`, value: 25_000, txid: t(2) }],
  outs: [{ role: "pay", value: 30_000 }, { role: "change", value: 94_718 }],
  fee: 282,
};
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

describe("mesin transaksi", () => {
  it("tersusun: input berakhir di dalam mesin (dilebur), output lahir dari mesin dan keluar ke kanan", () => {
    const items = machineLayout(base);
    const ins = items.filter((i) => i.kind === "input"), outs = items.filter((i) => i.kind === "pay" || i.kind === "change");
    expect(ins.map((i) => i.key)).toEqual(["in:0", "in:1"]);
    expect(outs.map((i) => [i.key, i.kind, i.value])).toEqual([["out:0", "pay", 30_000], ["out:1", "change", 94_718]]);
    for (const i of ins) { expect(itemAt(i, 1)).toMatchObject({ x: MACHINE.x, y: MACHINE.y }); expect(itemAt(i, 1).r).toBeLessThan(0.1); expect(itemAt(i, 0).x).toBeLessThan(-MACHINE.half); }
    for (const o of outs) { expect(itemAt(o, 0)).toMatchObject({ x: MACHINE.x, y: MACHINE.y }); expect(itemAt(o, 1).x).toBeGreaterThan(MACHINE.half); }
  });
  it("urutan waktu: input masuk sebelum output keluar; pendaran hanya saat peleburan", () => {
    const items = machineLayout(base);
    const lastIn = Math.max(...items.filter((i) => i.kind === "input").map((i) => i.window[1]));
    const firstOut = Math.min(...items.filter((i) => i.kind !== "input" && i.kind !== "wallet").map((i) => i.window[0]));
    expect(lastIn).toBeLessThanOrEqual(firstOut);
    expect(meltGlow(0)).toBe(0);
    expect(meltGlow(0.6)).toBeCloseTo(1, 5);
    expect(meltGlow(1)).toBe(0);
  });
  it("belum tersusun: input menunggu di antrean, tidak ada output; gagal sama", () => {
    for (const state of ["siap", "gagal"] as const) {
      const items = machineLayout({ ...base, state, outs: [], fee: null });
      expect(items.some((i) => i.kind === "pay" || i.kind === "change")).toBe(false);
      for (const i of items.filter((x) => x.kind === "input")) expect(itemAt(i, 1)).toEqual(itemAt(i, 0));
    }
  });
  it("tidak ada koin yang saling menimpa pada posisi akhir, sampai 12 koin per kolom", () => {
    const many: MachineView = { ...base, wallet: Array.from({ length: 12 }, (_, i) => ({ id: `${t(i)}:0`, value: 1000 + i * 900, usable: true, txid: t(i) })), inputs: Array.from({ length: 12 }, (_, i) => ({ id: `${t(i + 40)}:0`, value: 5000 + i, txid: t(i + 40) })) };
    for (const state of ["siap", "tersusun"] as const) {
      const pos = machineLayout({ ...many, state }).map((i) => ({ ...itemAt(i, state === "siap" ? 0 : 1), k: i.key })).filter((p) => p.r > 0.1);
      for (let a = 0; a < pos.length; a++) for (let b = a + 1; b < pos.length; b++) expect(dist(pos[a], pos[b]), `${pos[a].k} vs ${pos[b].k}`).toBeGreaterThanOrEqual(pos[a].r + pos[b].r - 1e-9);
    }
  });
  it("kekekalan: input = output + fee", () => {
    expect(conserved(base)).toBe(true);
    expect(conserved({ ...base, fee: 281 })).toBe(false);
    expect(conserved({ ...base, fee: null })).toBe(false);
  });
});
