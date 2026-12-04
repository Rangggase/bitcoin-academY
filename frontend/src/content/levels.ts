// Konten lengkap ke-16 level (teks pelajaran, latihan, checklist, kuis, sumber). BERAT (±77 KB gzip): hanya diimpor oleh
// halaman level (ui/levelPages.ts, dimuat malas), tes, dan alat. Landing, peta, dan palet perintah memakai meta.ts.
import type { LevelId, ModuleId } from "../progress/store";
import { m1Expert } from "./m1-expert";
import { m1Mahir } from "./m1-mahir";
import { m1Menengah } from "./m1-menengah";
import { m1Pemula } from "./m1-pemula";
import { m2Expert } from "./m2-expert";
import { m4Expert } from "./m4-expert";
import { m4Mahir } from "./m4-mahir";
import { m4Menengah } from "./m4-menengah";
import { m4Pemula } from "./m4-pemula";
import { m3Expert } from "./m3-expert";
import { m3Mahir } from "./m3-mahir";
import { m3Menengah } from "./m3-menengah";
import { m3Pemula } from "./m3-pemula";
import { m2Mahir } from "./m2-mahir";
import { m2Menengah } from "./m2-menengah";
import { m2Pemula } from "./m2-pemula";
import type { LevelContent } from "./types";

export const CONTENT: LevelContent[] = [m1Pemula, m1Menengah, m1Mahir, m1Expert, m2Pemula, m2Menengah, m2Mahir, m2Expert, m3Pemula, m3Menengah, m3Mahir, m3Expert, m4Pemula, m4Menengah, m4Mahir, m4Expert];

export function getLevel(m: ModuleId, l: LevelId): LevelContent | undefined {
  return CONTENT.find((c) => c.module === m && c.level === l);
}
