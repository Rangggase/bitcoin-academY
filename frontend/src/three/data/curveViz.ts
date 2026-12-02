// Matematika ILUSTRASI untuk visual Modul 2 Mahir: kurva y² = x³ + 7 di bidang kecil (mod 17) dan di bilangan real.
// Murni dan publik (tidak ada kunci). Sengaja terpisah dari core/ec (lapisan visual tidak boleh mengimpor kode kunci);
// kesetaraannya dengan core/ec dijaga oleh tes.

export const TOY = { p: 17, b: 7, g: { x: 1, y: 5 } } as const;
export type TPt = { x: number; y: number } | null; // null = O (titik di tak hingga)
export type AddKind = "add" | "double" | "identitas" | "invers";

const mod = (a: number, m: number) => ((a % m) + m) % m;
function inv(a: number, m: number): number {
  const v = mod(a, m);
  for (let i = 1; i < m; i++) if ((v * i) % m === 1) return i;
  throw new Error("tidak punya invers");
}
export const toyOnCurve = (pt: TPt): boolean => pt === null || mod(pt.y * pt.y - pt.x ** 3 - TOY.b, TOY.p) === 0;
export const samePt = (a: TPt, b: TPt) => (a === null || b === null ? a === b : a.x === b.x && a.y === b.y);
export const fmtPt = (p: TPt) => (p === null ? "O" : `(${p.x}, ${p.y})`);

/** Semua titik kurva mainan (tanpa O), urut x lalu y. */
export function toyPoints(): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  for (let x = 0; x < TOY.p; x++) for (let y = 0; y < TOY.p; y++) if (toyOnCurve({ x, y })) out.push({ x, y });
  return out;
}

export interface ToyAdd {
  kind: AddKind;
  lambda: number | null;
  intercept: number | null; // garis y = λx + c (mod p)
  third: TPt; // perpotongan ketiga (−R), sebelum dipantulkan
  result: TPt;
  /** Titik-titik kisi yang dilalui garis "terbungkus" mod p (x = 0..p−1); kosong untuk garis tegak. */
  line: { x: number; y: number }[];
  verticalX: number | null; // garis tegak (P + (−P))
}

export function toyAdd(a: TPt, b: TPt): ToyAdd {
  const p = TOY.p;
  const none = { lambda: null, intercept: null, third: null, line: [], verticalX: null };
  if (a === null) return { ...none, kind: "identitas", result: b };
  if (b === null) return { ...none, kind: "identitas", result: a };
  if (a.x === b.x && mod(a.y + b.y, p) === 0) return { ...none, kind: "invers", result: null, verticalX: a.x };
  const double = a.x === b.x && a.y === b.y;
  const lambda = double ? mod(3 * a.x * a.x * inv(2 * a.y, p), p) : mod((b.y - a.y) * inv(b.x - a.x, p), p);
  const x3 = mod(lambda * lambda - a.x - b.x, p);
  const y3 = mod(lambda * (a.x - x3) - a.y, p);
  const c = mod(a.y - lambda * a.x, p);
  return {
    kind: double ? "double" : "add", lambda, intercept: c, third: { x: x3, y: mod(-y3, p) }, result: { x: x3, y: y3 },
    line: Array.from({ length: p }, (_, x) => ({ x, y: mod(lambda * x + c, p) })), verticalX: null,
  };
}

export function toyOrder(pt: TPt): number {
  let acc = pt, m = 1;
  while (acc !== null) { acc = toyAdd(acc, pt).result; m++; if (m > 1000) throw new Error("orde terlalu besar"); }
  return m;
}

export interface ToyMulStep {
  index: number;
  bit: number;
  op: "gandakan" | "tambah G";
  before: TPt; // akumulator sebelum operasi
  add: ToyAdd; // penjumlahan yang dilakukan (acc + acc atau acc + G)
  acc: TPt; // akumulator sesudah
}

/**
 * k·G dengan double-and-add dari bit paling signifikan, sama persis dengan core/ec.scalarMul (tiap bit: gandakan,
 * lalu tambah G bila bit = 1), tetapi setiap operasi menjadi satu langkah animasi.
 */
export function toyMul(k: number): ToyMulStep[] {
  if (!Number.isInteger(k) || k < 1) throw new Error("k harus bilangan bulat ≥ 1");
  const steps: ToyMulStep[] = [];
  let acc: TPt = null;
  for (const ch of k.toString(2)) {
    const bit = Number(ch);
    const d = toyAdd(acc, acc);
    steps.push({ index: steps.length, bit, op: "gandakan", before: acc, add: d, acc: d.result });
    acc = d.result;
    if (bit === 1) {
      const s = toyAdd(acc, TOY.g);
      steps.push({ index: steps.length, bit, op: "tambah G", before: acc, add: s, acc: s.result });
      acc = s.result;
    }
  }
  return steps;
}

