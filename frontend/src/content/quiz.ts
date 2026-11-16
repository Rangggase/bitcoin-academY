import type { QuizQuestion } from "./types";

export interface QuizResult {
  correct: number;
  total: number;
  score: number; // 0..1
  perQuestion: Record<string, boolean>;
}

/** answers: id pertanyaan -> indeks opsi yang dipilih. Pertanyaan tanpa jawaban dianggap salah. */
export function gradeQuiz(questions: QuizQuestion[], answers: Record<string, number | undefined>): QuizResult {
  const perQuestion: Record<string, boolean> = {};
  let correct = 0;
  for (const q of questions) {
    const ok = answers[q.id] === q.answer;
    perQuestion[q.id] = ok;
    if (ok) correct++;
  }
  const total = questions.length;
  return { correct, total, score: total ? correct / total : 0, perQuestion };
}
