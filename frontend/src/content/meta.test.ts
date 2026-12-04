import { describe, expect, it } from "vitest";
import { CONTENT } from "./levels";
import { LEVEL_META } from "./meta";
import { metaOf } from "./metaOf";

describe("meta.ts sinkron dengan konten lengkap", () => {
  it("judul dan ID latihan/checklist tiap level sama (jalankan `npm.cmd run content-meta` bila gagal)", () => {
    expect(LEVEL_META).toEqual(CONTENT.map(metaOf));
  });
});