// ---------- Bilangan real (intuisi) ----------
export type RPt = { x: number; y: number } | null;
export const X_MIN = -Math.cbrt(7); // y = 0: titik paling kiri kurva
export const realY = (x: number) => Math.sqrt(Math.max(0, x ** 3 + 7));

/** Titik pilihan di kurva real: nama, x, dan cabang (atas/bawah). Nilai y dihitung, bukan ditulis tangan. */
export const REAL_PRESETS: { id: string; x: number; up: boolean }[] = [
  { id: "A", x: -1.5, up: true }, { id: "B", x: 0.5, up: true }, { id: "C", x: -1, up: false }, { id: "D", x: 1, up: true },
  { id: "E", x: 0, up: false }, { id: "F", x: -1.8, up: true }, { id: "G", x: 1.5, up: false }, { id: "H", x: 0.5, up: false },
];
export const realPreset = (id: string): RPt => {
  const p = REAL_PRESETS.find((q) => q.id === id);
  return p ? { x: p.x, y: (p.up ? 1 : -1) * realY(p.x) } : null;
};

export interface RealAdd {
  kind: AddKind;
  lambda: number | null;
  third: RPt;
  result: RPt;
  verticalX: number | null;
}
export function realAdd(a: RPt, b: RPt): RealAdd {
  const none = { lambda: null, third: null, verticalX: null };
  if (a === null) return { ...none, kind: "identitas", result: b };
  if (b === null) return { ...none, kind: "identitas", result: a };
  const eq = (u: number, v: number) => Math.abs(u - v) < 1e-9;
  if (eq(a.x, b.x) && eq(a.y, -b.y)) return { ...none, kind: "invers", result: null, verticalX: a.x };
  const double = eq(a.x, b.x) && eq(a.y, b.y);
  const lambda = double ? (3 * a.x * a.x) / (2 * a.y) : (b.y - a.y) / (b.x - a.x);
  const x3 = lambda * lambda - a.x - b.x;
  const y3 = lambda * (a.x - x3) - a.y;
  return { kind: double ? "double" : "add", lambda, third: { x: x3, y: -y3 }, result: { x: x3, y: y3 }, verticalX: null };
}

/** Potongan garis y = λ(x − x₀) + y₀ di dalam kotak tampilan (untuk digambar). */
export function clipLine(lambda: number, x0: number, y0: number, box: { minX: number; maxX: number; minY: number; maxY: number }): [{ x: number; y: number }, { x: number; y: number }] | null {
  const pts: { x: number; y: number }[] = [];
  const yAt = (x: number) => lambda * (x - x0) + y0;
  const xAt = (y: number) => (y - y0) / lambda + x0;
  for (const x of [box.minX, box.maxX]) { const y = yAt(x); if (y >= box.minY - 1e-9 && y <= box.maxY + 1e-9) pts.push({ x, y }); }
  if (Math.abs(lambda) > 1e-12) for (const y of [box.minY, box.maxY]) { const x = xAt(y); if (x > box.minX && x < box.maxX) pts.push({ x, y }); }
  if (pts.length < 2) return null;
  pts.sort((p, q) => p.x - q.x);
  return [pts[0], pts[pts.length - 1]];
}

// ---------- Langkah animasi penjumlahan ----------
/** 0: P dan Q · 1: garis (lewat dua titik / singgung / tegak) · 2: perpotongan ketiga −R · 3: pantulkan → R. */
export const ADD_STEPS = 4;
export function addStepText(kind: AddKind, step: number): string {
  if (kind === "identitas") return "O adalah elemen identitas: P + O = P. Tidak ada garis yang perlu ditarik.";
  if (kind === "invers") return ["Titik P dan Q = −P (x sama, y dipantulkan).", "Garis lewat keduanya tegak lurus.", "Garis tegak tidak memotong kurva di titik ketiga mana pun.", "Hasilnya O, titik di tak hingga: P + (−P) = O."][step];
  return [
    kind === "double" ? "Menggandakan: P = Q." : "Dua titik P dan Q di kurva.",
    kind === "double" ? "Tarik garis singgung di P: λ = 3x² / 2y." : "Tarik garis lewat P dan Q: λ = Δy / Δx.",
    "Garis memotong kurva di titik ketiga, −R.",
    "Pantulkan −R terhadap sumbu x (y → −y): itulah R = P + Q.",
  ][step];
}
