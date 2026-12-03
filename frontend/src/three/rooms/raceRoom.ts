// Ruang Modul 4 Menengah: "DCA vs lump sum sebagai dua jalur cahaya yang berjalan paralel di sepanjang sumbu waktu"
// (SIMULASI atas data harga; data dari three/data/raceView). Lapisan TAMBAHAN di bawah grafik 2D utama.
//  - Dua lajur sejajar di SATU bidang yang menghadap kamera, sumbu waktu sama (x): atas = DCA (cyan), bawah = lump sum
//    (oranye). Tinggi cahaya di atas alas lajur = nilai portofolio, LINEAR dengan skala yang SAMA untuk kedua lajur,
//    jadi tinggi kedua lajur bisa dibandingkan langsung (tanpa perspektif yang mendistorsi).
//  - Garis putus-putus kuning di tiap lajur = uang yang sudah disetor (DCA bertangga, lump sum penuh sejak awal).
//  - Pemutaran: cahaya merambat dari kiri ke kanan; geometri disusun SEKALI per data, pemutaran hanya mengubah drawRange.
import {
  BufferAttribute, BufferGeometry, Group, Line, LineBasicMaterial, LineDashedMaterial, LineSegments, Mesh, MeshBasicMaterial,
  Raycaster, SphereGeometry, Vector3,
} from "three";
import type { ColorToken } from "../../design/tokens";
import type { RaceView } from "../data/levelViews";
import { disposeTree } from "../engine/dispose";
import { type Anchor, type Room, type RoomContext, type RoomPose, col } from "../engine/director";

export const RACE_ORIGIN = new Vector3(-140, 0, 150);
const X_L = -4.0;
const X_R = 4.0;
const H = 1.7; // tinggi lajur untuk nilai = maxV
const GAP = 0.65;
const Y_LUMP = 0;
const Y_DCA = H + GAP;
const BOX = { minX: -4.5, maxX: 4.5, minY: -0.55, maxY: Y_DCA + H + 0.45 };

export interface RaceRoom extends Room { apply(v: RaceView): void }

interface Lane { area: Mesh; top: Line; setor: Line; pulse: Mesh; base: number }

