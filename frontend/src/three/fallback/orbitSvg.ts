// Ilustrasi 2D statis peta modul: orbit dengan 4 stasiun dan cincin 4 segmen per stasiun (status level sungguhan
// dari progres lokal). Dipakai di mode 2D, tanpa WebGL, atau saat scene belum siap. Label teks ada di DOM halaman.
import { type StationData, stationPosition } from "../data/orbit";

const NS = "http://www.w3.org/2000/svg";
const el = (tag: string, attrs: Record<string, string | number>) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e;
};

export function orbitSvg(stations: StationData[], focus: string | null): SVGSVGElement {
  const svg = el("svg", { viewBox: "-130 -100 260 200", class: "fallback-svg", role: "img", "aria-label": "Ilustrasi statis peta modul: empat stasiun di orbit, masing-masing dengan cincin empat level." }) as SVGSVGElement;
  svg.append(el("ellipse", { cx: 0, cy: 0, rx: 90, ry: 52, class: "fb-lat" }));
  svg.append(el("polygon", { points: "0,-14 12,0 0,14 -12,0", class: "fb-arc" }));
  stations.forEach((s, i) => {
    const [x, , z] = stationPosition(i, stations.length, 1);
    const cx = x * 90, cy = z * 52;
    const g = el("g", { class: focus && focus !== s.id ? "fb-dim" : "" });
    g.append(el("rect", { x: cx - 9, y: cy - 9, width: 18, height: 18, class: focus === s.id ? "fb-block fb-new" : "fb-block" }));
    s.levels.forEach((st, k) => {
      const a0 = -Math.PI / 2 + k * (Math.PI / 2) + 0.12, a1 = a0 + Math.PI / 2 - 0.24, r = 17;
      const d = `M${cx + Math.cos(a0) * r} ${cy + Math.sin(a0) * r} A${r} ${r} 0 0 1 ${cx + Math.cos(a1) * r} ${cy + Math.sin(a1) * r}`;
      g.append(el("path", { d, class: `fb-seg fb-${st}` }));
    });
    svg.append(g);
  });
  return svg;
}
