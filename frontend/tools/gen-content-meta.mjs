// Hasilkan src/content/meta.ts (judul + ID latihan/checklist tiap level) dari konten lengkap di src/content/levels.ts.
// Meta ini dipakai landing, peta, dan palet perintah supaya bundle awal tidak memuat teks pelajaran (±77 KB gzip).
// Jalankan setelah mengubah judul, latihan, atau checklist level: `npm.cmd run content-meta`.
// Tes `meta.test.ts` gagal bila meta.ts tidak sama dengan konten.
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const server = await createServer({ configFile: false, root: fileURLToPath(new URL("..", import.meta.url)), logLevel: "error", server: { middlewareMode: true } });
try {
  const { CONTENT } = await server.ssrLoadModule("/src/content/levels.ts");
  const { metaOf } = await server.ssrLoadModule("/src/content/metaOf.ts");
  const meta = CONTENT.map(metaOf);
  const out = `// DIHASILKAN oleh tools/gen-content-meta.mjs dari src/content/levels.ts. Jangan diedit langsung.
import type { LevelMeta } from "./types";

export const LEVEL_META: readonly LevelMeta[] = ${JSON.stringify(meta, null, 2)};
`;
  writeFileSync(new URL("../src/content/meta.ts", import.meta.url), out);
  console.log(`meta.ts: ${meta.length} level`);
} finally {
  await server.close();
}
