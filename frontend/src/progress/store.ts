// Penyimpanan progres belajar. Hanya di browser (localStorage); tanpa akun, tanpa server.
// Storage disuntikkan agar mudah dites tanpa browser.

import { type JourneyFacts, sanitizeFacts } from "../core/journey";

export type ModuleId = "m1" | "m2" | "m3" | "m4";
export type LevelId = "pemula" | "menengah" | "mahir" | "expert";
export const LEVELS: LevelId[] = ["pemula", "menengah", "mahir", "expert"];
export const LEVEL_LABEL: Record<LevelId, string> = {
  pemula: "Pemula",
  menengah: "Menengah",
  mahir: "Mahir",
  expert: "Expert",
};
export const PASS_MARK = 0.7; // kuis lulus bila >= 70%

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface LevelProgress {
  quizBest: number; // skor terbaik 0..1
  checklist: Record<string, boolean>;
  exercises: Record<string, boolean>;
}

/** Syarat penyelesaian level: tiap item latihan dan checklist ditandai, kuis lulus. */
export interface LevelRequirements {
  checklistIds: string[];
  exerciseIds: string[];
}

type State = Record<string, LevelProgress>; // kunci: "m1/pemula"

const KEY = "bitcoin-academy:progress:v1";

const key = (m: ModuleId, l: LevelId) => `${m}/${l}`;
const empty = (): LevelProgress => ({ quizBest: 0, checklist: {}, exercises: {} });

export class ProgressStore {
  private state: State = {};

  constructor(private storage: KeyValueStorage | null) {
    this.load();
  }

  private load(): void {
    try {
      const raw = this.storage?.getItem(KEY);
      if (!raw) return;
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
          const p = sanitize(v);
          if (p) this.state[k] = p;
        }
      }
    } catch {
      this.state = {}; // data rusak -> mulai bersih, jangan crash
    }
  }

  private save(): void {
    try {
      this.storage?.setItem(KEY, JSON.stringify(this.state));
    } catch {
      /* penyimpanan penuh/diblokir: progres tetap hidup di memori sesi */
    }
  }

  get(m: ModuleId, l: LevelId): LevelProgress {
    return this.state[key(m, l)] ?? empty();
  }

  private mutate(m: ModuleId, l: LevelId, fn: (p: LevelProgress) => void): void {
    const p = this.state[key(m, l)] ?? empty();
    fn(p);
    this.state[key(m, l)] = p;
    this.save();
  }

  setChecklist(m: ModuleId, l: LevelId, id: string, done: boolean): void {
    this.mutate(m, l, (p) => (p.checklist[id] = done));
  }

  setExercise(m: ModuleId, l: LevelId, id: string, done: boolean): void {
    this.mutate(m, l, (p) => (p.exercises[id] = done));
  }

  /** Simpan skor kuis (0..1); hanya skor terbaik yang dipertahankan. */
  recordQuiz(m: ModuleId, l: LevelId, score: number): void {
    const s = Math.max(0, Math.min(1, score));
    this.mutate(m, l, (p) => (p.quizBest = Math.max(p.quizBest, s)));
  }

  isComplete(m: ModuleId, l: LevelId, req: LevelRequirements): boolean {
    const p = this.get(m, l);
    return (
      p.quizBest >= PASS_MARK &&
      req.checklistIds.every((id) => p.checklist[id]) &&
      req.exerciseIds.every((id) => p.exercises[id])
    );
  }

  /** Level pertama selalu terbuka; level berikutnya hanya jika level sebelumnya selesai. */
  isUnlocked(m: ModuleId, l: LevelId, reqOf: (l: LevelId) => LevelRequirements): boolean {
    const i = LEVELS.indexOf(l);
    if (i === 0) return true;
    const prev = LEVELS[i - 1];
    return this.isComplete(m, prev, reqOf(prev));
  }

  /** Ringkasan 0..1 untuk bilah kemajuan. */
  fraction(m: ModuleId, l: LevelId, req: LevelRequirements): number {
    const p = this.get(m, l);
    const total = 1 + req.checklistIds.length + req.exerciseIds.length;
    const done =
      (p.quizBest >= PASS_MARK ? 1 : 0) +
      req.checklistIds.filter((id) => p.checklist[id]).length +
      req.exerciseIds.filter((id) => p.exercises[id]).length;
    return done / total;
  }

  reset(): void {
    this.state = {};
    try {
      this.storage?.removeItem(KEY);
    } catch {
      /* abaikan */
    }
  }

  exportJson(): string {
    return JSON.stringify(this.state, null, 2);
  }
}

