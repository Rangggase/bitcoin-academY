import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { assertPublicVault, handleMsCommands, handleTapCommands, publishMs, resetVault, sendMsCommand, sendTapCommand, subscribeVault, vaultSnapshot } from "./vaultSession";

describe("jembatan publik widget Expert (brankas)", () => {
  it("menolak snapshot yang memuat nilai rahasia; nilai publik lolos", () => {
    const priv = "1e99423a4ed27608a15a2616a2b0e9e52ced330ac530edcc32c8ffc6a526aedd";
    expect(() => assertPublicVault({ address: "tb1qxyz", pubkey: "02abcdef" }, [priv])).not.toThrow();
    expect(() => assertPublicVault({ message: { text: `gagal ${priv}`, ok: false } }, [priv])).toThrow();
  });
  it("snapshot diteruskan; perintah hanya ke widget terbaru; reset melepas semua penerima", () => {
    resetVault();
    const seen: (number | null)[] = [];
    const off = subscribeVault((s) => seen.push(s.ms?.m ?? null));
    publishMs({ m: 2, signers: [], stage: "kosong", tampered: false, address: "", scriptAsm: "", scriptBytes: 0, final: null, p2trKeyPathVsize: 0, message: null });
    expect(vaultSnapshot().ms?.m).toBe(2);
    off();
    expect(seen).toEqual([2]);
    expect(sendMsCommand({ kind: "creator" })).toBe(false);
    const a: string[] = [], b: string[] = [];
    const offA = handleMsCommands((c) => a.push(c.kind));
    handleMsCommands((c) => b.push(c.kind));
    offA();
    sendMsCommand({ kind: "quick" });
    expect([a, b]).toEqual([[], ["quick"]]);
    const t: boolean[] = [];
    handleTapCommands((c) => t.push(c.on));
    expect(sendTapCommand({ kind: "tree", on: false })).toBe(true);
    expect(t).toEqual([false]);
    resetVault();
    expect(vaultSnapshot()).toEqual({ ms: null, tap: null });
    expect(sendMsCommand({ kind: "reset" })).toBe(false);
    expect(sendTapCommand({ kind: "tree", on: true })).toBe(false);
  });
  it("berkas jembatan tidak mengimpor apa pun (tidak ada kode kunci atau jaringan)", () => {
    const imports = [...readFileSync("src/ui/vaultSession.ts", "utf8").matchAll(/from "([^"]+)"/g)].map((m) => m[1]);
    expect(imports).toEqual([]);
  });
});
