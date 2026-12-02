import { describe, expect, it } from "vitest";
import type { VaultKeyView, VaultView } from "./levelViews";
import { vaultLayout } from "./vault";

const key = (who: VaultKeyView["who"], scriptIndex: number, o: Partial<VaultKeyView> = {}): VaultKeyView =>
  ({ who, glyph: "ab".repeat(32), scriptIndex, signed: false, valid: null, inCombined: false, used: false, ...o });
const view = (o: Partial<VaultView>): VaultView =>
  ({ kind: "vault", mode: "multisig", m: 2, stage: "kosong", tampered: false, keys: [key("Alice", 2), key("Bob", 0), key("Carol", 1)], tap: null, path: "kunci", ...o });

describe("tata letak brankas (Modul 2 Expert)", () => {
  it("awal: m slot kosong, semua kunci diam, pintu terkunci", () => {
    const l = vaultLayout(view({}));
    expect(l.slots).toHaveLength(2);
    expect(l.keys.every((k) => k.state === "diam")).toBe(true);
    expect(l.lock).toBe("terkunci");
    expect(vaultLayout(view({ m: 3 })).slots).toHaveLength(3);
  });
  it("menandatangani belum mengisi slot; menggabung mengisi slot menurut urutan skrip, sisanya cadangan", () => {
    const signed = (who: VaultKeyView["who"], i: number) => key(who, i, { signed: true, valid: true, inCombined: true });
    const keys = [signed("Alice", 2), signed("Bob", 0), signed("Carol", 1)];
    expect(vaultLayout(view({ stage: "diperbarui", keys })).keys.every((k) => k.state === "tanda-tangan")).toBe(true);
    const l = vaultLayout(view({ stage: "digabung", keys }));
    expect(l.keys.find((k) => k.who === "Bob")!.slot).toBe(0);
    expect(l.keys.find((k) => k.who === "Carol")!.slot).toBe(1);
    expect(l.keys.find((k) => k.who === "Alice")!.state).toBe("cadangan");
    expect(l.lock).toBe("siap");
    expect(l.open).toBe(false);
  });
  it("final dengan tanda tangan valid membuka pintu; tanda tangan rusak menandai slot merah dan pintu tetap tertutup", () => {
    const keys = [key("Alice", 2, { signed: true, valid: true, inCombined: true, used: true }), key("Bob", 0), key("Carol", 1, { signed: true, valid: true, inCombined: true, used: true })];
    const l = vaultLayout(view({ stage: "final", keys }));
    expect(l.open).toBe(true);
    expect(l.lock).toBe("terbuka");
    const bad = keys.map((k) => (k.signed ? { ...k, valid: false } : k));
    const r = vaultLayout(view({ stage: "final", keys: bad, tampered: true }));
    expect(r.open).toBe(false);
    expect(r.lock).toBe("rusak");
    expect(r.slots.every((s) => s.bad)).toBe(true);
  });
  it("hanya satu tanda tangan untuk 2-dari-3: satu slot terisi, pintu tetap terkunci", () => {
    const keys = [key("Alice", 2, { signed: true, valid: true, inCombined: true }), key("Bob", 0), key("Carol", 1)];
    const l = vaultLayout(view({ stage: "digabung", keys }));
    expect(l.slots.filter((s) => s.filled)).toHaveLength(1);
    expect(l.lock).toBe("terkunci");
  });
});
