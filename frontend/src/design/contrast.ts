// Kontras WCAG 2.x (luminans relatif). Murni; dipakai tes token.

type RGBA = [number, number, number, number];

export function parseColor(c: string): RGBA {
  const s = c.trim();
  if (s.startsWith("#")) {
    const h = s.slice(1);
    if (h.length !== 6) throw new Error(`warna tidak didukung: ${c}`);
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), 1];
  }
  const m = s.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/);
  if (!m) throw new Error(`warna tidak didukung: ${c}`);
  return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? 1 : Number(m[4])];
}

/** Komposit warna semi-transparan di atas latar opak. */
export function over(fg: string, bg: string): string {
  const [r, g, b, a] = parseColor(fg);
  const [R, G, B] = parseColor(bg);
  const mix = (x: number, y: number) => Math.round(a * x + (1 - a) * y).toString(16).padStart(2, "0");
  return `#${mix(r, R)}${mix(g, G)}${mix(b, B)}`;
}

const lin = (v: number) => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
export function luminance(c: string): number {
  const [r, g, b, a] = parseColor(c);
  if (a !== 1) throw new Error("luminans butuh warna opak; komposit dulu dengan over()");
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
