import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { EMPTY_TX, type TxPublic } from "../../ui/txSession";
import { machineState, machineView, segmentRef } from "./m3mVisual";

const tx = (o: Partial<TxPublic> = {}): TxPublic => ({ ...EMPTY_TX, hasWallet: true, network: "Signet", ...o });
const coin = (id: string, value: number, selected = false, usable = true) => ({ id, txid: "ab".repeat(32), vout: 0, value, confirmations: usable ? 1 : 0, usable, selected });
const result = (o: Partial<NonNullable<TxPublic["result"]>> = {}): NonNullable<TxPublic["result"]> => ({
  hex: "00", txid: "11".repeat(32), wtxid: "22".repeat(32),
  inputs: [{ id: "a:0", txid: "ab".repeat(32), value: 50000 }],
  outs: [{ role: "pay", value: 30000, address: "tb1qpay" }, { role: "change", value: 19800, address: "tb1qchange" }],
  inputTotal: 50000, outputTotal: 30000, change: 19800, changeAbsorbed: 0, fee: 200, feeRate: 1.42, vsize: 141, weight: 562, size: 222,
  valid: [true], tampered: false, belowMinRelay: false, ...o,
});

describe("visual mesin transaksi (Modul 3 Menengah)", () => {
  it("segmen hex dipetakan ke objek 3D: input & witness-nya → in:i, output → out:i", () => {
    expect(segmentRef("Input 0: txid asal")).toBe("in:0");
    expect(segmentRef("Witness input 2 item 1")).toBe("in:2");
    expect(segmentRef("Output 1: scriptPubKey")).toBe("out:1");
    expect(segmentRef("Versi")).toBeNull();
    expect(segmentRef("Jumlah input")).toBeNull();
  });
  it("keadaan mesin mengikuti snapshot publik", () => {
    expect(machineState(tx())).toBe("kosong");
    expect(machineState(tx({ coins: [coin("a:0", 50000, true)] }))).toBe("siap");
    expect(machineState(tx({ error: "Dana kurang" }))).toBe("gagal");
    expect(machineState(tx({ result: result() }))).toBe("tersusun");
    expect(machineState(tx({ result: result({ valid: [false] }) }))).toBe("tidak-valid");
    expect(machineState(tx({ result: result({ tampered: true }) }))).toBe("tidak-valid");
    expect(machineState(tx({ result: result(), published: { txid: "11".repeat(32), url: null } }))).toBe("tersiar");
  });
  it("koin input tidak tampil lagi di dompet; output dan fee hanya ada setelah tersusun", () => {
    const coins = [coin("a:0", 50000, true), coin("b:1", 8000), coin("c:2", 900, false, false)];
    const before = machineView(tx({ coins }), null);
    expect(before.inputs.map((c) => c.id)).toEqual(["a:0"]);
    expect(before.wallet.map((c) => c.id)).toEqual(["b:1", "c:2"]);
    expect(before.outs).toEqual([]);
    expect(before.fee).toBeNull();
    const after = machineView(tx({ coins, result: result() }), "out:1");
    expect(after.outs.map((o) => o.role)).toEqual(["pay", "change"]);
    expect(after.fee).toBe(200);
    expect(after.buildKey).toBe("22".repeat(32));
    expect(after.focus).toBe("out:1");
    expect(JSON.stringify(after)).not.toContain("tb1q"); // alamat tidak perlu masuk ke canvas
  });
  it("visual tidak bisa menyiarkan dan tidak mengimpor kode kunci atau jaringan", () => {
    const src = readFileSync("src/modules/level/m3mVisual.ts", "utf8");
    expect(src).not.toMatch(/ports\.|broadcast\(|fetch\(/);
    const imports = [...src.matchAll(/from "([^"]+)"/g)].map((m) => m[1]);
    expect(imports.filter((p) => /ports|Widgets|bip3|wallet|api/i.test(p))).toEqual([]);
  });
});
