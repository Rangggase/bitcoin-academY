import { describe, expect, it } from "vitest";
import { type GateInput, broadcastGate } from "./broadcastgate";

const ok: GateInput = {
  hasResult: true, simulatedCoins: false, backendEnabled: true, networkHasExplorer: true, belowMinRelay: false,
  experimentalTamper: false, localSignaturesValid: true, checked: true, typed: "SIARKAN", word: "SIARKAN",
};

describe("gerbang penyiaran", () => {
  it("terbuka hanya bila semua syarat terpenuhi", () => {
    expect(broadcastGate(ok)).toEqual({ allowed: true, reasons: [] });
  });
  it("tiap syarat yang gagal menutup gerbang dengan alasan sendiri", () => {
    const cases: [Partial<GateInput>, RegExp][] = [
      [{ hasResult: false }, /Susun/],
      [{ simulatedCoins: true }, /SIMULASI/],
      [{ backendEnabled: false }, /ACADEMY_ALLOW_BROADCAST/],
      [{ networkHasExplorer: false }, /explorer/],
      [{ belowMinRelay: true }, /minimum relay/],
      [{ experimentalTamper: true }, /eksperimen/],
      [{ localSignaturesValid: false }, /Verifikasi/],
      [{ checked: false }, /Centang/],
      [{ typed: "" }, /Ketik/],
      [{ typed: "siarkan" }, /persis/],
      [{ typed: "SIARKAN " }, /Ketik/],
    ];
    for (const [patch, re] of cases) {
      const g = broadcastGate({ ...ok, ...patch });
      expect(g.allowed, JSON.stringify(patch)).toBe(false);
      expect(g.reasons.join(" ")).toMatch(re);
    }
  });
  it("kata konfirmasi mengikuti yang diminta backend", () => {
    expect(broadcastGate({ ...ok, word: "KIRIM", typed: "SIARKAN" }).allowed).toBe(false);
    expect(broadcastGate({ ...ok, word: "KIRIM", typed: "KIRIM" }).allowed).toBe(true);
  });
  it("beberapa alasan dilaporkan sekaligus", () => {
    expect(broadcastGate({ ...ok, checked: false, typed: "" }).reasons.length).toBe(2);
  });
});
