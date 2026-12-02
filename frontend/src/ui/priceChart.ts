// Grafik garis SVG dengan D3 (d3-scale, d3-shape, d3-array; ISC). Elemen dibuat lewat createElementNS (tanpa innerHTML),
// warna lewat kelas CSS (CSP melarang atribut style). Ukuran mengikuti lebar wadah, digambar ulang saat wadah berubah.
import { extent, max, min } from "d3-array";
import { scaleLinear, scaleLog, scaleUtc } from "d3-scale";
import { curveStepAfter, line } from "d3-shape";

const NS = "http://www.w3.org/2000/svg";
type SvgAttrs = Record<string, string | number>;
export function svgEl<K extends keyof SVGElementTagNameMap>(tag: K, attrs: SvgAttrs = {}, ...children: (Node | string)[]): SVGElementTagNameMap[K] {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  for (const c of children) el.append(c);
  return el;
}

export interface Series {
  id: string;
  label: string;
  cls: string; // kelas CSS untuk warna garis (mis. "ln-price")
  points: { t: number; v: number }[]; // t detik unix
  step?: boolean; // garis bertangga (mis. total disetor)
}

export interface ChartOpts {
  series: Series[];
  log?: boolean;
  /** false: sumbu Y linear mengikuti rentang data (untuk perubahan kecil jangka pendek). Bawaan: mulai dari 0. */
  yZero?: boolean;
  /** Domain Y tetap (mis. [−1, 1] untuk korelasi), agar skala tidak melebih-lebihkan perubahan kecil. */
  yDomain?: [number, number];
  /** Garis acuan horizontal (mis. 0). */
  refLine?: number;
  height?: number;
  yFormat: (v: number) => string;
  xFormat: (t: number) => string;
  markers?: { t: number; v: number }[]; // titik pembelian
  label: string; // teks alternatif ringkas
}

export interface Chart {
  el: HTMLElement;
  update(o: ChartOpts): void;
  /** Pindahkan penanda ke indeks titik seri pertama (dipakai slider pembaca). */
  cursor(i: number | null): void;
  dispose(): void;
}

