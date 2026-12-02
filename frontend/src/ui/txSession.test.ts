import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { EMPTY_TX, assertPublicTx, handleTxCommands, publishTx, resetTx, sendTxCommand, subscribeTx, txSnapshot } from "./txSession";

describe("jembatan publik pembuat transaksi", () => {
  it("menolak snapshot yang memuat nilai rahasia; nilai publik lolos", () => {
    const mn = "abandon ability able about above absent absorb abstract absurd abuse access accident";
    const priv = "1e99423a4ed27608a15a2616a2b0e9e52ced330ac530edcc32c8ffc6a526aedd";
    const ok = { ...EMPTY_TX, hasWallet: true, coins: [{ id: "aa:0", txid: "aa", vout: 0, value: 1, confirmations: 1, usable: true, selected: true }] };
    expect(() => assertPublicTx(ok, [mn, priv])).not.toThrow();
    expect(() => assertPublicTx({ ...ok, error: `x ${priv}` }, [mn, priv])).toThrow();
    expect(() => assertPublicTx({ ...ok, network: mn }, [mn, priv])).toThrow();
  });
  it("snapshot diteruskan ke pelanggan; perintah ke widget terbaru saja", () => {
    resetTx();
    const seen: boolean[] = [];
    const off = subscribeTx((s) => seen.push(s.hasWallet));
    publishTx({ ...EMPTY_TX, hasWallet: true });
    expect(txSnapshot().hasWallet).toBe(true);
    off();
    publishTx(EMPTY_TX);
    expect(seen).toEqual([true]);
    expect(sendTxCommand({ kind: "build" })).toBe(false);
    const a: string[] = [], b: string[] = [];
    const offA = handleTxCommands((c) => a.push(c.kind));
    handleTxCommands((c) => b.push(c.kind));
    sendTxCommand({ kind: "demo" });
    offA(); // widget lama dilepas: tidak boleh mencabut penerima yang baru
    sendTxCommand({ kind: "review" });
    expect([a, b]).toEqual([[], ["demo", "review"]]);
    resetTx();
    expect(sendTxCommand({ kind: "build" })).toBe(false);
  });
  it("berkas jembatan tidak mengimpor kode kunci atau jaringan", () => {
    const imports = [...readFileSync("src/ui/txSession.ts", "utf8").matchAll(/from "([^"]+)"/g)].map((m) => m[1]);
    expect(imports).toEqual([]);
  });
});
