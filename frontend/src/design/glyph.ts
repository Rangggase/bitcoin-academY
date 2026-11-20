// Glif hash (ciri visual C1): 32 byte hash publik → kristal radial 32 jari-jari, panjang jari-jari = nilai byte.
// HANYA untuk data publik (hash blok, txid, hash alamat). Jangan pernah dipakai untuk kunci privat atau seed.
// Glif BUKAN pengganti memeriksa teks hash/alamat; ia alat bantu melihat efek avalanche.

const HEX64 = /^[0-9a-f]{64}$/;

export interface GlyphGeometry {
  points: [number, number][]; // ujung tiap jari-jari, satuan kotak 100×100, pusat (50, 50)
  path: string; // poligon tertutup (atribut d SVG)
  hue: number; // 0..1, dari byte pertama: membedakan glif sekilas tanpa mengandalkan warna saja
}

export function glyphFromHash(hex: string): GlyphGeometry {
  const h = hex.toLowerCase();
  if (!HEX64.test(h)) throw new Error("Glif hanya untuk hash 32 byte (64 karakter heksadesimal).");
  const bytes = Array.from({ length: 32 }, (_, i) => parseInt(h.slice(i * 2, i * 2 + 2), 16));
  const points = bytes.map((b, i): [number, number] => {
    const a = (i / 32) * Math.PI * 2 - Math.PI / 2;
    const r = 12 + (b / 255) * 36; // 12..48: tidak pernah nol agar bentuk tetap terbaca
    return [Number((50 + Math.cos(a) * r).toFixed(2)), Number((50 + Math.sin(a) * r).toFixed(2))];
  });
  const path = `M${points.map(([x, y]) => `${x} ${y}`).join(" L")} Z`;
  return { points, path, hue: bytes[0] / 255 };
}

/** Berapa jari-jari yang berbeda antara dua glif (untuk menjelaskan efek avalanche). */
export function glyphDistance(a: string, b: string): number {
  const pa = glyphFromHash(a).points;
  const pb = glyphFromHash(b).points;
  return pa.filter((p, i) => p[0] !== pb[i][0] || p[1] !== pb[i][1]).length;
}
