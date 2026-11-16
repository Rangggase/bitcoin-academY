import { describe, expect, it } from "vitest";
import { type KeyValueStorage, PASS_MARK, ProgressStore } from "./store";

class MemStorage implements KeyValueStorage {
  data = new Map<string, string>();
  getItem(k: string) {
    return this.data.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.data.set(k, v);
  }
  removeItem(k: string) {
    this.data.delete(k);
  }
}

const req = { checklistIds: ["c1", "c2"], exerciseIds: ["e1"] };
const reqOf = () => req;

function finish(s: ProgressStore, level: "pemula" | "menengah" = "pemula") {
  s.recordQuiz("m1", level, 1);
  s.setChecklist("m1", level, "c1", true);
  s.setChecklist("m1", level, "c2", true);
  s.setExercise("m1", level, "e1", true);
}

describe("ProgressStore", () => {
  it("level pertama selalu terbuka, level berikutnya terkunci", () => {
    const s = new ProgressStore(new MemStorage());
    expect(s.isUnlocked("m1", "pemula", reqOf)).toBe(true);
    expect(s.isUnlocked("m1", "menengah", reqOf)).toBe(false);
    expect(s.isUnlocked("m1", "expert", reqOf)).toBe(false);
  });

  it("level terbuka hanya jika kuis lulus DAN checklist DAN latihan lengkap", () => {
    const s = new ProgressStore(new MemStorage());
    s.recordQuiz("m1", "pemula", 1);
    expect(s.isUnlocked("m1", "menengah", reqOf)).toBe(false);
    s.setChecklist("m1", "pemula", "c1", true);
    s.setChecklist("m1", "pemula", "c2", true);
    expect(s.isUnlocked("m1", "menengah", reqOf)).toBe(false); // latihan belum
    s.setExercise("m1", "pemula", "e1", true);
    expect(s.isUnlocked("m1", "menengah", reqOf)).toBe(true);
  });

  it("kuis di bawah batas lulus tidak membuka level", () => {
    const s = new ProgressStore(new MemStorage());
    finish(s);
    s.reset();
    s.recordQuiz("m1", "pemula", PASS_MARK - 0.01);
    s.setChecklist("m1", "pemula", "c1", true);
    s.setChecklist("m1", "pemula", "c2", true);
    s.setExercise("m1", "pemula", "e1", true);
    expect(s.isComplete("m1", "pemula", req)).toBe(false);
  });

  it("menyimpan skor terbaik saja", () => {
    const s = new ProgressStore(new MemStorage());
    s.recordQuiz("m1", "pemula", 0.9);
    s.recordQuiz("m1", "pemula", 0.2);
    expect(s.get("m1", "pemula").quizBest).toBe(0.9);
  });

  it("progres bertahan setelah dimuat ulang dari penyimpanan", () => {
    const mem = new MemStorage();
    finish(new ProgressStore(mem));
    const s2 = new ProgressStore(mem);
    expect(s2.isComplete("m1", "pemula", req)).toBe(true);
    expect(s2.isUnlocked("m1", "menengah", reqOf)).toBe(true);
  });

  it("modul berbeda tidak saling memengaruhi", () => {
    const s = new ProgressStore(new MemStorage());
    finish(s);
    expect(s.isComplete("m2", "pemula", req)).toBe(false);
  });

  it("data rusak di penyimpanan tidak membuat crash", () => {
    const mem = new MemStorage();
    mem.setItem("bitcoin-academy:progress:v1", "{bukan json");
    const s = new ProgressStore(mem);
    expect(s.get("m1", "pemula").quizBest).toBe(0);
  });

  it("data berisi nilai aneh dibersihkan (skor di luar rentang, bukan boolean)", () => {
    const mem = new MemStorage();
    mem.setItem(
      "bitcoin-academy:progress:v1",
      JSON.stringify({ "m1/pemula": { quizBest: 99, checklist: { c1: "ya", c2: true }, exercises: 5 } }),
    );
    const p = new ProgressStore(mem).get("m1", "pemula");
    expect(p.quizBest).toBe(1);
    expect(p.checklist).toEqual({ c2: true });
    expect(p.exercises).toEqual({});
  });

  it("tetap berfungsi tanpa penyimpanan (mis. mode privat yang memblokir)", () => {
    const s = new ProgressStore(null);
    finish(s);
    expect(s.isComplete("m1", "pemula", req)).toBe(true);
  });

  it("penyimpanan yang melempar error saat menulis tidak crash", () => {
    const bad: KeyValueStorage = {
      getItem: () => null,
      setItem: () => {
        throw new Error("quota");
      },
      removeItem: () => {},
    };
    const s = new ProgressStore(bad);
    expect(() => s.recordQuiz("m1", "pemula", 1)).not.toThrow();
  });

  it("fraction dan reset", () => {
    const s = new ProgressStore(new MemStorage());
    expect(s.fraction("m1", "pemula", req)).toBe(0);
    finish(s);
    expect(s.fraction("m1", "pemula", req)).toBe(1);
    s.reset();
    expect(s.fraction("m1", "pemula", req)).toBe(0);
  });
});