function sanitize(v: unknown): LevelProgress | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const bools = (x: unknown): Record<string, boolean> => {
    const out: Record<string, boolean> = {};
    if (x && typeof x === "object")
      for (const [k, val] of Object.entries(x as Record<string, unknown>)) if (val === true) out[k] = true;
    return out;
  };
  const q = typeof o.quizBest === "number" && isFinite(o.quizBest) ? Math.max(0, Math.min(1, o.quizBest)) : 0;
  return { quizBest: q, checklist: bools(o.checklist), exercises: bools(o.exercises) };
}

// ---------- Capstone "Perjalanan Sebuah Koin" ----------
// Hanya fakta PUBLIK (alamat, jumlah, txid, data blok), teks penjelasan, dan centang konsep. Tidak ada rahasia di sini.
const CAP_KEY = "bitcoin-academy:capstone:v1";
export interface CapstoneState {
  facts: JourneyFacts;
  explanation: string;
  concepts: Record<string, boolean>;
}

export class CapstoneStore {
  private state: CapstoneState = { facts: {}, explanation: "", concepts: {} };
  private listeners = new Set<() => void>();

  constructor(private storage: KeyValueStorage | null) {
    try {
      const raw = this.storage?.getItem(CAP_KEY);
      if (raw) {
        const o = JSON.parse(raw) as Record<string, unknown>;
        const concepts: Record<string, boolean> = {};
        if (o.concepts && typeof o.concepts === "object") for (const [k, v] of Object.entries(o.concepts)) if (v === true) concepts[k] = true;
        this.state = { facts: sanitizeFacts(o.facts), explanation: typeof o.explanation === "string" ? o.explanation.slice(0, 5000) : "", concepts };
      }
    } catch {
      /* data rusak -> mulai bersih */
    }
  }

  get(): CapstoneState {
    return { facts: { ...this.state.facts }, explanation: this.state.explanation, concepts: { ...this.state.concepts } };
  }

  private save(): void {
    try {
      this.storage?.setItem(CAP_KEY, JSON.stringify(this.state));
    } catch {
      /* penyimpanan penuh/diblokir */
    }
    for (const f of [...this.listeners]) f();
  }

  /** Gabungkan fakta baru (sudah diperiksa bebas rahasia oleh pemanggil); field yang tidak dikenal dibuang. */
  mergeFacts(f: JourneyFacts): void {
    this.state.facts = sanitizeFacts({ ...this.state.facts, ...f });
    this.save();
  }

  /** Mulai perjalanan baru: fakta lama dihapus, penjelasan dan centang dipertahankan. */
  newJourney(network: string): void {
    this.state.facts = sanitizeFacts({ network });
    this.save();
  }

  setExplanation(t: string): void {
    this.state.explanation = t.slice(0, 5000);
    this.save();
  }

  setConcept(id: string, on: boolean): void {
    if (on) this.state.concepts[id] = true; else delete this.state.concepts[id];
    this.save();
  }

  subscribe(f: () => void): () => void {
    this.listeners.add(f);
    return () => { this.listeners.delete(f); };
  }

  reset(): void {
    this.state = { facts: {}, explanation: "", concepts: {} };
    try {
      this.storage?.removeItem(CAP_KEY);
    } catch {
      /* abaikan */
    }
  }
}

export function browserStorage(): KeyValueStorage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
