import { describe, expect, it } from "vitest";
import { gradeQuiz } from "./quiz";
import type { QuizQuestion } from "./types";

const qs: QuizQuestion[] = [
  { id: "a", q: "?", options: ["x", "y"], answer: 1, why: "" },
  { id: "b", q: "?", options: ["x", "y", "z"], answer: 0, why: "" },
];

describe("gradeQuiz", () => {
  it("semua benar", () => expect(gradeQuiz(qs, { a: 1, b: 0 }).score).toBe(1));
  it("sebagian benar", () => {
    const r = gradeQuiz(qs, { a: 1, b: 2 });
    expect(r.correct).toBe(1);
    expect(r.score).toBe(0.5);
    expect(r.perQuestion).toEqual({ a: true, b: false });
  });
  it("tidak dijawab = salah (termasuk indeks 0 yang benar tetap harus dipilih)", () => {
    expect(gradeQuiz(qs, {}).score).toBe(0);
    expect(gradeQuiz(qs, { b: 0 }).perQuestion.b).toBe(true);
  });
  it("kuis kosong tidak membagi nol", () => expect(gradeQuiz([], {}).score).toBe(0));
});
