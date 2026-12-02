// Ruang Modul 3 Mahir: perjalanan transaksi dari mempool ke blok (SIMULASI skala kecil).
//  - Mempool = awan partikel. Tinggi partikel = fee rate (skala log, 1 → 200 sat/vB), warnanya = blok proyeksi
//    tempat ia akan masuk (oranye = blok berikutnya). Garis tipis menandai batas fee tiap blok proyeksi.
//  - Transaksi Anda = oktahedron oranye besar. CPFP: anak terhubung garis ke induk, dan paketnya naik ke fee rate
//    paket (garis putus-putus dari tarif induk sendiri). RBF: transaksi lama memudar merah, penggantinya muncul.
//  - Menambang = partikel blok berikutnya terbang ke tumpukan blok di kanan. Konfirmasi = blok yang menumpuk di atas
//    blok yang memuat transaksi Anda.
import {
  BoxGeometry, BufferGeometry, Color, EdgesGeometry, Group, InstancedMesh, LineBasicMaterial, LineDashedMaterial, LineSegments, Matrix4, Mesh,
  MeshBasicMaterial, OctahedronGeometry, Quaternion, Raycaster, SphereGeometry, TorusGeometry, Vector3,
} from "three";
import type { ColorToken } from "../../design/tokens";
import type { MempoolTxView, MempoolView } from "../data/levelViews";
import { MAX_RATE } from "../data/mempoolSim";
import { disposeTree } from "../engine/dispose";
import { type Anchor, type Room, type RoomContext, type RoomPose, col } from "../engine/director";

export const MEMPOOL_ORIGIN = new Vector3(140, 0, 0);
const BOX = { minX: -5.4, maxX: 3.2, minY: -2.9, maxY: 2.9 };
const CLOUD = { x0: -4.6, x1: -0.5, z: 1.0 };
const STACK_X = 2.1;
const CUBE = 0.6;
const STEP = 0.74;
const MAX_PARTICLES = 1200;
const FLY = 1.1; // detik terbang ke blok

export const rateY = (rate: number) => -2.3 + Math.min(1, Math.max(0, Math.log(Math.max(1, rate)) / Math.log(MAX_RATE))) * 4.6;
export const stackY = (i: number) => -2.35 + i * STEP;
/** Posisi acak tetap untuk tiap id (deterministik, supaya partikel tidak melompat saat digambar ulang). */
function jitter(id: string): [number, number] {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  const a = ((h >>> 0) % 10007) / 10007, b = (((h >>> 0) / 10007) % 9973) / 9973;
  return [CLOUD.x0 + 0.15 + a * (CLOUD.x1 - CLOUD.x0 - 0.3), (b * 2 - 1) * CLOUD.z];
}
const PROJ_TOKEN: ColorToken[] = ["btc-orange", "cyan-core", "cyan-mid", "teal-dim"];

export interface MempoolRoom extends Room { apply(v: MempoolView): void }

interface Flight { from: Vector3; to: Vector3; t0: number | null; color: Color }

