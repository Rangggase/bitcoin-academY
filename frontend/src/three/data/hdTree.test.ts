import { describe, expect, it } from "vitest";
import { hdLayout, selectedPath } from "./hdTree";

describe("pohon derivasi BIP32", () => {
  const sel = { purpose: 84, account: 0, change: 0 as const, leaves: 5, selectedLeaf: 2 };
  const nodes = hdLayout(sel);
  it("jalur terpilih menyala dari m sampai alamat terpilih (6 node)", () => {
    const path = nodes.filter((n) => n.onPath).map((n) => n.id);
    expect(path).toEqual(["m", "m/84'", "m/84'/1'", "m/84'/1'/0'", "m/84'/1'/0'/0", "m/84'/1'/0'/0/2"]);
    expect(selectedPath(sel)).toBe("m/84'/1'/0'/0/2");
  });
  it("hardened hanya purpose, coin, dan account; change dan index tidak", () => {
    for (const n of nodes) expect(n.hardened).toBe(n.level === "purpose" || n.level === "coin" || n.level === "account");
    expect(nodes.filter((n) => n.hardened).every((n) => n.segment.endsWith("'"))).toBe(true);
  });
  it("cabang lain tampil sebagai tunas: 3 purpose lain, 1 akun lain, 1 rantai lain", () => {
    const stubs = nodes.filter((n) => n.stub);
    expect(stubs.filter((n) => n.level === "purpose").map((n) => n.segment)).toEqual(["44'", "49'", "86'"]);
    expect(stubs.filter((n) => n.level === "account").length).toBe(1);
    expect(stubs.filter((n) => n.level === "change").length).toBe(1);
  });
  it("jumlah daun = jumlah alamat; tiap node (kecuali m) punya induk yang ada", () => {
    expect(nodes.filter((n) => n.level === "index").length).toBe(5);
    const ids = new Set(nodes.map((n) => n.id));
    for (const n of nodes) if (n.id !== "m") expect(ids.has(n.parent!)).toBe(true);
  });
  it("tumbuh mengikuti pilihan: BIP86 akun 1 rantai kembalian", () => {
    const n2 = hdLayout({ purpose: 86, account: 1, change: 1, leaves: 3, selectedLeaf: 0 });
    expect(n2.filter((n) => n.onPath).at(-1)!.id).toBe("m/86'/1'/1'/1/0");
    expect(() => hdLayout({ ...sel, purpose: 45 })).toThrow();
    expect(() => hdLayout({ ...sel, leaves: 11 })).toThrow();
  });
});
