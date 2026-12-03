// Ruang Modul 4 Pemula: "koin DCA yang terkumpul per periode" (SIMULASI atas data harga, data dari three/data/dcaView).
// Lapisan TAMBAHAN di bawah grafik harga 2D (grafik utama tetap 2D di zona Visual).
//  - Satu kolom = satu rentang kalender (bulan/kuartal/semester/tahun). Setiap pembelian = satu koin; tebal koin
//    sebanding LINEAR dengan BTC yang didapat, jadi tinggi tumpukan = BTC yang dibeli di kolom itu. Semua kolom berada
//    di satu bidang yang menghadap kamera (jarak sama), sehingga perspektif tidak mengubah perbandingan tinggi.
//  - Koin selang-seling terang/redup agar tiap pembelian terlihat. Saat diputar, koin jatuh ke kolomnya.
//  - Sumbu kiri: 0 sampai kolom terbesar (label nilai BTC lewat anchor). Garis putus-putus = tinggi kolom terbesar.
import {
  BoxGeometry, BufferAttribute, BufferGeometry, Color, CylinderGeometry, Group, InstancedMesh, LineBasicMaterial, LineDashedMaterial,
  LineSegments, Matrix4, Mesh, MeshBasicMaterial, Quaternion, Raycaster, Vector3,
} from "three";
import type { ColorToken } from "../../design/tokens";
import type { DcaView } from "../data/levelViews";
import { disposeTree } from "../engine/dispose";
import { type Anchor, type Room, type RoomContext, type RoomPose, col } from "../engine/director";

export const DCA_ORIGIN = new Vector3(140, 0, 150);
const X_L = -3.7;
const X_R = 4.1;
const AXIS_X = -4.15;
const H_MAX = 3.0; // tinggi kolom terbesar
const DROP_Y = H_MAX + 0.55;
const FALL = 0.42; // detik
const FLYERS = 12;
const BOX = { minX: -4.5, maxX: 4.3, minY: -0.5, maxY: 3.75 };

export interface DcaRoom extends Room { apply(v: DcaView): void }

/** Geometri koin dengan warna verteks: tutup lebih terang dari sisi, sisi diberi bayangan palsu (tanpa lampu). */
function coinGeometry(): BufferGeometry {
  const g = new CylinderGeometry(1, 1, 1, 24, 1);
  const n = g.getAttribute("normal");
  const c = new Float32Array(n.count * 3);
  for (let i = 0; i < n.count; i++) {
    const ny = n.getY(i), nx = n.getX(i), nz = n.getZ(i);
    const k = Math.abs(ny) > 0.5 ? (ny > 0 ? 1.15 : 0.5) : 0.62 + 0.3 * nz - 0.12 * nx;
    c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = k;
  }
  g.setAttribute("color", new BufferAttribute(c, 3));
  return g;
}

