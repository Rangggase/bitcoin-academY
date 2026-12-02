// Grafik statistik Modul 4 Mahir: histogram return (dengan kurva normal pembanding) dan diagram pencar dua aset.
// SVG D3 lewat createElementNS (tanpa innerHTML); warna lewat kelas CSS. Sumbu dan satuan selalu digambar.
import { bin, extent, max } from "d3-array";
import { scaleLinear } from "d3-scale";
import { line } from "d3-shape";
import { svgEl } from "./priceChart";

interface Frame { el: HTMLElement; svg: SVGSVGElement; width: () => number; redraw: (f: () => void) => void; dispose(): void }
function frame(label: string): Frame {
  const wrap = document.createElement("div");
  wrap.className = "pchart";
  const svg = svgEl("svg", { role: "img", "aria-label": label, class: "pchart-svg" });
  wrap.append(svg);
  let w = 0, draw: () => void = () => {};
  const ro = new ResizeObserver(() => { if (Math.floor(wrap.clientWidth) !== w) draw(); });
  ro.observe(wrap);
  return {
    el: wrap, svg,
    width: () => (w = Math.max(260, Math.floor(wrap.clientWidth || 640))),
    redraw(f) { draw = f; queueMicrotask(f); },
    dispose() { ro.disconnect(); },
  };
}

type Lin = ReturnType<typeof scaleLinear<number, number>>;
function axes(g: SVGGElement, x: Lin, y: Lin, W: number, H: number, m: { top: number; right: number; bottom: number; left: number },
  xf: (v: number) => string, yf: (v: number) => string, xTitle: string, yTitle: string, narrow: boolean) {
  for (const v of y.ticks(5)) {
    g.append(svgEl("line", { x1: m.left, x2: W - m.right, y1: y(v), y2: y(v), class: "pchart-grid" }));
    g.append(svgEl("text", { x: m.left - 6, y: y(v) + 4, "text-anchor": "end", class: "pchart-axis" }, yf(v)));
  }
  for (const v of x.ticks(narrow ? 4 : 7)) {
    g.append(svgEl("line", { x1: x(v), x2: x(v), y1: H - m.bottom, y2: H - m.bottom + 4, class: "pchart-grid" }));
    g.append(svgEl("text", { x: x(v), y: H - m.bottom + 16, "text-anchor": "middle", class: "pchart-axis" }, xf(v)));
  }
  g.append(svgEl("text", { x: (m.left + W - m.right) / 2, y: H - 4, "text-anchor": "middle", class: "pchart-axis pchart-title" }, xTitle));
  g.append(svgEl("text", { x: 12, y: (m.top + H - m.bottom) / 2, "text-anchor": "middle", transform: `rotate(-90 12 ${(m.top + H - m.bottom) / 2})`, class: "pchart-axis pchart-title" }, yTitle));
}

export interface HistOpts {
  values: number[];
  bins?: number;
  normal?: { mean: number; sd: number }; // kurva normal dengan rata-rata dan simpangan baku yang sama
  xFormat: (v: number) => string;
  xTitle: string;
  label: string;
}
export interface StatChart<O> { el: HTMLElement; update(o: O): void; dispose(): void }

