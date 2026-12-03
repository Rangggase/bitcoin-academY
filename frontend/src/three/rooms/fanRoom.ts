// Ruang Modul 4 Expert: "Monte Carlo sebagai ratusan jalur tipis yang menyebar (fan chart), dengan pita persentil yang lebih
// terang" (SIMULASI di bawah asumsi model; data dari three/data/fanView). Lapisan TAMBAHAN di bawah grafik kipas 2D utama.
//  - Satu bidang menghadap kamera (tanpa sudut perspektif yang mengubah perbandingan): x = minggu ke-n, y = nilai DCA ÷ total
//    disetor pada skala LOG (sama dengan grafik 2D), garis kuning putus-putus = impas.
//  - Jalur tipis: ratusan jalur simulasi (cyan bila berakhir di atas impas, merah redup bila di bawah), digambar sekali per hasil
//    simulasi dalam SATU geometri yang disusun per langkah, sehingga "menyebar" cukup dengan drawRange.
//  - Pita persentil 5–95 dan 25–75 (dari SEMUA jalur simulasi) lebih terang, median paling terang.
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Color, Group, Line, LineBasicMaterial, LineDashedMaterial, LineSegments, Mesh,
  MeshBasicMaterial, Raycaster, Vector3,
} from "three";
import type { FanView } from "../data/fanView";
import { disposeTree } from "../engine/dispose";
import { type Anchor, type Room, type RoomContext, type RoomPose, col } from "../engine/director";

export const FAN_ORIGIN = new Vector3(-70, 0, 220);
const X_L = -4.5;
const X_R = 4.5;
const HGT = 3.4;
const BOX = { minX: -5.1, maxX: 5.1, minY: -0.55, maxY: HGT + 0.3 };

export interface FanRoom extends Room { apply(v: FanView): void }