export function createRaceRoom(ctx: RoomContext): RaceRoom {
  const group = new Group();
  group.position.copy(RACE_ORIGIN);
  const basic = (k: ColorToken, gain = 1, extra: Partial<MeshBasicMaterial> = {}) => Object.assign(new MeshBasicMaterial({ color: col(k).multiplyScalar(gain), toneMapped: false, fog: false }), extra);

  let view: RaceView | null = null;
  let key = "";
  let n = 0;
  let xs = new Float32Array(0);

  // ---------- Alas dan sumbu waktu (statis) ----------
  const static3 = (pts: Vector3[], k: ColorToken, opacity: number) => new LineSegments(new BufferGeometry().setFromPoints(pts), new LineBasicMaterial({ color: col(k), transparent: true, opacity, fog: false }));
  group.add(static3([
    new Vector3(X_L, Y_LUMP, 0), new Vector3(X_R, Y_LUMP, 0), new Vector3(X_L, Y_DCA, 0), new Vector3(X_R, Y_DCA, 0),
    new Vector3(X_L, Y_LUMP, 0), new Vector3(X_L, Y_LUMP + H, 0), new Vector3(X_L, Y_DCA, 0), new Vector3(X_L, Y_DCA + H, 0),
  ], "text-mid", 0.5));
  const scaleLines = new LineSegments(new BufferGeometry().setFromPoints([new Vector3(X_L, Y_LUMP + H, 0), new Vector3(X_R, Y_LUMP + H, 0), new Vector3(X_L, Y_DCA + H, 0), new Vector3(X_R, Y_DCA + H, 0)]), new LineDashedMaterial({ color: col("text-mid"), dashSize: 0.1, gapSize: 0.1, transparent: true, opacity: 0.25, fog: false }));
  scaleLines.computeLineDistances();
  group.add(scaleLines);
  const cursor = new LineSegments(new BufferGeometry().setFromPoints([new Vector3(0, Y_LUMP - 0.1, 0), new Vector3(0, Y_DCA + H + 0.1, 0)]), new LineBasicMaterial({ color: col("text-high"), transparent: true, opacity: 0.35, fog: false }));
  group.add(cursor);

  // ---------- Lajur ----------
  const pulseGeo = new SphereGeometry(0.075, 12, 8);
  const mkLane = (base: number, k: ColorToken): Lane => {
    const area = new Mesh(new BufferGeometry(), basic(k, 0.55, { transparent: true, opacity: 0.22, depthWrite: false }));
    const top = new Line(new BufferGeometry(), new LineBasicMaterial({ color: col(k).multiplyScalar(1.6), toneMapped: false, fog: false }));
    const setor = new Line(new BufferGeometry(), new LineDashedMaterial({ color: col("warning"), dashSize: 0.09, gapSize: 0.07, transparent: true, opacity: 0.85, fog: false }));
    const pulse = new Mesh(pulseGeo, basic(k, 2.2));
    area.renderOrder = 1; setor.renderOrder = 2; top.renderOrder = 3; pulse.renderOrder = 4;
    area.userData.key = top.userData.key = `lane:${base === Y_DCA ? "dca" : "lump"}`;
    group.add(area, setor, top, pulse);
    return { area, top, setor, pulse, base };
  };
  const dcaLane = mkLane(Y_DCA, "cyan-core");
  const lumpLane = mkLane(Y_LUMP, "btc-orange");

  const yOf = (lane: Lane, v: number) => lane.base + (view && view.maxV > 0 ? (v / view.maxV) * H : 0);

  function buildLane(lane: Lane, vals: number[], setor: number[]) {
    const pos = new Float32Array(n * 6), top = new Float32Array(n * 3), set = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const y = yOf(lane, vals[i]);
      pos.set([xs[i], lane.base, 0, xs[i], y, 0], i * 6);
      top.set([xs[i], y, 0.01], i * 3);
      set.set([xs[i], yOf(lane, setor[i]), 0.005], i * 3);
    }
    const idx: number[] = [];
    for (let i = 0; i + 1 < n; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    const replace = (o: Mesh | Line, g: BufferGeometry) => { o.geometry.dispose(); o.geometry = g; };
    const ga = new BufferGeometry(); ga.setAttribute("position", new BufferAttribute(pos, 3)); ga.setIndex(idx);
    replace(lane.area, ga);
    const gt = new BufferGeometry(); gt.setAttribute("position", new BufferAttribute(top, 3));
    replace(lane.top, gt);
    const gs = new BufferGeometry(); gs.setAttribute("position", new BufferAttribute(set, 3));
    replace(lane.setor, gs);
    lane.setor.computeLineDistances();
    for (const o of [lane.area, lane.top, lane.setor]) o.frustumCulled = false;
  }

  function rebuild(v: RaceView) {
    n = v.t.length;
    xs = new Float32Array(n);
    const t0 = v.t[0] ?? 0, t1 = v.t[n - 1] ?? 1;
    for (let i = 0; i < n; i++) xs[i] = X_L + ((v.t[i] - t0) / Math.max(1, t1 - t0)) * (X_R - X_L);
    buildLane(dcaLane, v.dca, v.invested);
    buildLane(lumpLane, v.lump, v.lump.map(() => v.total));
  }

  function setHead(v: RaceView) {
    const k = Math.min(n - 1, v.head);
    const vis = n > 1;
    for (const [lane, vals] of [[dcaLane, v.dca], [lumpLane, v.lump]] as const) {
      lane.area.geometry.setDrawRange(0, Math.max(0, k) * 6);
      lane.top.geometry.setDrawRange(0, k + 1);
      lane.setor.geometry.setDrawRange(0, k + 1);
      lane.pulse.visible = vis;
      if (vis) lane.pulse.position.set(xs[k], yOf(lane, vals[k]), 0.02);
    }
    cursor.visible = vis && k < n - 1;
    if (vis) cursor.position.x = xs[k];
  }

  function apply(v: RaceView) {
    view = v;
    if (v.dataKey !== key) { key = v.dataKey; rebuild(v); ctx.compile(); }
    setHead(v);
    ctx.invalidate();
  }

  // Lebar lajur mengikuti bentuk ruang yang tersedia: ruang lebar → sumbu waktu direntang (hanya sumbu x; tinggi, yang
  // membawa nilai, tidak berubah dan tetap sama untuk kedua lajur). Bola denyut dikoreksi agar tetap bulat.
  let sx = 1;
  function stretch(ra: number | null) {
    const w0 = BOX.maxX - BOX.minX + 0.6, h0 = BOX.maxY - BOX.minY + 0.6;
    const next = ra === null ? 1 : Math.min(1.7, Math.max(1, (ra * h0) / w0));
    if (Math.abs(next - sx) < 0.01) return;
    sx = next;
    group.scale.x = sx;
    for (const l of [dcaLane, lumpLane]) l.pulse.scale.x = l.pulse.scale.y / sx;
  }

  function pose(): RoomPose {
    // Sama dengan ruang koin Modul 4 Pemula: dipaskan ke persegi di antara grafik 2D dan panel kendali (levelRoom: head).
    const ra = ctx.fitAspect?.() ?? null;
    stretch(ra);
    const w = (BOX.maxX - BOX.minX) * sx + 0.6, hgt = BOX.maxY - BOX.minY + 0.6;
    const dist = ra === null
      ? Math.max(10, w * (ctx.portrait() ? 2.2 : 2.45), hgt * (ctx.portrait() ? 3.3 : 3))
      : Math.max(8, hgt * 3.05, (w * 3.07) / Math.max(ra, 1.29));
    // Tegak lurus bidang lajur: tinggi kedua lajur dibandingkan tanpa distorsi perspektif.
    const dir = new Vector3(0, 0.04, 1).normalize().multiplyScalar(dist);
    const tgt = new Vector3(((BOX.minX + BOX.maxX) / 2) * sx, (BOX.minY + BOX.maxY) / 2 - dist * 0.13, 0);
    return { pos: RACE_ORIGIN.clone().add(tgt).add(dir), target: RACE_ORIGIN.clone().add(tgt) };
  }

  const at = (project: (v: Vector3) => Anchor, p: Vector3) => project(group.localToWorld(p.clone()));

  return {
    id: "lv-m4-menengah",
    group,
    pose,
    update(t) {
      const s = 1 + 0.35 * Math.sin(t * 5);
      for (const l of [dcaLane, lumpLane]) l.pulse.scale.set(s / sx, s, s);
    },
    anchors(project) {
      const out = new Map<string, Anchor>();
      const v = view;
      if (!v || n < 2) return out;
      const k = Math.min(n - 1, v.head);
      out.set("lane:dca", at(project, new Vector3(X_L + 0.05, Y_DCA + H + 0.12, 0)));
      out.set("lane:lump", at(project, new Vector3(X_L + 0.05, Y_LUMP + H + 0.12, 0)));
      out.set("scale", at(project, new Vector3(X_R - 0.05, Y_DCA + H + 0.12, 0)));
      out.set("val:dca", at(project, new Vector3(xs[k], yOf(dcaLane, v.dca[k]) + 0.16, 0.05)));
      out.set("val:lump", at(project, new Vector3(xs[k], yOf(lumpLane, v.lump[k]) + 0.16, 0.05)));
      out.set("t0", at(project, new Vector3(X_L + 0.3, Y_LUMP - 0.42, 0)));
      out.set("t1", at(project, new Vector3(X_R - 0.3, Y_LUMP - 0.42, 0)));
      return out;
    },
    pick(ray: Raycaster) {
      const hit = ray.intersectObjects([dcaLane.area, lumpLane.area], false)[0];
      return (hit?.object.userData.key as string | undefined) ?? null;
    },
    apply,
    dispose() {
      disposeTree(group);
    },
  };
}
