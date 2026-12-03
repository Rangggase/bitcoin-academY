// Formatter angka id-ID yang di-cache per opsi. Membuat `new Intl.NumberFormat` di setiap pemanggilan mahal (puluhan
// mikrodetik per objek); saat visual Modul 4 diputar, kartu, status, dan label 3D memformat puluhan angka tiap tick
// (terukur ±2–3 ms per tick di profil). Hasil format sama persis dengan membuat formatter baru.
const cache = new Map<string, Intl.NumberFormat>();

export function numFmt(opts: Intl.NumberFormatOptions = {}): Intl.NumberFormat {
  const k = JSON.stringify(opts);
  let f = cache.get(k);
  if (!f) { f = new Intl.NumberFormat("id-ID", opts); cache.set(k, f); }
  return f;
}
