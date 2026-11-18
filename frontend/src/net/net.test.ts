import { describe, expect, it } from "vitest";
import { ApiError, fetchFees, fetchTxStatus } from "./api";

const fake = (seen: string[], status = 200, body: unknown = {}): typeof fetch =>
  (async (u: string) => {
    seen.push(u);
    return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  }) as unknown as typeof fetch;

describe("klien status dan fee (baca-saja)", () => {
  it("URL benar dan parameter di-encode", async () => {
    const seen: string[] = [];
    await fetchFees("signet", fake(seen));
    await fetchTxStatus("ab".repeat(32), "testnet4", fake(seen));
    expect(seen).toEqual(["/api/fees?network=signet", `/api/tx/${"ab".repeat(32)}?network=testnet4`]);
  });
  it("404 tidak ditemukan diteruskan dengan pesan backend", async () => {
    const f = fake([], 404, { detail: "Transaksi tidak ditemukan di explorer jaringan ini" });
    await expect(fetchTxStatus("ab".repeat(32), "signet", f)).rejects.toMatchObject({ status: 404 });
    await expect(fetchTxStatus("ab".repeat(32), "signet", f)).rejects.toThrow(/tidak ditemukan/);
  });
  it("429 dan backend mati menghasilkan ApiError yang jelas", async () => {
    await expect(fetchFees("signet", fake([], 429, {}))).rejects.toThrow(/membatasi/);
    const dead = (async () => { throw new TypeError("Failed to fetch"); }) as unknown as typeof fetch;
    await expect(fetchFees("signet", dead)).rejects.toBeInstanceOf(ApiError);
  });
  it("tidak ada kunci atau hex transaksi dalam URL (hanya txid dan jaringan)", async () => {
    const seen: string[] = [];
    await fetchTxStatus("cd".repeat(32), "signet", fake(seen));
    expect(seen[0]).not.toMatch(/mnemonic|priv|seed|wif/i);
    expect(seen[0].length).toBeLessThan(120);
  });
});
