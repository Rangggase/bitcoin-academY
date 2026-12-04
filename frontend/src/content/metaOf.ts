import type { LevelContent, LevelMeta } from "./types";

/** Bagian ringan dari konten level (dipakai generator meta.ts dan tesnya). */
export const metaOf = (c: LevelContent): LevelMeta => ({
  module: c.module,
  level: c.level,
  title: c.title,
  checklistIds: c.checklist.map((x) => x.id),
  exerciseIds: c.exercises.map((x) => x.id),
});
