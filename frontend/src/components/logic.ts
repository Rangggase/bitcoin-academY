// Logika murni komponen UI (tanpa DOM), diuji unit.
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";

/** Navigasi keyboard pola ARIA tabs: panah kiri/kanan berputar, Home/End ke ujung. null = tombol tidak ditangani. */
export function tabKeyTarget(key: string, index: number, count: number): number | null {
  if (count <= 0) return null;
  switch (key) {
    case "ArrowRight": return (index + 1) % count;
    case "ArrowLeft": return (index - 1 + count) % count;
    case "Home": return 0;
    case "End": return count - 1;
    default: return null;
  }
}

export interface PaletteItem {
  id: string;
  title: string;
  group: string; // Halaman, Modul, Level, Glosarium
  hint?: string;
  href: string;
  locked?: boolean;
  keywords?: string;
}

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

/**
 * Pencarian command palette: semua kata kueri harus muncul. Skor: judul diawali kueri (3) > ada kata judul diawali
 * kueri (2) > muncul di judul (1) > hanya di kata kunci/petunjuk (0,5). Kueri kosong → urutan asli.
 */
export function searchPalette(items: PaletteItem[], query: string, limit = 8): PaletteItem[] {
  const q = norm(query.trim());
  if (!q) return items.slice(0, limit);
  const words = q.split(/\s+/);
  const scored: { item: PaletteItem; score: number; i: number }[] = [];
  items.forEach((item, i) => {
    const title = norm(item.title);
    const hay = `${title} ${norm(item.keywords ?? "")} ${norm(item.hint ?? "")} ${norm(item.group)}`;
    if (!words.every((w) => hay.includes(w))) return;
    let score = 0.5;
    if (title.includes(q)) score = 1;
    if (title.split(/[\s·(),/-]+/).some((t) => t.startsWith(q))) score = 2;
    if (title.startsWith(q)) score = 3;
    scored.push({ item, score, i });
  });
  return scored.sort((a, b) => b.score - a.score || a.i - b.i).slice(0, limit).map((s) => s.item);
}

/** Placeholder rahasia tertutup: kelompok titik tanpa membocorkan isi (jumlah kelompok tetap, bukan panjang asli). */
export function maskedPlaceholder(kind: "seed" | "key"): string {
  return kind === "seed" ? Array.from({ length: 12 }, () => "•••••").join(" ") : "•".repeat(52);
}

/**
 * Satu langkah loader "kubus yang sedang ditambang": hash SHA-256 ganda SUNGGUHAN dari teks berisi nonce, plus jumlah
 * bit nol di depan. Bukan angka acak: siapa pun bisa menghitung ulang.
 */
export function loaderHash(nonce: number): { nonce: number; hash: string; zeroBits: number } {
  const d = sha256(sha256(utf8ToBytes(`Bitcoin Academy memuat | nonce ${nonce}`)));
  const hash = bytesToHex(d);
  let zeroBits = 0;
  for (const b of d) {
    if (b === 0) { zeroBits += 8; continue; }
    zeroBits += Math.clz32(b) - 24;
    break;
  }
  return { nonce, hash, zeroBits };
}

/** Teks progres yang jujur: langkah ke-i dari n, plus persentase berbasis langkah selesai. */
export function stepProgress(done: number, total: number): { pct: number; label: string } {
  const d = Math.max(0, Math.min(total, done));
  return { pct: total ? Math.round((d / total) * 100) : 100, label: `${d} dari ${total} langkah` };
}