export function createMempoolRoom(ctx: RoomContext): MempoolRoom {
  const group = new Group();
  group.position.copy(MEMPOOL_ORIGIN);
  const basic = (k: ColorToken, gain = 1, extra: Partial<MeshBasicMaterial> = {}) => Object.assign(new MeshBasicMaterial({ color: col(k).multiplyScalar(gain), toneMapped: false, fog: false }), extra);
  const line = (pts: Vector3[], k: ColorToken, opacity = 0.6) => new LineSegments(new BufferGeometry().setFromPoints(pts), new LineBasicMaterial({ color: col(k), transparent: true, opacity, fog: false }));

  let view: MempoolView | null = null;
  let lastT = 0;

  // ---------- Sumbu fee rate ----------
  const axisX = CLOUD.x0 - 0.35;
  const ticks = [1, 2, 5, 10, 20, 50, 100, 200];
  const axis = line([new Vector3(axisX, rateY(1), 0), new Vector3(axisX, rateY(MAX_RATE), 0), ...ticks.flatMap((r) => [new Vector3(axisX - 0.1, rateY(r), 0), new Vector3(axisX + 0.1, rateY(r), 0)])], "teal-dim", 0.8);
  group.add(axis);

  // ---------- Partikel mempool ----------
  const particles = new InstancedMesh(new SphereGeometry(0.055, 8, 6), new MeshBasicMaterial({ toneMapped: false, fog: false }), MAX_PARTICLES);
  particles.count = 0;
  particles.frustumCulled = false;
  group.add(particles);
  const m4 = new Matrix4(), q = new Quaternion(), sc = new Vector3(), pos = new Vector3(), cTmp = new Color();
  const born = new Map<string, number>(); // id → waktu muncul (untuk skala masuk)
  let ids: MempoolTxView[] = [];

  // ---------- Batas blok proyeksi ----------
  const bands = new Group();
  group.add(bands);
  function drawBands(th: number[]) {
    disposeTree(bands);
    bands.clear();
    th.forEach((r, i) => {
      const y = rateY(r);
      const l = line([new Vector3(CLOUD.x0, y, 0), new Vector3(CLOUD.x1 + 0.2, y, 0)], PROJ_TOKEN[Math.min(i, 3)], i === 0 ? 0.9 : 0.45);
      bands.add(l);
    });
  }

  // ---------- Transaksi Anda, anak CPFP, transaksi yang diganti ----------
  const yourMat = basic("btc-orange", 2.2);
  const yours = new Mesh(new OctahedronGeometry(0.19), yourMat);
  const yourRing = new Mesh(new TorusGeometry(0.3, 0.025, 8, 40), basic("btc-orange", 1.4));
  yours.add(yourRing);
  yours.userData.key = "anda";
  const child = new Mesh(new OctahedronGeometry(0.13), basic("warning", 1.8));
  child.userData.key = "anak";
  const link = line([new Vector3(), new Vector3()], "warning", 0.9);
  const pushMat = new LineDashedMaterial({ color: col("warning"), dashSize: 0.08, gapSize: 0.06, transparent: true, opacity: 0.8, fog: false });
  const push = new LineSegments(new BufferGeometry(), pushMat);
  const ghostMat = basic("danger", 1.6, { transparent: true, opacity: 0.9 });
  const ghost = new Mesh(new OctahedronGeometry(0.19), ghostMat);
  const yourHome = new Vector3(), childHome = new Vector3();
  let ghostT0: number | null = null;
  group.add(yours, child, link, push, ghost);

  // ---------- Tumpukan blok (rantai) ----------
  const stack = new Group();
  group.add(stack);
  const cubeGeo = new BoxGeometry(CUBE, CUBE, CUBE);
  const edgeGeo = new EdgesGeometry(cubeGeo);
  interface Cube { g: Group; fill: MeshBasicMaterial; edge: LineBasicMaterial; height: number; hit: Mesh }
  let cubes: Cube[] = [];
  let newTop: { cube: Cube; t0: number | null } | null = null;
  function drawStack(v: MempoolView) {
    for (const c of cubes) { stack.remove(c.g); c.fill.dispose(); c.edge.dispose(); }
    cubes = v.chain.map((b, i) => {
      const g = new Group();
      g.position.set(STACK_X, stackY(i), 0);
      const fill = basic(b.yours ? "btc-orange" : "teal-dim", b.yours ? 0.55 : 0.35, { transparent: true, opacity: 0.55 });
      const edge = new LineBasicMaterial({ color: col(b.yours ? "btc-orange" : "cyan-mid").multiplyScalar(b.yours ? 1.6 : 1), fog: false, toneMapped: false });
      const hit = new Mesh(cubeGeo, fill);
      hit.userData.key = `blk:${b.height}`;
      g.add(hit, new LineSegments(edgeGeo, edge));
      stack.add(g);
      return { g, fill, edge, height: b.height, hit };
    });
  }

  // ---------- Partikel yang terbang ke blok baru ----------
  const flyMesh = new InstancedMesh(new SphereGeometry(0.055, 8, 6), new MeshBasicMaterial({ toneMapped: false, fog: false }), 400);
  flyMesh.count = 0;
  flyMesh.frustumCulled = false;
  group.add(flyMesh);
  let flights: Flight[] = [];

  const placeOf = (t: MempoolTxView, out: Vector3) => { const [x, z] = jitter(t.id); return out.set(x, rateY(t.rate), z); };

  function paintParticles(time: number) {
    let n = 0;
    for (const t of ids) {
      if (t.kind !== "lain") continue;
      if (n >= MAX_PARTICLES) break;
      placeOf(t, pos);
      const b = born.get(t.id) ?? time;
      const grow = ctx.reduced ? 1 : Math.min(1, Math.max(0, (time - b) / 0.6));
      sc.setScalar(0.2 + 0.8 * grow);
      particles.setMatrixAt(n, m4.compose(pos, q, sc));
      const tok = t.proj < 0 ? "teal-dim" : PROJ_TOKEN[Math.min(t.proj, 3)];
      particles.setColorAt(n, cTmp.copy(col(tok)).multiplyScalar(t.proj === 0 ? 1.8 : t.proj < 0 ? 0.45 : 1.1));
      n++;
    }
    particles.count = n;
    particles.instanceMatrix.needsUpdate = true;
    if (particles.instanceColor) particles.instanceColor.needsUpdate = true;
  }

  function paintFlights(time: number) {
    let n = 0, alive = 0;
    for (const f of flights) {
      if (f.t0 === null) f.t0 = time;
      const k = ctx.reduced ? 1 : Math.min(1, (time - f.t0) / FLY);
      if (k >= 1) continue;
      alive++;
      const e = k * k * (3 - 2 * k);
      pos.lerpVectors(f.from, f.to, e);
      pos.y += Math.sin(Math.PI * e) * 0.6;
      sc.setScalar(1 - 0.6 * e);
      flyMesh.setMatrixAt(n, m4.compose(pos, q, sc));
      flyMesh.setColorAt(n, f.color);
      n++;
    }
    flyMesh.count = n;
    flyMesh.instanceMatrix.needsUpdate = true;
    if (flyMesh.instanceColor) flyMesh.instanceColor.needsUpdate = true;
    if (!alive) flights = [];
    // Blok baru tumbuh setelah partikelnya tiba.
    if (newTop) {
      if (newTop.t0 === null) newTop.t0 = time;
      const k = ctx.reduced ? 1 : Math.min(1, Math.max(0, (time - newTop.t0 - FLY * 0.7) / 0.4));
      newTop.cube.g.scale.setScalar(Math.max(0.001, k));
      if (k >= 1) newTop = null;
    }
  }

  function placeYours(time: number) {
    const v = view;
    const y = v?.txs.find((t) => t.kind === "anda");
    const c = v?.txs.find((t) => t.kind === "anak");
    yours.visible = !!y;
    child.visible = !!c;
    link.visible = !!(y && c);
    push.visible = !!(y && c && c && y.eff > y.rate + 0.01);
    if (y) {
      // Paket CPFP ditambang dengan fee rate paket: induk dan anak naik ke tinggi itu.
      yourHome.set(-1.0, rateY(y.eff), 0.25);
      yours.position.copy(yourHome);
      if (!ctx.reduced) yours.position.y += Math.sin(time * 2) * 0.03;
      yours.rotation.set(time * 0.6, time * 0.9, 0);
      yourRing.rotation.set(-time * 0.6, 0, 0);
      if (c) {
        childHome.set(-0.55, rateY(y.eff) - 0.05, 0.25);
        child.position.copy(childHome);
        (link.geometry as BufferGeometry).setFromPoints([yours.position, child.position]);
        if (push.visible) {
          push.geometry.dispose();
          push.geometry = new BufferGeometry().setFromPoints([new Vector3(-1.0, rateY(y.rate), 0.25), new Vector3(-1.0, rateY(y.eff) - 0.2, 0.25)]);
          push.computeLineDistances();
        }
      }
    }
    // Transaksi yang diganti RBF memudar merah di posisi lamanya.
    if (v?.replaced) {
      if (ghostT0 === null) ghostT0 = time;
      const k = ctx.reduced ? 0.5 : Math.min(1, (time - ghostT0) / 2.2);
      ghost.visible = k < 1;
      ghost.position.set(-1.0, rateY(v.replaced.rate), 0.25);
      ghostMat.opacity = 0.9 * (1 - k);
      ghost.scale.setScalar(1 + k * 0.8);
    } else ghost.visible = false;
  }

  let lastMinedH: number | null = null;
  let lastReplaced: string | null = null;
  function apply(v: MempoolView) {
    const prev = view;
    view = v;
    const now = lastT;
    const known = new Set(ids.map((t) => t.id));
    for (const t of v.txs) if (!known.has(t.id) && !born.has(t.id)) born.set(t.id, prev ? now : -10);
    const alive = new Set(v.txs.map((t) => t.id));
    for (const id of [...born.keys()]) if (!alive.has(id)) born.delete(id);

    // Blok baru: partikelnya terbang dari awan ke puncak tumpukan.
    if (v.lastMined && v.lastMined.height !== lastMinedH) {
      if (prev && lastMinedH !== null) {
        const old = new Map(ids.map((t) => [t.id, t]));
        const topIdx = v.chain.findIndex((b) => b.height === v.lastMined!.height);
        const to = new Vector3(STACK_X, stackY(Math.max(0, topIdx)), 0);
        flights = v.lastMined.ids.map((id) => old.get(id)).filter((t): t is MempoolTxView => !!t).slice(0, 400).map((t) => ({
          from: t.kind === "lain" ? placeOf(t, new Vector3()) : t.kind === "anda" ? yourHome.clone() : childHome.clone(),
          to: to.clone().add(new Vector3((Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.3, 0)),
          t0: null,
          color: col(t.kind === "lain" ? "btc-orange" : "warning").multiplyScalar(1.8),
        }));
      }
      lastMinedH = v.lastMined.height;
    }
    if ((v.replaced?.id ?? null) !== lastReplaced) { lastReplaced = v.replaced?.id ?? null; ghostT0 = null; }
    ids = v.txs;
    drawBands(v.thresholds);
    drawStack(v);
    if (flights.length && v.lastMined) {
      const c = cubes.find((x) => x.height === v.lastMined!.height);
      if (c) { newTop = { cube: c, t0: null }; c.g.scale.setScalar(0.001); }
    }
    paintParticles(now);
    paintFlights(now);
    placeYours(now);
    ctx.invalidate();
  }

  function pose(): RoomPose {
    const portrait = ctx.portrait();
    const w = BOX.maxX - BOX.minX + 0.6, hgt = BOX.maxY - BOX.minY + 0.6;
    const dist = Math.max(10, w * (portrait ? 2.2 : 2.45), hgt * (portrait ? 3.3 : 3));
    const dir = new Vector3(-0.2, 0.12, 1).normalize().multiplyScalar(dist);
    const target = new Vector3((BOX.minX + BOX.maxX) / 2, (BOX.minY + BOX.maxY) / 2 - dist * 0.13, 0);
    return { pos: MEMPOOL_ORIGIN.clone().add(target).add(dir), target: MEMPOOL_ORIGIN.clone().add(target) };
  }

  const at = (project: (v: Vector3) => Anchor, x: number, y: number, z = 0) => project(group.localToWorld(new Vector3(x, y, z)));

  return {
    id: "lv-m3-mahir",
    group,
    pose,
    update(t) {
      lastT = t;
      paintParticles(t);
      paintFlights(t);
      placeYours(t);
    },
    anchors(project) {
      const out = new Map<string, Anchor>();
      const v = view;
      if (!v) return out;
      for (const r of [1, 10, 100]) out.set(`ax:${r}`, at(project, axisX - 0.55, rateY(r)));
      if (v.thresholds.length) out.set("band:0", at(project, CLOUD.x1 + 0.95, rateY(v.thresholds[0]))); // batas lain berdekatan (skala log): cukup di tabel Data
      if (yours.visible) out.set("anda", at(project, yours.position.x, yours.position.y + 0.42, yours.position.z));
      if (child.visible) out.set("anak", at(project, child.position.x + 0.55, child.position.y - 0.3, child.position.z));
      if (ghost.visible) out.set("ganti", at(project, ghost.position.x + 0.75, ghost.position.y + 0.05, ghost.position.z));
      const yi = v.chain.findIndex((b) => b.yours);
      if (yi >= 0) out.set("blk-anda", at(project, STACK_X + 0.95, stackY(yi)));
      if (v.chain.length) out.set("tip", at(project, STACK_X, stackY(v.chain.length - 1) + 0.6));
      return out;
    },
    pick(ray: Raycaster) {
      const hit = ray.intersectObjects([yours, child, ...cubes.map((c) => c.hit)], false)[0];
      return (hit?.object.userData.key as string | undefined) ?? null;
    },
    apply,
    dispose() {
      disposeTree(group);
    },
  };
}
