// Ruang Modul 2 Mahir: kurva eliptik y² = x³ + 7 sebagai ILUSTRASI. Dua bidang:
//  - "mod": kurva mainan di bidang mod 17. Titik-titiknya duduk di kisi 17 × 17; garis "membungkus" (y mod 17), jadi
//    tampak sebagai beberapa potongan sejajar.
//  - "real": kurva di bilangan real (intuisi geometris: garis, perpotongan ketiga, pantulan).
// Penjumlahan titik dianimasikan per langkah: P dan Q → garis → perpotongan ketiga −R → pantulan menjadi R.
// Perkalian skalar k·G (mod 17) diputar sebagai rangkaian langkah gandakan/tambah dengan jejak akumulator.
// Bukan kurva secp256k1 asli 256-bit (kisinya akan berukuran 2²⁵⁶).
import {
  BoxGeometry, BufferGeometry, CatmullRomCurve3, Group, IcosahedronGeometry, InstancedMesh, LineBasicMaterial, LineDashedMaterial, LineSegments,
  Matrix4, Mesh, MeshBasicMaterial, OctahedronGeometry, PlaneGeometry, Raycaster, TorusGeometry, TubeGeometry, Vector3,
} from "three";
import type { ColorToken } from "../../design/tokens";
import { type AddKind, TOY, X_MIN, clipLine, realAdd, realPreset, REAL_PRESETS, realY, toyAdd, toyMul, toyPoints } from "../data/curveViz";
import type { CurveView } from "../data/levelViews";
import { disposeTree } from "../engine/dispose";
import { type Anchor, type Room, type RoomContext, type RoomPose, col } from "../engine/director";

export const CURVE_ORIGIN = new Vector3(-140, 0, 0);
const CELL = 0.42; // satu satuan kisi mod 17
const RS = 0.62; // skala bilangan real → dunia
const BOX = { minX: -3, maxX: 3.5, minY: -5, maxY: 5 }; // jendela bilangan real
const SPEED = 1.6; // langkah animasi per detik

export interface CurveRoom extends Room { apply(v: CurveView): void }

type XY = { x: number; y: number };
interface Op { kind: AddKind; P: XY | null; Q: XY | null; third: XY | null; R: XY | null; lambda: number | null; wrap: XY[][]; vertical: number | null }

