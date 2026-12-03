// Ruang Modul 4 Mahir: "permukaan 3D (terrain) volatilitas, dengan sumbu waktu, periode, dan nilai. Drawdown terlihat
// sebagai lembah" (DESKRIPSI DATA MASA LALU; data dari three/data/volView). Lapisan TAMBAHAN di bawah grafik 2D utama.
//  - Lantai: x = waktu (sama dengan grafik 2D), z = panjang jendela (depan = terpanjang/paling halus, belakang = terpendek),
//    tinggi = volatilitas tahunan, LINEAR, satu skala untuk seluruh permukaan (garis skala di dinding belakang).
//  - Tirai depan, tegak menghadap kamera: drawdown turun di bawah lantai sebagai lembah (0% di lantai, −100% di dasar).
//  - Kamera tanpa putaran ke samping: garis waktu tetap mendatar; nilai pasti ada di grafik 2D, tabel, dan saat diklik.
import {
  BufferAttribute, BufferGeometry, Color, DoubleSide, Group, Line, LineBasicMaterial, LineDashedMaterial, LineSegments, Mesh,
  MeshBasicMaterial, Raycaster, SphereGeometry, Vector3,
} from "three";
import type { VolView } from "../data/volView";
import { disposeTree } from "../engine/dispose";
import { type Anchor, type Room, type RoomContext, type RoomPose, col } from "../engine/director";

export const VOL_ORIGIN = new Vector3(0, 0, 220);
const X_L = -4.5;
const X_R = 4.5;
const H = 2.2; // tinggi untuk view.top
const D = 1.3; // kedalaman lembah untuk drawdown −100%
const DZ = 0.6; // jarak antar baris jendela
const Z_FRONT = 0; // baris terdepan (jendela terpanjang)
const Z_CURTAIN = 0.45; // tirai drawdown di depan permukaan
const ELEV = 0.68; // sudut pandang ±39° dari atas: lantai permukaan terlihat sebagai medan

export interface VolRoom extends Room { apply(v: VolView): void }

