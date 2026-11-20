// SATU sumber kebenaran untuk token desain. tokens.css DIHASILKAN dari berkas ini (`npm.cmd run tokens`), dan tes
// memastikan keduanya sinkron. TypeScript (scene 3D, shader) membaca nilai yang sama dari sini.
// Berkas ini sengaja tanpa impor agar bisa dijalankan langsung oleh Node (tools/gen-tokens.ts).

export const color = {
  "bg-void": "#07060B",
  "bg-deep": "#120A10",
  "bg-panel": "rgba(20, 14, 22, 0.62)",
  "bg-panel-solid": "#150E17", // Mode baca: panel padat tanpa blur
  "grid-line": "rgba(95, 245, 232, 0.06)",
  "line-panel": "rgba(95, 245, 232, 0.15)",
  "cyan-core": "#5FF5E8",
  "cyan-mid": "#22D3EE",
  "teal-dim": "#2A8C8A", // BUKAN untuk teks (kontras di atas glow < 4,5); peta titik dan garis saja
  "btc-orange": "#F7931A",
  "text-high": "#E8F6F5",
  "text-mid": "#9FB8B6",
  danger: "#FF4D6D",
  warning: "#FFC857",
  success: "#4ADE80",
  "on-accent": "#07060B", // teks di atas tombol cyan/oranye
  scrim: "rgba(7, 6, 11, 0.72)",
} as const;
export type ColorToken = keyof typeof color;

/** Tiga tingkat glow (dan satu oranye untuk momen penting). */
export const glow = {
  "glow-1": "0 0 6px rgba(95, 245, 232, 0.25)",
  "glow-2": "0 0 14px rgba(95, 245, 232, 0.4)",
  "glow-3": "0 0 28px rgba(95, 245, 232, 0.6)",
  "glow-orange": "0 0 14px rgba(247, 147, 26, 0.45)",
} as const;

export const font = {
  "font-display": '"Space Grotesk", "Segoe UI", system-ui, sans-serif',
  "font-body": 'Inter, "Segoe UI", system-ui, sans-serif',
  "font-mono": '"JetBrains Mono", ui-monospace, Consolas, monospace',
} as const;

/** Skala tipografi (px). */
export const typeScale = [12, 14, 16, 20, 24, 32, 48, 64] as const;

export const motion = {
  "dur-micro": 160,
  "dur-comp": 320,
  "dur-room": 1500,
  "ease-out": "cubic-bezier(0.16, 1, 0.3, 1)",
  "ease-inout": "cubic-bezier(0.65, 0, 0.35, 1)",
} as const;

export const shape = {
  "radius-chip": 4,
  "radius-input": 8,
  "radius-panel": 16,
  "chamfer-panel": 12,
  "chamfer-chip": 6,
  space: 4, // satuan dasar spasi
} as const;

/** Pasangan teks/latar yang WAJIB lulus WCAG AA. Dicek oleh design/contrast.test.ts. */
export const contrastPairs: { fg: ColorToken; bg: ColorToken | "panel-on-deep"; min: number; note: string }[] = [
  ...(["text-high", "text-mid", "cyan-core", "cyan-mid", "btc-orange", "danger", "warning", "success"] as const).flatMap((fg) =>
    (["bg-void", "bg-deep", "panel-on-deep", "bg-panel-solid"] as const).map((bg) => ({ fg, bg, min: 4.5, note: "teks normal" }))),
  { fg: "on-accent", bg: "cyan-core", min: 4.5, note: "teks tombol utama" },
  { fg: "on-accent", bg: "cyan-mid", min: 4.5, note: "teks tombol" },
  { fg: "on-accent", bg: "btc-orange", min: 4.5, note: "teks tombol momen penting" },
  { fg: "on-accent", bg: "warning", min: 4.5, note: "teks badge testnet" },
  { fg: "cyan-mid", bg: "bg-deep", min: 3, note: "outline fokus (non-teks)" },
];

/** CSS yang dihasilkan untuk :root. */
export function tokensCss(): string {
  const px = (n: number) => `${n}px`;
  const lines = [
    ...Object.entries(color).map(([k, v]) => `  --${k}: ${v};`),
    ...Object.entries(glow).map(([k, v]) => `  --${k}: ${v};`),
    ...Object.entries(font).map(([k, v]) => `  --${k}: ${v};`),
    ...typeScale.map((n) => `  --fs-${n}: ${px(n)};`),
    ...Object.entries(motion).map(([k, v]) => `  --${k}: ${typeof v === "number" ? `${v}ms` : v};`),
    ...Object.entries(shape).map(([k, v]) => `  --${k}: ${px(v)};`),
  ];
  return `/* DIHASILKAN dari src/design/tokens.ts oleh tools/gen-tokens.ts. Jangan diedit langsung. */\n:root {\n${lines.join("\n")}\n}\n`;
}