/** Histogram frekuensi (sumbu Y = jumlah periode). Kurva normal digambar dalam satuan yang sama (jumlah per kelas). */
export function histogramChart(initial: HistOpts): StatChart<HistOpts> {
  let o = initial;
  const f = frame(o.label);
  const draw = () => {
    const W = f.width(), H = 260, narrow = W < 480;
    const m = { top: 10, right: 12, bottom: 40, left: narrow ? 50 : 58 };
    f.svg.setAttribute("viewBox", `0 0 ${W} ${H}`); f.svg.setAttribute("width", String(W)); f.svg.setAttribute("height", String(H));
    f.svg.setAttribute("aria-label", o.label);
    f.svg.replaceChildren();
    if (o.values.length < 4) { f.svg.append(svgEl("text", { x: 12, y: 24, class: "pchart-axis" }, "Data belum cukup untuk digambar.")); return; }
    const [lo, hi] = extent(o.values) as [number, number];
    const lim = Math.max(Math.abs(lo), Math.abs(hi)); // simetris di sekitar 0 agar ekor kiri dan kanan sebanding
    const x = scaleLinear().domain([-lim, lim]).range([m.left, W - m.right]).nice();
    const bins = bin().domain(x.domain() as [number, number]).thresholds(x.ticks(o.bins ?? 40))(o.values);
    const width = (bins[0].x1 ?? 0) - (bins[0].x0 ?? 0);
    const pdf = (v: number) => (o.normal ? (o.values.length * width * Math.exp(-0.5 * ((v - o.normal.mean) / o.normal.sd) ** 2)) / (o.normal.sd * Math.sqrt(2 * Math.PI)) : 0);
    const top = Math.max(max(bins, (b) => b.length) ?? 1, o.normal ? pdf(o.normal.mean) : 0);
    const y = scaleLinear().domain([0, top]).range([H - m.bottom, m.top]).nice();
    const g = svgEl("g");
    axes(g, x, y, W, H, m, o.xFormat, (v) => String(v), o.xTitle, "Jumlah periode", narrow);
    for (const b of bins) {
      if (!b.length) continue;
      const x0 = x(b.x0 ?? 0), x1 = x(b.x1 ?? 0);
      g.append(svgEl("rect", { x: x0 + 0.5, y: y(b.length), width: Math.max(0.5, x1 - x0 - 1), height: y(0) - y(b.length), class: "hist-bar" }));
    }
    if (o.normal) {
      const xs = Array.from({ length: 161 }, (_, i) => x.domain()[0] + (i / 160) * (x.domain()[1] - x.domain()[0]));
      g.append(svgEl("path", { d: line<number>().x((v) => x(v)).y((v) => y(pdf(v)))(xs) ?? "", class: "hist-normal" }));
    }
    f.svg.append(g);
  };
  f.redraw(draw);
  return { el: f.el, update(n) { o = n; draw(); }, dispose: f.dispose };
}

export interface ScatterOpts {
  points: { x: number; y: number }[];
  fmt: (v: number) => string;
  xTitle: string;
  yTitle: string;
  label: string;
}
/** Diagram pencar dengan skala X dan Y yang SAMA dan simetris, sehingga kemiringan tidak dilebih-lebihkan. */
export function scatterChart(initial: ScatterOpts): StatChart<ScatterOpts> {
  let o = initial;
  const f = frame(o.label);
  const draw = () => {
    const W = f.width(), narrow = W < 480;
    const m = { top: 10, right: 12, bottom: 40, left: narrow ? 50 : 58 };
    const side = Math.min(W - m.left - m.right, 320);
    const H = side + m.top + m.bottom, Wd = side + m.left + m.right;
    f.svg.setAttribute("viewBox", `0 0 ${Wd} ${H}`); f.svg.setAttribute("width", String(Wd)); f.svg.setAttribute("height", String(H));
    f.svg.setAttribute("aria-label", o.label);
    f.svg.replaceChildren();
    if (o.points.length < 3) { f.svg.append(svgEl("text", { x: 12, y: 24, class: "pchart-axis" }, "Data belum cukup untuk digambar.")); return; }
    const lim = max(o.points, (p) => Math.max(Math.abs(p.x), Math.abs(p.y))) ?? 1;
    const x = scaleLinear().domain([-lim, lim]).range([m.left, m.left + side]).nice();
    const y = scaleLinear().domain(x.domain()).range([m.top + side, m.top]);
    const g = svgEl("g");
    axes(g, x, y, Wd, H, m, o.fmt, o.fmt, o.xTitle, o.yTitle, true);
    g.append(svgEl("line", { x1: x(0), x2: x(0), y1: m.top, y2: m.top + side, class: "pchart-ref" }));
    g.append(svgEl("line", { x1: m.left, x2: m.left + side, y1: y(0), y2: y(0), class: "pchart-ref" }));
    for (const p of o.points) g.append(svgEl("circle", { cx: x(p.x), cy: y(p.y), r: 2.2, class: "sc-dot" }));
    f.svg.append(g);
  };
  f.redraw(draw);
  return { el: f.el, update(n) { o = n; draw(); }, dispose: f.dispose };
}
