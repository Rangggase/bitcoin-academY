// Ilustrasi 2D statis pengganti scene 3D (mode "Mati", tanpa WebGL, atau saat scene belum siap).
// Dibangun dengan createElementNS (tanpa innerHTML). Bentuk ilustratif; data blok tetap tampil di tabel DOM.

const NS = "http://www.w3.org/2000/svg";
const el = (tag: string, attrs: Record<string, string | number>) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e;
};

export function networkSvg(blockCount: number): SVGSVGElement {
  const svg = el("svg", { viewBox: "0 0 400 220", class: "fallback-svg", role: "img", "aria-label": "Ilustrasi statis: bola jaringan dengan node dan busur koneksi, serta rantai blok di sebelah kanan." }) as SVGSVGElement;
  svg.append(el("circle", { cx: 110, cy: 110, r: 86, class: "fb-globe" }));
  for (let lat = -60; lat <= 60; lat += 30) svg.append(el("ellipse", { cx: 110, cy: 110 - lat * 1.25, rx: 86 * Math.cos((lat * Math.PI) / 180), ry: 6, class: "fb-lat" }));
  const nodes: [number, number][] = [[70, 80], [130, 60], [160, 120], [95, 140], [60, 120], [140, 165]];
  for (let i = 0; i < nodes.length; i++) {
    const [x1, y1] = nodes[i], [x2, y2] = nodes[(i + 1) % nodes.length];
    svg.append(el("path", { d: `M${x1} ${y1} Q${(x1 + x2) / 2} ${(y1 + y2) / 2 - 22} ${x2} ${y2}`, class: "fb-arc" }));
  }
  for (const [x, y] of nodes) svg.append(el("rect", { x: x - 4, y: y - 4, width: 8, height: 8, class: "fb-node" }));
  const n = Math.max(1, Math.min(blockCount, 6));
  for (let i = 0; i < n; i++) {
    const x = 220 + i * 29;
    if (i) svg.append(el("line", { x1: x - 9, y1: 110, x2: x, y2: 110, class: "fb-link" }));
    svg.append(el("rect", { x, y: 98, width: 20, height: 24, class: i === n - 1 ? "fb-block fb-new" : "fb-block" }));
  }
  return svg;
}