export function createVolRoom(ctx: RoomContext): VolRoom {
  const group = new Group();
  group.position.copy(VOL_ORIGIN);
  let view: VolView | null = null;
  let key = "";
  let nRows = 0;
  let nCols = 0;
  let xs = new Float32Array(0);
  let sx = 1;

  const zOf = (r: number) => Z_FRONT - (nRows - 1 - r) * DZ; // baris 0 = jendela terpendek = paling belakang
  const yOf = (v: number) => (v < 0 || !view ? 0 : (v / view.top) * H);
  const depth = () => Math.max(1, nRows - 1) * DZ;

  // ---------- Permukaan ----------
  const surf = new Mesh(new BufferGeometry(), new MeshBasicMaterial({ vertexColors: true, side: DoubleSide, transparent: true, opacity: 0.88, toneMapped: false, fog: false }));
  surf.userData.key = "surf";
  const rowLines = new Group();
  const selMat = new LineBasicMaterial({ color: col("text-high").multiplyScalar(1.6), toneMapped: false, fog: false });
  const rowMat = new LineBasicMaterial({ color: col("text-mid"), transparent: true, opacity: 0.35, fog: false });
  // ---------- Lembah drawdown ----------
  const curtain = new Mesh(new BufferGeometry(), new MeshBasicMaterial({ color: col("danger").multiplyScalar(0.5), transparent: true, opacity: 0.35, side: DoubleSide, depthWrite: false, toneMapped: false, fog: false }));
  curtain.userData.key = "dd";
  const ddLine = new Line(new BufferGeometry(), new LineBasicMaterial({ color: col("danger").multiplyScalar(1.5), toneMapped: false, fog: false }));
  // ---------- Sumbu dan skala (dibangun ulang per data karena kedalaman bergantung jumlah baris) ----------
  const axes = new LineSegments(new BufferGeometry(), new LineBasicMaterial({ color: col("text-mid"), transparent: true, opacity: 0.55, fog: false }));
  const scale = new LineSegments(new BufferGeometry(), new LineDashedMaterial({ color: col("text-mid"), dashSize: 0.08, gapSize: 0.08, transparent: true, opacity: 0.3, fog: false }));
  // ---------- Kursor ----------
  // Kursor: geometri 4 titik dibuat ulang tiap geseran. (Buffer tetap + needsUpdate diuji dan memberi jeda ±800 ms di
  // awal geseran pada Chromium/ANGLE, jadi tidak dipakai.)
  const cursor = new LineSegments(new BufferGeometry(), new LineBasicMaterial({ color: col("text-high"), transparent: true, opacity: 0.7, fog: false }));
  const dot = new Mesh(new SphereGeometry(0.07, 12, 8), new MeshBasicMaterial({ color: col("cyan-core").multiplyScalar(2), toneMapped: false, fog: false }));
  const ddDot = new Mesh(new SphereGeometry(0.07, 12, 8), new MeshBasicMaterial({ color: col("danger").multiplyScalar(2), toneMapped: false, fog: false }));
  surf.renderOrder = 1; curtain.renderOrder = 2; rowLines.renderOrder = 3; ddLine.renderOrder = 3;
  group.add(surf, rowLines, curtain, ddLine, axes, scale, cursor, dot, ddDot);

  const ramp = [col("teal-dim"), col("cyan-core"), col("warning"), col("btc-orange")];
  const missing = col("text-mid").multiplyScalar(0.25);
  const heat = (f: number, out: Color) => {
    const x = Math.min(0.999, Math.max(0, f)) * (ramp.length - 1);
    const i = Math.floor(x);
    return out.copy(ramp[i]).lerp(ramp[i + 1], x - i);
  };
  const setGeo = (o: Mesh | Line | LineSegments, pos: number[] | Float32Array, idx?: number[]) => {
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(pos instanceof Float32Array ? pos : new Float32Array(pos), 3));
    if (idx) g.setIndex(idx);
    o.geometry.dispose();
    o.geometry = g;
    o.frustumCulled = false;
    return g;
  };

  function rebuild(v: VolView) {
    nRows = v.rows.length;
    nCols = v.t.length;
    xs = new Float32Array(nCols);
    const t0 = v.t[0] ?? 0, t1 = v.t[nCols - 1] ?? 1;
    for (let i = 0; i < nCols; i++) xs[i] = X_L + ((v.t[i] - t0) / Math.max(1, t1 - t0)) * (X_R - X_L);
    // Permukaan: satu verteks per (baris, kolom), warna dari tinggi.
    const pos = new Float32Array(nRows * nCols * 3), colr = new Float32Array(nRows * nCols * 3);
    const c = new Color();
    for (let r = 0; r < nRows; r++) for (let i = 0; i < nCols; i++) {
      const val = v.rows[r].vals[i], k = (r * nCols + i) * 3;
      pos.set([xs[i], yOf(val), zOf(r)], k);
      (val < 0 ? c.copy(missing) : heat(val / v.top, c)).toArray(colr, k);
    }
    const idx: number[] = [];
    for (let r = 0; r + 1 < nRows; r++) for (let i = 0; i + 1 < nCols; i++) {
      const a = r * nCols + i, b = a + 1, d = a + nCols, e = d + 1;
      idx.push(a, d, b, b, d, e);
    }
    setGeo(surf, pos, idx).setAttribute("color", new BufferAttribute(colr, 3));
    // Garis per baris (jendela).
    for (const l of [...rowLines.children]) { (l as Line).geometry.dispose(); rowLines.remove(l); }
    for (let r = 0; r < nRows; r++) {
      const p = new Float32Array(nCols * 3);
      for (let i = 0; i < nCols; i++) p.set([xs[i], yOf(v.rows[r].vals[i]) + 0.01, zOf(r)], i * 3);
      const ln = new Line(new BufferGeometry(), rowMat);
      setGeo(ln, p);
      ln.userData.row = r;
      rowLines.add(ln);
    }
    // Tirai drawdown: pita dari lantai (0%) turun ke drawdown, di bidang tegak di depan permukaan.
    const cp = new Float32Array(nCols * 6), lp = new Float32Array(nCols * 3);
    for (let i = 0; i < nCols; i++) {
      const y = v.dd[i] * D;
      cp.set([xs[i], 0, Z_CURTAIN, xs[i], y, Z_CURTAIN], i * 6);
      lp.set([xs[i], y, Z_CURTAIN + 0.01], i * 3);
    }
    const ci: number[] = [];
    for (let i = 0; i + 1 < nCols; i++) { const a = i * 2; ci.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    setGeo(curtain, cp, ci);
    setGeo(ddLine, lp);
    // Sumbu: garis waktu depan (lantai dan tirai), sumbu periode di kanan, sumbu nilai di kiri belakang; batas −100%.
    const zb = zOf(0);
    setGeo(axes, [
      X_L, 0, Z_CURTAIN, X_R, 0, Z_CURTAIN,
      X_L, 0, Z_FRONT, X_R, 0, Z_FRONT,
      X_R + 0.05, 0, Z_CURTAIN, X_R + 0.05, 0, zb,
      X_L - 0.05, 0, zb, X_L - 0.05, H, zb,
      X_L - 0.05, 0, Z_CURTAIN, X_L - 0.05, -D, Z_CURTAIN,
    ]);
    // Skala: tiap 25% atau 50% volatilitas di dinding belakang; −50% dan −100% drawdown di tirai.
    const sp: number[] = [];
    for (let k = 1; k * v.step <= v.top + 1e-9; k++) { const y = yOf(k * v.step); sp.push(X_L - 0.05, y, zb, X_R, y, zb); }
    for (const f of [0.5, 1]) sp.push(X_L - 0.05, -f * D, Z_CURTAIN, X_R, -f * D, Z_CURTAIN);
    setGeo(scale, sp);
    scale.computeLineDistances();
  }

  function setSel(v: VolView) {
    for (const l of rowLines.children as Line[]) l.material = l.userData.row === v.sel ? selMat : rowMat;
    const c = v.cursor;
    const on = c !== null && c >= 0 && c < nCols;
    cursor.visible = dot.visible = ddDot.visible = on;
    if (!on) return;
    const x = xs[c], zb = zOf(0);
    setGeo(cursor, [x, v.dd[c] * D, Z_CURTAIN, x, 0, Z_CURTAIN, x, 0, Z_CURTAIN, x, 0, zb]);
    const sv = v.rows[v.sel]?.vals[c] ?? -1;
    dot.visible = sv >= 0;
    dot.position.set(x, yOf(sv) + 0.02, zOf(v.sel));
    ddDot.position.set(x, v.dd[c] * D, Z_CURTAIN + 0.02);
  }

  function apply(v: VolView) {
    view = v;
    if (v.dataKey !== key) { key = v.dataKey; rebuild(v); ctx.compile(); }
    setSel(v);
    ctx.invalidate();
  }

  // Lebar sumbu waktu mengikuti bentuk ruang yang tersedia (hanya sumbu x; tinggi = nilai tidak berubah).
  function stretch(ra: number | null, h0: number) {
    const w0 = X_R - X_L + 1.2;
    const next = ra === null ? 1 : Math.min(1.6, Math.max(1, (ra * h0) / w0));
    if (Math.abs(next - sx) < 0.01) return;
    sx = next;
    group.scale.x = sx;
    for (const m of [dot, ddDot]) m.scale.set(1 / sx, 1, 1);
  }

  function pose(): RoomPose {
    const ce = Math.cos(ELEV), se = Math.sin(ELEV);
    const dep = (nRows ? depth() : 3) + Z_CURTAIN;
    // Tinggi tampak isi: tinggi tegak (H + D) dipendekkan cos(e), ditambah kedalaman lantai yang terlihat × sin(e).
    const hgt = (H + D) * ce + dep * se + 0.7;
    const ra = ctx.fitAspect?.() ?? null;
    stretch(ra, hgt);
    const w = (X_R - X_L) * sx + 1.2;
    const dist = ra === null
      ? Math.max(10, w * (ctx.portrait() ? 2.2 : 2.45), hgt * (ctx.portrait() ? 3.3 : 3))
      : Math.max(8, hgt * 3.05, (w * 3.07) / Math.max(ra, 1.29));
    const zc = Z_CURTAIN - dep / 2;
    const tgt = new Vector3(0, (H - D) / 2 - dist * 0.13 * ce, zc + dist * 0.13 * se);
    const dir = new Vector3(0, se, ce).multiplyScalar(dist);
    return { pos: VOL_ORIGIN.clone().add(tgt).add(dir), target: VOL_ORIGIN.clone().add(tgt) };
  }

  const at = (project: (v: Vector3) => Anchor, p: Vector3) => project(group.localToWorld(p.clone()));
  const v3 = (x: number, y: number, z: number) => new Vector3(x, y, z);

  return {
    id: "lv-m4-mahir",
    group,
    pose,
    anchors(project) {
      const out = new Map<string, Anchor>();
      const v = view;
      if (!v || nCols < 2) return out;
      const zb = zOf(0);
      for (let r = 0; r < nRows; r++) out.set(`row:${r}`, at(project, v3(X_R + 0.12, 0, zOf(r))));
      for (let k = 1; k * v.step <= v.top + 1e-9; k++) out.set(`v:${k}`, at(project, v3(X_L - 0.1, yOf(k * v.step), zb)));
      out.set("d:0", at(project, v3(X_L - 0.1, 0, Z_CURTAIN)));
      out.set("d:50", at(project, v3(X_L - 0.1, -0.5 * D, Z_CURTAIN)));
      out.set("d:100", at(project, v3(X_L - 0.1, -D, Z_CURTAIN)));
      out.set("t0", at(project, v3(X_L + 0.35, -D - 0.25, Z_CURTAIN)));
      out.set("t1", at(project, v3(X_R - 0.35, -D - 0.25, Z_CURTAIN)));
      // Puncak baris yang disorot dan lembah terdalam (dihitung dari kolom cuplikan yang tampil).
      const sv = v.rows[v.sel]?.vals ?? [];
      let pk = -1, lo = 0;
      for (let i = 0; i < nCols; i++) { if (sv[i] > (sv[pk] ?? -1)) pk = i; if (v.dd[i] < v.dd[lo]) lo = i; }
      if (pk >= 0 && sv[pk] > 0) out.set("peak", at(project, v3(xs[pk], yOf(sv[pk]) + 0.15, zOf(v.sel))));
      if (v.dd[lo] < 0) out.set("trough", at(project, v3(xs[lo], v.dd[lo] * D - 0.12, Z_CURTAIN)));
      if (v.cursor !== null && v.cursor < nCols) out.set("cur", at(project, v3(xs[v.cursor], yOf(sv[v.cursor] ?? -1) + 0.2, zOf(v.sel))));
      return out;
    },
    pick(ray: Raycaster) {
      const hit = ray.intersectObjects([surf, curtain], false)[0];
      if (!hit || nCols < 2) return null;
      const p = group.worldToLocal(hit.point.clone());
      let ci = 0;
      for (let i = 1; i < nCols; i++) if (Math.abs(xs[i] - p.x) < Math.abs(xs[ci] - p.x)) ci = i;
      if (hit.object === curtain) return `dd:${ci}`;
      const r = Math.min(nRows - 1, Math.max(0, Math.round(nRows - 1 - (Z_FRONT - p.z) / DZ)));
      return `cell:${r}:${ci}`;
    },
    apply,
    dispose() {
      selMat.dispose();
      rowMat.dispose();
      disposeTree(group);
    },
  };
}
