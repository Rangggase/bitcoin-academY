import { describe, expect, it } from "vitest";
import { QUALITY, QualityGovernor, initialQuality } from "./quality";
import { DEFAULT_SETTINGS, SettingsStore, sanitize } from "./store";

const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
};

describe("pengaturan visual", () => {
  it("bawaan bila kosong, rusak, atau penyimpanan melempar galat", () => {
    expect(new SettingsStore(null).get()).toEqual(DEFAULT_SETTINGS);
    const bad = mem();
    bad.setItem("bitcoin-academy:visual:v1", "{bukan json");
    expect(new SettingsStore(bad).get()).toEqual(DEFAULT_SETTINGS);
    const thrower = { getItem: () => { throw new Error("diblokir"); }, setItem: () => { throw new Error("diblokir"); } };
    const s = new SettingsStore(thrower);
    expect(() => s.set({ quality: "low" })).not.toThrow();
    expect(s.get().quality).toBe("low");
  });
  it("menyimpan, memuat ulang, dan memberi tahu pendengar", () => {
    const kv = mem();
    const s = new SettingsStore(kv);
    let seen = "";
    s.subscribe((v) => (seen = v.quality));
    s.set({ quality: "medium", reading: true });
    expect(seen).toBe("medium");
    expect(new SettingsStore(kv).get()).toMatchObject({ quality: "medium", reading: true });
  });
  it("membuang field asing dan nilai tak valid", () => {
    const v = sanitize({ quality: "ultra", motion: 3, bloom: "ya", seed: "abandon", extra: 1 });
    expect(v).toEqual(DEFAULT_SETTINGS);
    expect(Object.keys(v)).not.toContain("seed");
  });
});

describe("kualitas", () => {
  const dev = { webgl: true, width: 1440, cores: 8, coarsePointer: false, rendererName: "NVIDIA GeForce RTX" };
  it("tanpa WebGL atau renderer perangkat lunak → mode 2D", () => {
    expect(initialQuality("auto", { ...dev, webgl: false })).toBe("off");
    expect(initialQuality("high", { ...dev, webgl: false })).toBe("off");
    expect(initialQuality("auto", { ...dev, rendererName: "Google SwiftShader" })).toBe("off");
  });
  it("otomatis: ponsel rendah, GPU terintegrasi sedang, desktop kuat tinggi; pilihan pengguna dihormati", () => {
    expect(initialQuality("auto", { ...dev, coarsePointer: true, width: 390 })).toBe("low");
    expect(initialQuality("auto", { ...dev, rendererName: "Intel(R) UHD Graphics 620" })).toBe("medium");
    expect(initialQuality("auto", dev)).toBe("high");
    expect(initialQuality("low", dev)).toBe("low");
  });
  it("tingkat lebih rendah selalu lebih ringan", () => {
    expect(QUALITY.high.mapPoints).toBeGreaterThan(QUALITY.medium.mapPoints);
    expect(QUALITY.medium.packets).toBeGreaterThan(QUALITY.low.packets);
    expect(QUALITY.low.dprMax).toBeLessThanOrEqual(QUALITY.medium.dprMax);
    expect(QUALITY.low.chromatic || QUALITY.medium.chromatic).toBe(false); // ponsel tidak pernah memakai chromatic aberration
  });
});

describe("gubernur kualitas", () => {
  const run = (g: QualityGovernor, fps: number, ms: number, start = 0) => {
    const changes: string[] = [];
    for (let t = start; t < start + ms; t += 1000 / fps) {
      const r = g.frame(1000 / fps, t);
      if (r) changes.push(r);
    }
    return changes;
  };
  it("FPS cukup → tidak berubah", () => {
    expect(run(new QualityGovernor("high"), 60, 5000)).toEqual([]);
  });
  it("FPS rendah 2 detik → turun satu tingkat, lalu menunggu sebelum turun lagi", () => {
    const g = new QualityGovernor("high");
    expect(run(g, 30, 2100)).toEqual(["medium"]);
    expect(run(g, 30, 3000, 2100)).toEqual([]); // masa tunggu
    expect(run(g, 20, 4000, 6200)).toEqual(["low"]);
    expect(run(g, 10, 5000, 11000)).toEqual([]); // low adalah batas bawah otomatis
  });
  it("satu jeda panjang (tab berpindah) tidak memicu penurunan", () => {
    const g = new QualityGovernor("high");
    expect(g.frame(3000, 100)).toBeNull();
    expect(run(g, 60, 3000, 200)).toEqual([]);
  });
});
