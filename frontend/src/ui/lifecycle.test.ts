import { describe, expect, it } from "vitest";
import { disposeScope, leavePage, onDispose, onLeave, withScope, type Scope } from "./lifecycle";

describe("lifecycle: cakupan pembersih widget", () => {
  it("pembersih tanpa cakupan berjalan saat halaman ditinggalkan, sekali saja", () => {
    const log: string[] = [];
    onDispose(() => log.push("render"));
    onLeave(() => log.push("halaman"));
    leavePage();
    expect(log).toEqual(["halaman", "render"]);
    leavePage();
    expect(log).toEqual(["halaman", "render"]);
  });

  it("pembersih di cakupan cache level TIDAK berjalan saat render ulang, hanya saat cakupan dibuang", () => {
    const log: string[] = [];
    const level: Scope = new Set();
    const w = withScope(level, () => { onDispose(() => log.push("widget level")); return "w"; });
    expect(w).toBe("w");
    leavePage(); // gambar ulang di level yang sama
    expect(log).toEqual([]);
    disposeScope(level); // meninggalkan level
    expect(log).toEqual(["widget level"]);
    expect(level.size).toBe(0);
  });

  it("cakupan bersarang dipulihkan, juga bila pembangun melempar galat", () => {
    const log: string[] = [];
    const a: Scope = new Set(), b: Scope = new Set();
    withScope(a, () => {
      expect(() => withScope(b, () => { onDispose(() => log.push("b")); throw new Error("x"); })).toThrow("x");
      onDispose(() => log.push("a"));
    });
    disposeScope(b);
    disposeScope(a);
    expect(log).toEqual(["b", "a"]);
  });

  it("satu pembersih yang gagal tidak menghentikan yang lain", () => {
    const log: string[] = [];
    const s: Scope = new Set([() => { throw new Error("gagal"); }, () => log.push("tetap jalan")]);
    expect(() => disposeScope(s)).toThrow("gagal");
    expect(log).toEqual(["tetap jalan"]);
  });
});