export function createFanRoom(ctx: RoomContext): FanRoom {
  const group = new Group();
  group.position.copy(FAN_ORIGIN);
  let view: FanView | null = null;
  let key = "";
  let H = 0;
  let K = 0;
  let sx = 1;

  const xOf = (s: number) => X_L + (s / Math.max(1, H)) * (X_R - X_L);
  const yOf = (ratio: number) => (!view || !(ratio > 0) ? 0 : ((Math.log(ratio) - view.lo) / Math.max(1e-9, view.hi - view.lo)) * HGT);

  const paths = new LineSegments(new BufferGeometry(), new LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.16, blending: AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }));
  const outer = new Mesh(new BufferGeometry(), new MeshBasicMaterial({ color: col("cyan-mid"), transparent: true, opacity: 0.16, depthWrite: false, toneMapped: false, fog: false }));
  const inner = new Mesh(new BufferGeometry(), new MeshBasicMaterial({ color: col("cyan-core"), transparent: true, opacity: 0.28, depthWrite: false, toneMapped: false, fog: false }));
  const edge = new LineSegments(new BufferGeometry(), new LineBasicMaterial({ color: col("cyan-core"), transparent: true, opacity: 0.7, toneMapped: false, fog: false }));
  const median = new Line(new BufferGeometry(), new LineBasicMaterial({ color: col("text-high").multiplyScalar(1.6), toneMapped: false, fog: false }));
  const axes = new LineSegments(new BufferGeometry(), new LineBasicMaterial({ color: col("text-mid"), transparent: true, opacity: 0.55, fog: false }));
  const scale = new LineSegments(new BufferGeometry(), new LineDashedMaterial({ color: col("text-mid"), dashSize: 0.08, gapSize: 0.08, transparent: true, opacity: 0.25, fog: false }));
  const even = new Line(new BufferGeometry(), new LineDashedMaterial({ color: col("warning"), dashSize: 0.12, gapSize: 0.08, transparent: true, opacity: 0.9, fog: false }));
  // Kursor minggu: geometri tetap (garis tegak di x = 0), hanya posisinya yang digeser tiap tick pemutaran.
  const cursor = new LineSegments(new BufferGeometry().setAttribute("position", new BufferAttribute(new Float32Array([0, 0, 0.04, 0, HGT, 0.04]), 3)), new LineBasicMaterial({ color: col("text-high"), transparent: true, opacity: 0.5, fog: false }));
  cursor.frustumCulled = false;
  paths.renderOrder = 1; outer.renderOrder = 2; inner.renderOrder = 3; edge.renderOrder = 4; even.renderOrder = 5; median.renderOrder = 6;
  outer.userData.key = inner.userData.key = "band";
  group.add(scale, axes, paths, outer, inner, edge, even, median, cursor);

  const setGeo = (o: Mesh | Line | LineSegments, pos: Float32Array | number[], extra?: { idx?: number[]; color?: Float32Array }) => {
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(pos instanceof Float32Array ? pos : new Float32Array(pos), 3));
    if (extra?.idx) g.setIndex(extra.idx);
    if (extra?.color) g.setAttribute("color", new BufferAttribute(extra.color, 3));
    o.geometry.dispose();
    o.geometry = g;
    o.frustumCulled = false;
    return g;
  };
  const strip = (lo: number[], hi: number[]) => {
    const p = new Float32Array((H + 1) * 6);
    for (let s = 0; s <= H; s++) {
      const a = s === 0 ? 1 : lo[s - 1], b = s === 0 ? 1 : hi[s - 1];
      p.set([xOf(s), yOf(a), 0.01, xOf(s), yOf(b), 0.01], s * 6);
    }
    const idx: number[] = [];
    for (let s = 0; s < H; s++) { const i = s * 2; idx.push(i, i + 2, i + 1, i + 1, i + 2, i + 3); }
    return { p, idx };
  };

  function rebuild(v: FanView) {
    H = v.steps;
    K = v.keptN;
    // Jalur tipis, disusun per langkah: segmen langkah s untuk semua jalur bersebelahan → drawRange(0, head × K × 2).
    const pos = new Float32Array(H * K * 6), colr = new Float32Array(H * K * 6);
    const up = col("cyan-mid"), down = col("danger").multiplyScalar(0.8), c = new Color();
    for (let s = 0; s < H; s++) for (let j = 0; j < K; j++) {
      const a = s === 0 ? 1 : v.kept[j * H + s - 1], b = v.kept[j * H + s];
      const o = (s * K + j) * 6;
      // Jalur di luar rentang bidang dipotong TEPAT di tepi (interpolasi garis), bukan ditekan ke tepi.
      let x0 = xOf(s), y0 = yOf(a), x1 = xOf(s + 1), y1 = yOf(b);
      if ((y0 < 0 && y1 < 0) || (y0 > HGT && y1 > HGT)) { x1 = x0; y0 = y1 = Math.min(HGT, Math.max(0, y0)); } // segmen kosong
      else {
        const ax = x0, ay = y0, bx = x1, by = y1;
        const cut = (yy: number) => ax + ((yy - ay) / (by - ay)) * (bx - ax);
        if (y0 < 0) { x0 = cut(0); y0 = 0; } else if (y0 > HGT) { x0 = cut(HGT); y0 = HGT; }
        if (y1 < 0) { x1 = cut(0); y1 = 0; } else if (y1 > HGT) { x1 = cut(HGT); y1 = HGT; }
      }
      pos.set([x0, y0, 0, x1, y1, 0], o);
      c.copy(v.kept[j * H + H - 1] >= 1 ? up : down);
      c.toArray(colr, o); c.toArray(colr, o + 3);
    }
    setGeo(paths, pos, { color: colr });
    const so = strip(v.q05, v.q95), si = strip(v.q25, v.q75);
    setGeo(outer, so.p, { idx: so.idx });
    setGeo(inner, si.p, { idx: si.idx });
    // Tepi pita 5/95: dua garis, disusun per langkah juga.
    const e = new Float32Array(H * 12);
    for (let s = 0; s < H; s++) {
      const a5 = s === 0 ? 1 : v.q05[s - 1], a95 = s === 0 ? 1 : v.q95[s - 1];
      e.set([xOf(s), yOf(a5), 0.02, xOf(s + 1), yOf(v.q05[s]), 0.02, xOf(s), yOf(a95), 0.02, xOf(s + 1), yOf(v.q95[s]), 0.02], s * 12);
    }
    setGeo(edge, e);
    const m = new Float32Array((H + 1) * 3);
    for (let s = 0; s <= H; s++) m.set([xOf(s), yOf(s === 0 ? 1 : v.q50[s - 1]), 0.03], s * 3);
    setGeo(median, m);
    setGeo(axes, [X_L, 0, 0, X_R, 0, 0, X_L, 0, 0, X_L, HGT, 0]);
    const sc: number[] = [];
    for (const tk of v.ticks) if (tk !== 1) sc.push(X_L, yOf(tk), -0.01, X_R, yOf(tk), -0.01);
    setGeo(scale, sc);
    scale.computeLineDistances();
    setGeo(even, [X_L, yOf(1), 0.025, X_R, yOf(1), 0.025]);
    even.computeLineDistances();
  }

  function setHead(v: FanView) {
    const k = Math.min(H, v.head);
    paths.geometry.setDrawRange(0, k * K * 2);
    outer.geometry.setDrawRange(0, k * 6);
    inner.geometry.setDrawRange(0, k * 6);
    edge.geometry.setDrawRange(0, k * 4);
    median.geometry.setDrawRange(0, k + 1);
    cursor.visible = k > 0 && k < H;
    if (cursor.visible) cursor.position.x = xOf(k);
  }

  function apply(v: FanView) {
    view = v;
    if (v.dataKey !== key) { key = v.dataKey; rebuild(v); ctx.compile(); }
    setHead(v);
    ctx.invalidate();
  }

  // Sumbu minggu direntang mengikuti bentuk ruang yang tersedia (hanya x; skala nilai tidak berubah).
  function stretch(ra: number | null) {
    const w0 = BOX.maxX - BOX.minX + 0.6, h0 = BOX.maxY - BOX.minY + 0.6;
    const next = ra === null ? 1 : Math.min(1.6, Math.max(1, (ra * h0) / w0));
    if (Math.abs(next - sx) < 0.01) return;
    sx = next;
    group.scale.x = sx;
  }

  function pose(): RoomPose {
    const ra = ctx.fitAspect?.() ?? null;
    stretch(ra);
    const w = (BOX.maxX - BOX.minX) * sx + 0.6, hgt = BOX.maxY - BOX.minY + 0.6;
    const dist = ra === null
      ? Math.max(10, w * (ctx.portrait() ? 2.2 : 2.45), hgt * (ctx.portrait() ? 3.3 : 3))
      : Math.max(8, hgt * 3.05, (w * 3.07) / Math.max(ra, 1.29));
    // Tegak lurus bidang: lebar pita di tiap minggu dibandingkan tanpa distorsi perspektif.
    const dir = new Vector3(0, 0.04, 1).normalize().multiplyScalar(dist);
    const tgt = new Vector3(0, (BOX.minY + BOX.maxY) / 2 - dist * 0.13, 0);
    return { pos: FAN_ORIGIN.clone().add(tgt).add(dir), target: FAN_ORIGIN.clone().add(tgt) };
  }

  const at = (project: (v: Vector3) => Anchor, x: number, y: number) => project(group.localToWorld(new Vector3(x, y, 0.05)));

  return {
    id: "lv-m4-expert",
    group,
    pose,
    anchors(project) {
      const out = new Map<string, Anchor>();
      const v = view;
      if (!v || H < 2) return out;
      v.ticks.forEach((tk, i) => out.set(`tick:${i}`, at(project, X_L - 0.12, yOf(tk))));
      out.set("x0", at(project, X_L + 0.35, -0.36));
      out.set("x1", at(project, X_R - 0.3, -0.36));
      const k = Math.min(H, v.head);
      if (k > 0) {
        out.set("q95", at(project, xOf(k), yOf(v.q95[k - 1]) + 0.14));
        out.set("q50", at(project, xOf(k), yOf(v.q50[k - 1]) + 0.14));
        out.set("q05", at(project, xOf(k), yOf(v.q05[k - 1]) - 0.14));
      }
      out.set("paths", at(project, (X_L + X_R) / 2, -0.36));
      return out;
    },
    pick(ray: Raycaster) {
      const hit = ray.intersectObjects([outer], false)[0];
      if (!hit || H < 1) return null;
      const p = group.worldToLocal(hit.point.clone());
      return `wk:${Math.max(1, Math.min(H, Math.round(((p.x - X_L) / (X_R - X_L)) * H)))}`;
    },
    apply,
    dispose() { disposeTree(group); },
  };
}