export function createDcaRoom(ctx: RoomContext): DcaRoom {
  const group = new Group();
  group.position.copy(DCA_ORIGIN);
  const basic = (k: ColorToken, gain = 1, extra: Partial<MeshBasicMaterial> = {}) => Object.assign(new MeshBasicMaterial({ color: col(k).multiplyScalar(gain), toneMapped: false, fog: false }), extra);
  const line = (pts: Vector3[], k: ColorToken, opacity = 0.6) => new LineSegments(new BufferGeometry().setFromPoints(pts), new LineBasicMaterial({ color: col(k), transparent: true, opacity, fog: false }));

  let view: DcaView | null = null;
  let key = "";
  let lastT = 0;

  // ---------- Sumbu ----------
  const ticks = [0, 0.5, 1].flatMap((f) => [new Vector3(AXIS_X - 0.1, f * H_MAX, 0), new Vector3(AXIS_X + 0.1, f * H_MAX, 0)]);
  group.add(line([new Vector3(AXIS_X, 0, 0), new Vector3(AXIS_X, H_MAX + 0.2, 0), new Vector3(AXIS_X - 0.2, -0.02, 0), new Vector3(X_R + 0.1, -0.02, 0), ...ticks], "text-mid", 0.55));
  const maxLine = new LineSegments(new BufferGeometry().setFromPoints([new Vector3(AXIS_X, H_MAX, 0), new Vector3(X_R, H_MAX, 0)]), new LineDashedMaterial({ color: col("text-mid"), dashSize: 0.12, gapSize: 0.1, transparent: true, opacity: 0.35, fog: false }));
  maxLine.computeLineDistances();
  group.add(maxLine);

  // ---------- Alas dan kotak klik per kolom ----------
  const plateGeo = new BoxGeometry(1, 0.06, 1);
  const plateDim = basic("cyan-mid", 0.35, { transparent: true, opacity: 0.55 });
  const plateOn = basic("cyan-core", 1);
  const hitMat = new MeshBasicMaterial({ visible: false });
  const hitGeo = new BoxGeometry(1, 1, 1);
  const cols = new Group();
  group.add(cols);
  let plates: Mesh[] = [];
  let colW = 1, radius = 0.3;
  const colX = (i: number) => X_L + colW * (i + 0.5);

  // ---------- Koin ----------
  const coinGeo = coinGeometry();
  const coinMat = new MeshBasicMaterial({ color: col("btc-orange"), vertexColors: true, toneMapped: false, fog: false });
  let capacity = 0;
  let coins: InstancedMesh | null = null;
  let coinX = new Float32Array(0), coinY = new Float32Array(0), coinH = new Float32Array(0);
  const flyMat = new MeshBasicMaterial({ color: col("btc-orange").multiplyScalar(1.4), vertexColors: true, toneMapped: false, fog: false });
  const flyers: Mesh[] = [];
  for (let i = 0; i < FLYERS; i++) { const m = new Mesh(coinGeo, flyMat); m.visible = false; group.add(m); flyers.push(m); }
  /** Koin yang sedang jatuh (urut indeks); koin dengan indeks < flights[0].i sudah mendarat. */
  let flights: { i: number; start: number }[] = [];
  let landed = 0;
  let current = -1; // kolom aktif

  const m4 = new Matrix4(), q = new Quaternion(), pos = new Vector3(), scl = new Vector3();
  const light = new Color(1, 1, 1), shade = new Color(0.74, 0.74, 0.74);

  function rebuild(v: DcaView) {
    // Kolom
    for (const p of plates) cols.remove(p);
    cols.clear();
    const n = Math.max(1, v.cols.length);
    colW = (X_R - X_L) / n;
    radius = Math.min(0.32, colW * 0.36);
    plates = v.cols.map((_, i) => {
      const p = new Mesh(plateGeo, plateDim);
      p.scale.set(colW * 0.82, 1, radius * 2.6);
      p.position.set(colX(i), -0.03, 0);
      p.userData.key = `col:${i}`;
      cols.add(p);
      const hit = new Mesh(hitGeo, hitMat);
      hit.scale.set(colW * 0.95, H_MAX + 0.5, radius * 2.6);
      hit.position.set(colX(i), (H_MAX + 0.5) / 2 - 0.1, 0);
      hit.userData.key = `col:${i}`;
      cols.add(hit);
      return p;
    });
    // Koin: matriks semua koin disusun SEKALI per data (satu unggahan); pemutaran hanya mengubah count.
    const nc = v.coins.length;
    if (!coins || nc > capacity) {
      if (coins) { group.remove(coins); coins.dispose(); }
      capacity = Math.max(64, nc);
      coins = new InstancedMesh(coinGeo, coinMat, capacity);
      coins.frustumCulled = false;
      group.add(coins);
    }
    coinX = new Float32Array(nc); coinY = new Float32Array(nc); coinH = new Float32Array(nc);
    const per = v.maxColBtc > 0 ? H_MAX / v.maxColBtc : 0;
    const top = new Float64Array(v.cols.length);
    const idx = new Int32Array(v.cols.length);
    for (let i = 0; i < nc; i++) {
      const c = v.coins[i];
      const th = c.btc * per;
      const y = top[c.col] + th / 2;
      top[c.col] += th;
      coinX[i] = colX(c.col); coinY[i] = y; coinH[i] = th;
      m4.compose(pos.set(coinX[i], y, 0), q, scl.set(radius, Math.max(th, 1e-5), radius));
      coins.setMatrixAt(i, m4);
      coins.setColorAt(i, idx[c.col]++ % 2 ? shade : light);
    }
    coins.instanceMatrix.needsUpdate = true;
    if (coins.instanceColor) coins.instanceColor.needsUpdate = true;
    flights = [];
    landed = v.shown;
    coins.count = landed;
    for (const f of flyers) f.visible = false;
  }

  function setCurrent(v: DcaView) {
    const c = v.shown > 0 && v.shown < v.coins.length ? v.coins[v.shown - 1].col : -1;
    if (c === current) return;
    if (plates[current]) plates[current].material = plateDim;
    current = c;
    if (plates[current]) plates[current].material = plateOn;
  }

  function paintFlights(t: number) {
    while (flights.length && t - flights[0].start >= FALL) flights.shift();
    landed = flights.length ? flights[0].i : (view?.shown ?? 0);
    if (coins && coins.count !== landed) coins.count = landed;
    flyers.forEach((f, j) => {
      const fl = flights[j];
      if (!fl || t < fl.start) { f.visible = false; return; }
      const e = Math.min(1, (t - fl.start) / FALL);
      const y0 = DROP_Y, y1 = coinY[fl.i];
      f.visible = true;
      f.position.set(coinX[fl.i], y0 + (y1 - y0) * e * e, 0);
      f.scale.set(radius, Math.max(coinH[fl.i], 0.035), radius);
    });
  }

  function apply(v: DcaView) {
    const prev = view;
    view = v;
    if (v.dataKey !== key) { key = v.dataKey; rebuild(v); }
    else if (!prev || v.shown < prev.shown || ctx.reduced) { flights = []; landed = v.shown; if (coins) coins.count = landed; for (const f of flyers) f.visible = false; }
    else if (v.shown > prev.shown) {
      // Koin baru jatuh bergiliran selama satu detak pemutaran (100 ms); hanya FLYERS koin terakhir yang terlihat jatuh.
      const from = Math.max(prev.shown, v.shown - FLYERS);
      const add = v.shown - from;
      for (let i = from; i < v.shown; i++) flights.push({ i, start: lastT + ((i - from) / add) * 0.1 });
      if (flights.length > FLYERS) flights = flights.slice(-FLYERS);
    }
    setCurrent(v);
    if (ctx.reduced) for (const f of flyers) f.visible = false;
    ctx.invalidate();
  }

  function pose(): RoomPose {
    const w = BOX.maxX - BOX.minX + 0.6, hgt = BOX.maxY - BOX.minY + 0.6;
    // Ruang ini dipaskan ke persegi di antara grafik 2D dan panel kendali (levelRoom: head). Bingkai rancangan director
    // (16:10, fov 42): persegi lebar → tinggi isi ≤ 43% bingkai dan lebarnya boleh sampai 0,2875 × rasio persegi;
    // persegi sempit → lebar isi ≤ 37% bingkai. Jarak dipilih supaya isi mengisi persegi tanpa terpotong.
    const ra = ctx.fitAspect?.() ?? null;
    const dist = ra === null
      ? Math.max(10, w * (ctx.portrait() ? 2.2 : 2.45), hgt * (ctx.portrait() ? 3.3 : 3))
      : Math.max(8, hgt * 3.05, (w * 3.07) / Math.max(ra, 1.29));
    // Hampir tegak lurus bidang kolom (sedikit dari atas untuk melihat tutup koin): perbandingan tinggi tetap jujur.
    const dir = new Vector3(0, 0.1, 1).normalize().multiplyScalar(dist);
    const tgt = new Vector3((BOX.minX + BOX.maxX) / 2, (BOX.minY + BOX.maxY) / 2 - dist * 0.13, 0);
    return { pos: DCA_ORIGIN.clone().add(tgt).add(dir), target: DCA_ORIGIN.clone().add(tgt) };
  }

  const at = (project: (v: Vector3) => Anchor, p: Vector3) => project(group.localToWorld(p.clone()));

  return {
    id: "lv-m4-pemula",
    group,
    pose,
    update(t) {
      lastT = t;
      if (flights.length) paintFlights(t);
    },
    anchors(project) {
      const out = new Map<string, Anchor>();
      const v = view;
      if (!v) return out;
      out.set("max", at(project, new Vector3(AXIS_X + 0.2, H_MAX + 0.12, 0)));
      v.cols.forEach((_, i) => out.set(`col:${i}`, at(project, new Vector3(colX(i), -0.25, 0.3))));
      if (v.shown > 0 && v.shown < v.coins.length) {
        const c = v.coins[v.shown - 1].col;
        out.set("drop", at(project, new Vector3(colX(c), DROP_Y + 0.12, 0)));
      }
      return out;
    },
    pick(ray: Raycaster) {
      const hit = ray.intersectObjects(cols.children, false)[0];
      return (hit?.object.userData.key as string | undefined) ?? null;
    },
    apply,
    dispose() {
      disposeTree(group);
      hitGeo.dispose();
    },
  };
}
