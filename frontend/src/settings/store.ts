// Pengaturan visual (kualitas, gerakan, efek, mode baca). Disimpan di localStorage dengan try/catch.
// Hanya preferensi tampilan; tidak pernah memuat data belajar yang sensitif.

export type QualityChoice = "auto" | "high" | "medium" | "low" | "off";
export type MotionChoice = "normal" | "reduced";

export interface VisualSettings {
  quality: QualityChoice;
  motion: MotionChoice;
  bloom: boolean;
  grain: boolean;
  parallax: boolean;
  reading: boolean; // Mode baca: panel padat, tanpa blur dan glow
  devFps: boolean; // tampilkan FPS (mode pengembang)
}

export const DEFAULT_SETTINGS: VisualSettings = { quality: "auto", motion: "normal", bloom: true, grain: true, parallax: true, reading: false, devFps: false };

const STORAGE_KEY = "bitcoin-academy:visual:v1";
const QUALITIES: QualityChoice[] = ["auto", "high", "medium", "low", "off"];

interface KV {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

/** Bersihkan nilai dari penyimpanan: field asing dibuang, tipe salah diganti bawaan. */
export function sanitize(raw: unknown): VisualSettings {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const bool = (k: keyof VisualSettings) => (typeof o[k] === "boolean" ? (o[k] as boolean) : (DEFAULT_SETTINGS[k] as boolean));
  return {
    quality: QUALITIES.includes(o.quality as QualityChoice) ? (o.quality as QualityChoice) : DEFAULT_SETTINGS.quality,
    motion: o.motion === "reduced" ? "reduced" : "normal",
    bloom: bool("bloom"),
    grain: bool("grain"),
    parallax: bool("parallax"),
    reading: bool("reading"),
    devFps: bool("devFps"),
  };
}

export class SettingsStore {
  private value: VisualSettings;
  private listeners = new Set<(s: VisualSettings) => void>();

  constructor(private storage: KV | null) {
    let parsed: unknown = null;
    try {
      const raw = this.storage?.getItem(STORAGE_KEY);
      parsed = raw ? JSON.parse(raw) : null;
    } catch {
      parsed = null; // penyimpanan diblokir atau rusak: pakai bawaan
    }
    this.value = sanitize(parsed);
  }

  get(): VisualSettings {
    return { ...this.value };
  }

  set(patch: Partial<VisualSettings>): void {
    this.value = sanitize({ ...this.value, ...patch });
    try {
      this.storage?.setItem(STORAGE_KEY, JSON.stringify(this.value));
    } catch {
      /* mode privat atau kuota penuh: pengaturan tetap berlaku untuk sesi ini */
    }
    for (const f of this.listeners) f(this.get());
  }

  subscribe(f: (s: VisualSettings) => void): () => void {
    this.listeners.add(f);
    return () => this.listeners.delete(f);
  }
}

export function settingsStorage(): KV | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
