// Tata letak label 3D di atas zona Visual. Murni DOM, tanpa impor: dipakai juga oleh berkas kunci (walletWidgets,
// hdWidgets) yang sengaja tidak mengimpor modul halaman level.

/**
 * Tempatkan banyak label sekaligus di dalam zona Visual. Urutan baca-lalu-tulis: posisi zona dan lebar label dibaca
 * SEKALI (satu layout), baru transform ditulis. Membaca layout di sela penulisan memicu layout berulang tiap label
 * (terukur ±300 ms per frame di halaman level yang panjang).
 */
export function placeLabels(items: { el: HTMLElement; x: number; y: number; visible: boolean; fixed?: boolean }[]): void {
  const zoneEl = document.getElementById("lr-visual");
  const zone = zoneEl?.getBoundingClientRect();
  const floor = zoneEl?.querySelector(".lr-controls")?.getBoundingClientRect().top ?? Infinity; // label tidak boleh menimpa kendali
  const tabs = document.querySelector(".lr-tabs")?.getBoundingClientRect(); // layar sempit: bilah tab menutupi bagian atas
  const widths = items.map((it) => it.el.offsetWidth || 140);
  const heights = items.map((it) => it.el.offsetHeight || 24);
  if (!zone) return;
  const tabbed = !!tabs && tabs.height > 0;
  const head = zoneEl?.querySelector(".lr-head")?.getBoundingClientRect(); // panel grafik 2D di atas scene (Modul 4)
  const ceil = Math.max(zone.top, tabbed ? tabs.bottom : -Infinity, head && head.height > 0 ? head.bottom : -Infinity);
  // Label yang bertabrakan digeser naik/turun satu-dua baris (urutan = prioritas). Bila tetap bertabrakan (ruang
  // terlalu sempit), label itu disembunyikan: tumpang tindih tidak terbaca, dan isinya tetap ada di zona Data.
  const placed: { l: number; r: number; t: number; b: number }[] = [];
  const hits = (l: number, r: number, t: number, b: number) => placed.some((p) => l < p.r && r > p.l && t < p.b && b > p.t);
  items.forEach((it, i) => {
    const inside = it.visible && it.x > zone.left - 4 && it.x < zone.right + 4 && it.y < floor && (!(tabbed || head) || it.y > ceil - 4); // layar sempit: anchor di balik bilah tab disembunyikan
    if (it.el.hidden !== !inside) it.el.hidden = !inside;
    if (!inside) return;
    const w = widths[i], hh = heights[i];
    const cx = Math.max(zone.left + 6 + w / 2, Math.min(zone.right - 6 - w / 2, it.x));
    const base = Math.max(ceil + 6 + hh, it.y); // label di atas tepi zona Visual ditahan di dalam zona
    const step = hh + 3;
    let cy: number | null = null;
    for (const d of it.fixed ? [0] : [0, -step, step, -2 * step, 2 * step]) { // fixed: tidak digeser, disembunyikan bila bertabrakan
      const y = base + d;
      if (y - hh < ceil + 2 || y > floor - 2) continue;
      if (!hits(cx - w / 2 - 2, cx + w / 2 + 2, y - hh, y)) { cy = y; break; }
    }
    if (cy === null) { it.el.hidden = true; return; }
    placed.push({ l: cx - w / 2 - 2, r: cx + w / 2 + 2, t: cy - hh, b: cy });
    it.el.style.transform = `translate(${Math.round(cx)}px, ${Math.round(cy)}px) translate(-50%, -100%)`;
  });
}