export function createCurveRoom(ctx: RoomContext): CurveRoom {
  const group = new Group();
  group.position.copy(CURVE_ORIGIN);
  const basic = (k: ColorToken, gain = 1, extra: Partial<MeshBasicMaterial> = {}) => Object.assign(new MeshBasicMaterial({ color: col(k).multiplyScalar(gain), toneMapped: false, fog: false }), extra);
  const lineMat = (k: ColorToken, opacity = 0.9) => new LineBasicMaterial({ color: col(k), transparent: opacity < 1, opacity, fog: false });

  // ---------- Bidang mod 17 ----------
  const modG = new Group();
  const MX = (x: number) => (x - 8) * CELL, MY = (y: number) => (y - 8) * CELL;
  const tmp = new Matrix4();
  const dots = new InstancedMesh(new BoxGeometry(0.045, 0.045, 0.045), basic("teal-dim", 0.9), TOY.p * TOY.p);
  for (let x = 0, i = 0; x < TOY.p; x++) for (let y = 0; y < TOY.p; y++, i++) dots.setMatrixAt(i, tmp.makeTranslation(MX(x), MY(y), 0));
  const pane = new Mesh(new PlaneGeometry(TOY.p * CELL, TOY.p * CELL), new MeshBasicMaterial({ color: col("cyan-mid"), transparent: true, opacity: 0.04, depthWrite: false, fog: false }));
  pane.position.z = -0.05;
  const half = (TOY.p * CELL) / 2;
  const frame = new LineSegments(new BufferGeometry().setFromPoints([[-1, -1], [1, -1], [1, -1], [1, 1], [1, 1], [-1, 1], [-1, 1], [-1, -1]].map(([a, b]) => new Vector3(a * half, b * half, 0))), lineMat("cyan-mid", 0.35));
  const pts = toyPoints();
  const ptMesh = new InstancedMesh(new IcosahedronGeometry(0.11, 1), basic("cyan-mid", 1.1), pts.length);
  pts.forEach((p, i) => ptMesh.setMatrixAt(i, tmp.makeTranslation(MX(p.x), MY(p.y), 0.02)));
  const linePts = new InstancedMesh(new OctahedronGeometry(0.075), basic("btc-orange", 0.7, { transparent: true, opacity: 0.8 }), TOY.p);
  modG.add(pane, dots, frame, ptMesh, linePts);

  // ---------- Bidang real ----------
  const realG = new Group();
  const RX = (x: number) => x * RS, RY = (y: number) => y * RS;
  const axes = new LineSegments(new BufferGeometry().setFromPoints([
    new Vector3(RX(BOX.minX), 0, 0), new Vector3(RX(BOX.maxX), 0, 0), new Vector3(0, RY(BOX.minY), 0), new Vector3(0, RY(BOX.maxY), 0),
  ]), lineMat("text-mid", 0.35));
  const samples: Vector3[] = [];
  const xMax = Math.cbrt(BOX.maxY ** 2 - 7); // y di batas atas jendela
  for (let i = 60; i >= 0; i--) { const x = X_MIN + (xMax - X_MIN) * (i / 60) ** 2; samples.push(new Vector3(RX(x), RY(realY(x)), 0)); }
  for (let i = 1; i <= 60; i++) { const x = X_MIN + (xMax - X_MIN) * (i / 60) ** 2; samples.push(new Vector3(RX(x), RY(-realY(x)), 0)); }
  const curve = new Mesh(new TubeGeometry(new CatmullRomCurve3(samples), 240, 0.028, 6, false), basic("cyan-mid", 1.15));
  const presetMesh = new InstancedMesh(new IcosahedronGeometry(0.07, 1), basic("cyan-core", 0.55), REAL_PRESETS.length);
  REAL_PRESETS.forEach((p, i) => { const q = realPreset(p.id)!; presetMesh.setMatrixAt(i, tmp.makeTranslation(RX(q.x), RY(q.y), 0.02)); });
  realG.add(axes, curve, presetMesh);
  group.add(modG, realG);

  // ---------- Objek operasi (dipakai kedua bidang) ----------
  const opG = new Group();
  group.add(opG);
  const sphere = new IcosahedronGeometry(1, 2);
  const ring = new TorusGeometry(1, 0.14, 8, 40);
  const mk = (geo: BufferGeometry, k: ColorToken, gain: number, r: number) => { const m = new Mesh(geo, basic(k, gain)); m.scale.setScalar(r); opG.add(m); return m; };
  const mP = mk(sphere, "cyan-core", 1.6, 0.17);
  const mQ = mk(sphere, "btc-orange", 1.5, 0.17);
  const mThird = mk(ring, "warning", 1.4, 0.2);
  const mR = mk(sphere, "success", 1.6, 0.2);
  const lineMatOp = lineMat("btc-orange", 0.95);
  const chord = new LineSegments(new BufferGeometry(), lineMatOp);
  const reflect = new LineSegments(new BufferGeometry(), new LineDashedMaterial({ color: col("warning"), dashSize: 0.1, gapSize: 0.08, fog: false }));
  const trailMat = basic("success", 0.75);
  const trail = new InstancedMesh(new IcosahedronGeometry(0.09, 1), trailMat, 24);
  trail.count = 0;
  opG.add(chord, reflect, trail);

  let view: CurveView | null = null;
  let op: Op | null = null;
  let trailPts: { p: XY; m: number }[] = []; // akumulator sebelumnya pada k·G, beserta kelipatannya
  let sv = 0; // langkah teranimasi (mendekati target)
  let target = 0;
  let chordSegs: [Vector3, Vector3][] = [];
  let lastT = 0;

  const W = (p: XY) => (view?.field === "real" ? new Vector3(RX(p.x), RY(p.y), 0.05) : new Vector3(MX(p.x), MY(p.y), 0.05));
  const inBox = (p: XY | null) => !!p && (view?.field !== "real" || (p.x >= BOX.minX && p.x <= BOX.maxX && p.y >= BOX.minY && p.y <= BOX.maxY));

  /** Potongan garis terbungkus y = λx + c (mod 17) dalam koordinat kisi. */
  function wrapPieces(lambda: number, c: number): XY[][] {
    const out: XY[][] = [];
    let cur: XY[] = [];
    let k0 = Math.floor(c / TOY.p);
    for (let i = 0; i <= 400; i++) {
      const x = (16 * i) / 400;
      const yr = lambda * x + c;
      const k = Math.floor(yr / TOY.p);
      if (k !== k0) { if (cur.length > 1) out.push(cur); cur = []; k0 = k; }
      cur.push({ x, y: yr - k * TOY.p });
    }
    if (cur.length > 1) out.push(cur);
    return out;
  }

  function computeOp(v: CurveView): Op {
    if (v.field === "real") {
      const r = realAdd(v.P, v.Q);
      return { kind: r.kind, P: v.P, Q: v.Q, third: r.third, R: r.result, lambda: r.lambda, wrap: [], vertical: r.verticalX };
    }
    if (v.op === "mul") {
      const steps = toyMul(Math.max(1, v.k));
      const j = Math.min(v.step, steps.length - 1);
      const s = steps[j];
      // kelipatan akumulator (m·G) sebelum dan sesudah langkah j
      let m = 0;
      trailPts = [];
      for (const st of steps.slice(0, j)) { m = st.op === "gandakan" ? m * 2 : m + 1; if (st.acc) trailPts.push({ p: st.acc, m }); }
      const a = s.add;
      return { kind: a.kind, P: s.before, Q: s.op === "gandakan" ? s.before : TOY.g, third: a.third, R: a.result, lambda: a.lambda, wrap: a.lambda !== null ? wrapPieces(a.lambda, a.intercept!) : [], vertical: a.verticalX };
    }
    trailPts = [];
    const a = toyAdd(v.P, v.Q);
    return { kind: a.kind, P: v.P, Q: v.Q, third: a.third, R: a.result, lambda: a.lambda, wrap: a.lambda !== null ? wrapPieces(a.lambda, a.intercept!) : [], vertical: a.verticalX };
  }

  function buildChord(o: Op, v: CurveView) {
    chordSegs = [];
    if (o.vertical !== null) {
      const x = v.field === "real" ? RX(o.vertical) : MX(o.vertical);
      const y0 = v.field === "real" ? RY(BOX.minY) : MY(-0.5), y1 = v.field === "real" ? RY(BOX.maxY) : MY(16.5);
      chordSegs.push([new Vector3(x, y0, 0.03), new Vector3(x, y1, 0.03)]);
    } else if (o.lambda !== null && o.P) {
      if (v.field === "real") {
        const seg = clipLine(o.lambda, o.P.x, o.P.y, BOX);
        if (seg) chordSegs.push([new Vector3(RX(seg[0].x), RY(seg[0].y), 0.03), new Vector3(RX(seg[1].x), RY(seg[1].y), 0.03)]);
      } else {
        for (const piece of o.wrap) for (let i = 1; i < piece.length; i++) chordSegs.push([new Vector3(MX(piece[i - 1].x), MY(piece[i - 1].y), 0.03), new Vector3(MX(piece[i].x), MY(piece[i].y), 0.03)]);
      }
    }
  }

  function paint() {
    const v = view, o = op;
    if (!v || !o) return;
    const show = o.kind === "add" || o.kind === "double";
    const lineK = Math.min(1, Math.max(0, sv)); // langkah 0→1: garis digambar
    const thirdK = Math.min(1, Math.max(0, sv - 1)); // 1→2: perpotongan ketiga muncul
    const refK = Math.min(1, Math.max(0, sv - 2)); // 2→3: dipantulkan
    mP.visible = !!o.P && inBox(o.P);
    mQ.visible = !!o.Q && inBox(o.Q) && !(o.kind === "double");
    if (o.P) mP.position.copy(W(o.P));
    if (o.Q) mQ.position.copy(W(o.Q));
    mP.scale.setScalar(o.kind === "double" ? 0.21 : 0.17);
    // Garis: tampil bertahap (proporsi segmen).
    const n = chordSegs.length;
    const upto = Math.round(n * lineK);
    const arr: Vector3[] = [];
    for (let i = 0; i < upto; i++) arr.push(chordSegs[i][0], chordSegs[i][1]);
    chord.geometry.dispose();
    chord.geometry = new BufferGeometry().setFromPoints(arr);
    chord.visible = (show || o.kind === "invers") && upto > 0;
    // Titik pada garis terbungkus (mod 17)
    linePts.visible = v.field === "mod" && show && lineK > 0.99;
    if (linePts.visible && o.lambda !== null && o.P) {
      const c = ((o.P.y - o.lambda * o.P.x) % TOY.p + TOY.p) % TOY.p;
      for (let x = 0; x < TOY.p; x++) linePts.setMatrixAt(x, tmp.makeTranslation(MX(x), MY((((o.lambda * x + c) % TOY.p) + TOY.p) % TOY.p), 0.04));
      linePts.instanceMatrix.needsUpdate = true;
    }
    mThird.visible = show && !!o.third && thirdK > 0 && inBox(o.third);
    if (o.third) { mThird.position.copy(W(o.third)); mThird.scale.setScalar(0.2 * thirdK); }
    mR.visible = show && !!o.R && refK > 0 && inBox(o.R);
    reflect.visible = mR.visible;
    if (o.third && o.R && show) {
      const a = W(o.third), b = W(o.R);
      const at = a.clone().lerp(b, refK);
      mR.position.copy(at);
      mR.scale.setScalar(0.2 * Math.min(1, refK * 2));
      reflect.geometry.dispose();
      reflect.geometry = new BufferGeometry().setFromPoints([a, at]);
      reflect.computeLineDistances();
    }
    // Jejak akumulator k·G
    trail.count = v.field === "mod" && v.op === "mul" ? trailPts.length : 0;
    trailPts.forEach((t, i) => trail.setMatrixAt(i, tmp.makeTranslation(MX(t.p.x), MY(t.p.y), 0.06)));
    trail.instanceMatrix.needsUpdate = true;
    ctx.invalidate();
  }

  function apply(v: CurveView) {
    const prev = view;
    view = v;
    modG.visible = v.field === "mod";
    realG.visible = v.field === "real";
    op = computeOp(v);
    buildChord(op, v);
    // Langkah: mode tambah mengikuti v.step (0..3). Mode k·G: setiap langkah baru diputar dari awal sampai pantulan.
    const opChanged = !prev || prev.field !== v.field || prev.op !== v.op || JSON.stringify([prev.P, prev.Q, prev.k]) !== JSON.stringify([v.P, v.Q, v.k]);
    if (v.op === "mul") { target = 3; if (opChanged || prev!.step !== v.step) sv = 0; }
    else { target = v.step; if (opChanged || v.step < sv - 1.01) sv = Math.min(sv, v.step); } // lompat mundur (mis. putar dari awal): langsung
    if (ctx.reduced) sv = target;
    if (!prev || prev.field !== v.field) ctx.retarget?.("lv-m2-mahir");
    paint();
  }

  function pose(): RoomPose {
    const real = view?.field === "real";
    const w = real ? (BOX.maxX - BOX.minX) * RS : TOY.p * CELL, hgt = real ? (BOX.maxY - BOX.minY) * RS : TOY.p * CELL;
    const portrait = ctx.portrait();
    const dist = Math.max(9, (w + 0.8) * (portrait ? 2.2 : 2.45), (hgt + 0.8) * (portrait ? 3.3 : 3.15));
    const cx = real ? ((BOX.minX + BOX.maxX) / 2) * RS : 0;
    const dir = new Vector3(-0.22, 0.12, 1).normalize().multiplyScalar(dist);
    const target = new Vector3(cx, -dist * 0.13, 0);
    return { pos: CURVE_ORIGIN.clone().add(target).add(dir), target: CURVE_ORIGIN.clone().add(target) };
  }

  const project3 = (project: (v: Vector3) => Anchor, p: Vector3) => project(group.localToWorld(p.clone()));

  return {
    id: "lv-m2-mahir",
    group,
    pose,
    update(t) {
      const dt = Math.min(1 / 20, Math.max(0, t - lastT));
      lastT = t;
      if (Math.abs(sv - target) > 1e-4) {
        sv = sv < target ? Math.min(target, sv + dt * SPEED) : Math.max(target, sv - dt * SPEED * 2);
        paint();
      }
      mThird.rotation.z = t * 0.8;
    },
    anchors(project) {
      const out = new Map<string, Anchor>();
      const v = view, o = op;
      if (!v || !o) return out;
      const up = (p: XY, dy = 0.32) => project3(project, W(p).add(new Vector3(0, dy, 0)));
      if (o.P && mP.visible && v.op !== "mul") out.set("P", up(o.P)); // k·G: akumulator sudah berlabel di jejak
      if (o.Q && mQ.visible) out.set("Q", up(o.Q, -0.38));
      const onTrail = (q: XY) => v.op === "mul" && trailPts.some((tp) => tp.p.x === q.x && tp.p.y === q.y); // sudah berlabel m·G
      if (o.third && mThird.visible && !onTrail(o.third)) out.set("-R", project3(project, W(o.third).add(new Vector3(0.5, 0.05, 0))));
      if (o.R && mR.visible && sv >= 2.95) out.set("R", v.op === "mul" ? project3(project, W(o.R).add(new Vector3(-0.55, -0.12, 0))) : up(o.R));
      if (o.kind === "invers" && sv >= 2.95) out.set("O", project3(project, new Vector3(v.field === "real" ? RX(o.vertical!) : MX(o.vertical!), v.field === "real" ? RY(BOX.maxY) : MY(16.6), 0)));
      if (v.field === "mod") {
        out.set("axis-x", project3(project, new Vector3(0, MY(-1.1), 0)));
        if (v.op === "mul") trailPts.forEach((tp, i) => out.set(`acc:${i}`, project3(project, new Vector3(MX(tp.p.x) + 0.28, MY(tp.p.y) - 0.05, 0))));
      } else {
        out.set("axis-x", project3(project, new Vector3(RX(BOX.maxX) - 0.2, -0.15, 0)));
      }
      return out;
    },
    pick(ray: Raycaster) {
      const target = view?.field === "real" ? presetMesh : ptMesh;
      const hit = ray.intersectObject(target, false)[0];
      if (!hit || hit.instanceId === undefined) return null;
      return view?.field === "real" ? `rp:${REAL_PRESETS[hit.instanceId].id}` : `pt:${pts[hit.instanceId].x},${pts[hit.instanceId].y}`;
    },
    apply,
    dispose() {
      disposeTree(group);
    },
  };
}