export function lineChart(initial: ChartOpts): Chart {
  let o = initial;
  let cursorIdx: number | null = null;
  const wrap = document.createElement("div");
  wrap.className = "pchart";
  const svg = svgEl("svg", { role: "img", "aria-label": o.label, class: "pchart-svg" });
  wrap.append(svg);
  let width = 0;

  const draw = () => {
    width = Math.max(260, Math.floor(wrap.clientWidth || 640));
    const H = o.height ?? 300;
    const m = { top: 12, right: 14, bottom: 28, left: width < 480 ? 58 : 72 };
    svg.setAttribute("viewBox", `0 0 ${width} ${H}`);
    svg.setAttribute("width", String(width));
    svg.setAttribute("height", String(H));
    svg.setAttribute("aria-label", o.label);
    svg.replaceChildren();
    const all = o.series.flatMap((s) => s.points);
    if (all.length < 2) { svg.append(svgEl("text", { x: 12, y: 24, class: "pchart-axis" }, "Data belum cukup untuk digambar.")); return; }
    const [t0, t1] = extent(all, (p) => p.t) as [number, number];
    const lo = min(all, (p) => p.v) ?? 0, hi = max(all, (p) => p.v) ?? 1;
    const x = scaleUtc().domain([new Date(t0 * 1000), new Date(t1 * 1000)]).range([m.left, width - m.right]);
    const useLog = !!o.log && lo > 0;
    const y = useLog
      ? scaleLog().domain(lo === hi ? [lo / 1.01, hi * 1.01] : [lo, hi]).range([H - m.bottom, m.top]).nice()
      : o.yDomain ? scaleLinear().domain(o.yDomain).range([H - m.bottom, m.top])
      : scaleLinear().domain(o.yZero === false ? (lo === hi ? [lo * 0.995, hi * 1.005] : [lo, hi]) : [Math.min(0, lo), hi]).range([H - m.bottom, m.top]).nice();
    const g = svgEl("g");
    // Kisi dan sumbu Y
    const logTicks = () => {
      const all10 = (y as ReturnType<typeof scaleLog>).ticks().filter((v) => Math.abs(Math.log10(v) - Math.round(Math.log10(v))) < 1e-9);
      const step = Math.ceil(all10.length / 7); // banyak dekade (mis. hashrate sejak 2009): tampilkan sebagian agar label tidak bertumpuk
      return all10.length >= 2 ? all10.filter((_, i) => i % step === 0) : (y as ReturnType<typeof scaleLog>).ticks(4);
    };
    const yTicks = useLog ? logTicks() : (y as ReturnType<typeof scaleLinear>).ticks(5);
    for (const v of yTicks) {
      const yy = y(v);
      g.append(svgEl("line", { x1: m.left, x2: width - m.right, y1: yy, y2: yy, class: "pchart-grid" }));
      g.append(svgEl("text", { x: m.left - 6, y: yy + 4, "text-anchor": "end", class: "pchart-axis" }, o.yFormat(v)));
    }
    // Sumbu X
    for (const d of x.ticks(width < 480 ? 3 : 6)) {
      const xx = x(d);
      g.append(svgEl("line", { x1: xx, x2: xx, y1: H - m.bottom, y2: H - m.bottom + 4, class: "pchart-grid" }));
      g.append(svgEl("text", { x: xx, y: H - 8, "text-anchor": "middle", class: "pchart-axis" }, o.xFormat(d.getTime() / 1000)));
    }
    const [d0, d1] = y.domain() as [number, number];
    if (o.refLine !== undefined && (!useLog || (o.refLine >= Math.min(d0, d1) && o.refLine <= Math.max(d0, d1)))) g.append(svgEl("line", { x1: m.left, x2: width - m.right, y1: y(o.refLine), y2: y(o.refLine), class: "pchart-ref" }));
    // Garis
    for (const s of o.series) {
      const gen = line<{ t: number; v: number }>().x((p) => x(new Date(p.t * 1000))).y((p) => y(useLog ? Math.max(p.v, lo) : p.v));
      if (s.step) gen.curve(curveStepAfter);
      g.append(svgEl("path", { d: gen(s.points) ?? "", class: `pchart-line ${s.cls}`, "data-series": s.id }));
    }
    for (const mk of o.markers ?? []) g.append(svgEl("circle", { cx: x(new Date(mk.t * 1000)), cy: y(mk.v), r: 2.5, class: "pchart-marker" }));
    // Penanda pembaca
    const base = o.series[0]?.points ?? [];
    if (cursorIdx !== null && base[cursorIdx]) {
      const p = base[cursorIdx];
      const xx = x(new Date(p.t * 1000));
      g.append(svgEl("line", { x1: xx, x2: xx, y1: m.top, y2: H - m.bottom, class: "pchart-cursor" }));
      for (const s of o.series) {
        const q = s.points[cursorIdx];
        if (q) g.append(svgEl("circle", { cx: xx, cy: y(useLog ? Math.max(q.v, lo) : q.v), r: 4, class: `pchart-dot ${s.cls}` }));
      }
    }
    svg.append(g);
    // Arahkan penunjuk → kirim indeks terdekat ke pendengar (slider pembaca).
    svg.onpointermove = (ev: PointerEvent) => {
      const r = svg.getBoundingClientRect();
      const px = ((ev.clientX - r.left) / r.width) * width;
      const tt = x.invert(px).getTime() / 1000;
      let best = 0;
      for (let i = 0; i < base.length; i++) if (Math.abs(base[i].t - tt) < Math.abs(base[best].t - tt)) best = i;
      wrap.dispatchEvent(new CustomEvent("pchart-hover", { detail: best }));
    };
  };

  const ro = new ResizeObserver(() => { if (Math.floor(wrap.clientWidth) !== width) draw(); });
  ro.observe(wrap);
  queueMicrotask(draw);
  return {
    el: wrap,
    update(n) { o = n; cursorIdx = null; draw(); },
    cursor(i) { cursorIdx = i; draw(); },
    dispose() { ro.disconnect(); },
  };
}
