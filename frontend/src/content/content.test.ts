import { describe, expect, it } from "vitest";
import { LEVELS } from "../progress/store";
import { ProgressStore } from "../progress/store";
import { allLevels, GLOSSARY, MODULES, requirementsOf } from "./registry";
import { getLevel } from "./levels";

describe("validasi konten", () => {
  const contents = allLevels()
    .map(({ m, l }) => getLevel(m, l))
    .filter((c) => c !== undefined);

  it("ada konten Modul 1 Pemula", () => expect(getLevel("m1", "pemula")).toBeDefined());

  for (const c of contents) {
    describe(`${c!.module}/${c!.level}`, () => {
      it("kuis valid: id unik, indeks jawaban ada, penjelasan terisi, >= 5 soal", () => {
        const ids = c!.quiz.map((q) => q.id);
        expect(new Set(ids).size).toBe(ids.length);
        expect(c!.quiz.length).toBeGreaterThanOrEqual(5);
        for (const q of c!.quiz) {
          expect(q.options.length).toBeGreaterThanOrEqual(2);
          expect(q.answer).toBeGreaterThanOrEqual(0);
          expect(q.answer).toBeLessThan(q.options.length);
          expect(q.why.length).toBeGreaterThan(10);
        }
      });
      it("jawaban benar tidak selalu di posisi yang sama", () => {
        expect(new Set(c!.quiz.map((q) => q.answer)).size).toBeGreaterThan(1);
      });
      it("ada latihan, checklist, sumber primer (https), dan id unik", () => {
        const ids = [...c!.exercises, ...c!.checklist, ...c!.sections].map((x) => x.id);
        expect(new Set(ids).size).toBe(ids.length);
        expect(c!.exercises.length).toBeGreaterThan(0);
        expect(c!.checklist.length).toBeGreaterThan(0);
        expect(c!.sources.length).toBeGreaterThan(0);
        for (const s of c!.sources) expect(s.url.startsWith("https://")).toBe(true);
      });
      it("setiap bagian punya panel 'Lihat di balik layar' atau widget", () => {
        for (const s of c!.sections) expect(Boolean(s.behindTheScenes || s.widget)).toBe(true);
      });
    });
  }
});

describe("registri dan pembukaan level", () => {
  it("empat modul", () => expect(MODULES.map((m) => m.id)).toEqual(["m1", "m2", "m3", "m4"]));

  it("level tanpa konten tidak pernah dianggap selesai, jadi level di atasnya tetap terkunci", () => {
    const s = new ProgressStore(null);
    expect(s.isComplete("m2", "pemula", requirementsOf("m2", "pemula"))).toBe(false);
    expect(s.isUnlocked("m2", "menengah", (l) => requirementsOf("m2", l))).toBe(false);
  });

  it("menyelesaikan M1 Pemula membuka M1 Menengah (meski kontennya belum dibuat)", () => {
    const s = new ProgressStore(null);
    const c = getLevel("m1", "pemula")!;
    s.recordQuiz("m1", "pemula", 1);
    c.checklist.forEach((x) => s.setChecklist("m1", "pemula", x.id, true));
    c.exercises.forEach((x) => s.setExercise("m1", "pemula", x.id, true));
    expect(s.isUnlocked("m1", "menengah", (l) => requirementsOf("m1", l))).toBe(true);
    expect(s.isUnlocked("m1", "mahir", (l) => requirementsOf("m1", l))).toBe(false);
  });

  it("urutan level", () => expect(LEVELS).toEqual(["pemula", "menengah", "mahir", "expert"]));
});

describe("glosarium", () => {
  it("istilah unik dan berisi definisi", () => {
    const terms = GLOSSARY.map((g) => g.term.toLowerCase());
    expect(new Set(terms).size).toBe(terms.length);
    for (const g of GLOSSARY) expect(g.definition.length).toBeGreaterThan(15);
  });
});
