// Ruang Modul 1 Expert: "jaringan jujur vs penyerang" (SIMULASI, data dari three/data/attackSim + attackView).
//  - Kiri: dua kelompok penambang. Atas: jaringan jujur (lima node cyan). Bawah: penyerang (satu node merah, ukurannya
//    mengikuti porsi hashrate). Kelompok yang baru menemukan blok berkedip.
//  - Tengah: jalur blok. Jalur tengah = rantai utama; di atas = cabang jujur yang sedang bersaing; di bawah = cabang
//    penyerang. Blok RAHASIA hanya bertepi putus-putus merah dengan isi hampir transparan: belum ada node jujur yang
//    melihatnya. Blok yatim terdorong ke jalur paling luar dan memudar. Saat rilis/reorg, blok bergeser antar jalur.
//  - Double spend: titik oranye = tx-bayar (di blok jujur pertama), titik merah = tx-balik (di blok penyerang pertama);
//    oktahedron "toko" di atas tx-bayar menyala hijau saat barang dikirim, merah saat pembayaran batal.
//  - Kanan: batang perbandingan jujur vs penyerang (hashrate, peluang/porsi, rumus), dengan garis porsi adil.
import {
  BoxGeometry, BufferGeometry, EdgesGeometry, Group, IcosahedronGeometry, LineBasicMaterial, LineDashedMaterial, LineSegments, Mesh,
  MeshBasicMaterial, OctahedronGeometry, Raycaster, SphereGeometry, Vector3,
} from "three";
import type { ColorToken } from "../../design/tokens";
import type { AtkBlockView, AttackView } from "../data/levelViews";
import { COLS } from "../data/attackView";
import { disposeTree } from "../engine/dispose";
import { type Anchor, type Room, type RoomContext, type RoomPose, col } from "../engine/director";

export const ATTACK_ORIGIN = new Vector3(-70, 0, 140);
const X0 = -2.55;
const COL_W = 0.5;
const LANE_H = 0.7;
const CUBE = 0.32;
const HONEST_C = new Vector3(-4.0, 1.0, 0);
const ATK_C = new Vector3(-4.0, -1.1, 0);
const BAR_X = [2.95, 3.5, 4.05];
const BAR_W = 0.38;
const BAR_Y0 = -1.5;
const BAR_H = 2.4; // tinggi untuk 100%
const BOX = { minX: -4.7, maxX: 4.5, minY: -1.9, maxY: 2.2 };
const TONE: Record<"danger" | "orange" | "cyan", ColorToken> = { danger: "danger", orange: "btc-orange", cyan: "cyan-core" };
const OWNER_TOKEN: Record<AtkBlockView["owner"], ColorToken> = { jujur: "cyan-mid", penyerang: "danger", awal: "text-mid" };

export interface AttackRoom extends Room { apply(v: AttackView): void }

interface Cube { id: string; g: Group; fill: MeshBasicMaterial; solid: LineSegments; dashed: LineSegments; edge: LineBasicMaterial; dash: LineDashedMaterial; hit: Mesh; tx: Mesh | null; target: Vector3; lane: number; flash: number | null; b: AtkBlockView }

export const laneY = (lane: number) => lane * LANE_H;

export function createAttackRoom(ctx: RoomContext): AttackRoom {
  const group = new Group();
  group.position.copy(ATTACK_ORIGIN);
  const basic = (k: ColorToken, gain = 1, extra: Partial<MeshBasicMaterial> = {}) => Object.assign(new MeshBasicMaterial({ color: col(k).multiplyScalar(gain), toneMapped: false, fog: false }), extra);
  const line = (pts: Vector3[], k: ColorToken, opacity = 0.6) => new LineSegments(new BufferGeometry().setFromPoints(pts), new LineBasicMaterial({ color: col(k), transparent: true, opacity, fog: false }));
  const tmp = new Vector3();

  let view: AttackView | null = null;
  let lastT = 0;
  let minH = 0;

  // ---------- Kelompok penambang ----------
  const nodeGeo = new IcosahedronGeometry(0.2, 0);
  const nodeEdge = new EdgesGeometry(nodeGeo);
  const honest = new Group();
  honest.position.copy(HONEST_C);
  const honestMats: MeshBasicMaterial[] = [];
  for (let i = 0; i < 5; i++) {
    const a = Math.PI * (0.15 + (i / 4) * 0.7);
    const m = basic("cyan-mid", 0.6, { transparent: true, opacity: 0.85 });
    const mesh = new Mesh(nodeGeo, m);
    mesh.position.set(Math.cos(a) * 0.7, Math.sin(a) * 0.28 - 0.08, 0);
    mesh.add(new LineSegments(nodeEdge, new LineBasicMaterial({ color: col("cyan-core"), fog: false, toneMapped: false })));
    mesh.userData.key = "grp:jujur";
    honest.add(mesh);
    honestMats.push(m);
  }
  group.add(honest);
  const atk = new Group();
  atk.position.copy(ATK_C);
  const atkMat = basic("danger", 0.7, { transparent: true, opacity: 0.85 });
  const atkMesh = new Mesh(new IcosahedronGeometry(0.34, 0), atkMat);
  atkMesh.add(new LineSegments(new EdgesGeometry(atkMesh.geometry), new LineBasicMaterial({ color: col("danger"), fog: false, toneMapped: false })));
  atkMesh.userData.key = "grp:penyerang";
  atk.add(atkMesh);
  group.add(atk);
  let flashHonest: number | null = null, flashAtk: number | null = null;

  // ---------- Jalur blok ----------
  const lanes = new Group();
  group.add(lanes);
  const xEnd = X0 + (COLS - 1) * COL_W + 0.35;
  lanes.add(line([new Vector3(X0 - 0.35, 0, -0.3), new Vector3(xEnd, 0, -0.3)], "cyan-mid", 0.3));
  lanes.add(line([new Vector3(X0 - 0.35, laneY(1), -0.3), new Vector3(xEnd, laneY(1), -0.3)], "teal-dim", 0.25));
  lanes.add(line([new Vector3(X0 - 0.35, laneY(-1), -0.3), new Vector3(xEnd, laneY(-1), -0.3)], "danger", 0.22));
  const cubeGeo = new BoxGeometry(CUBE, CUBE, CUBE);
  const cubeEdge = new EdgesGeometry(cubeGeo);
  const txGeo = new SphereGeometry(0.07, 10, 8);
  const cubes = new Map<string, Cube>();
  const links = new LineSegments(new BufferGeometry(), new LineBasicMaterial({ color: col("teal-dim"), transparent: true, opacity: 0.8, fog: false }));
  lanes.add(links);
  const atkLinks = new LineSegments(new BufferGeometry(), new LineDashedMaterial({ color: col("danger"), transparent: true, opacity: 0.8, dashSize: 0.08, gapSize: 0.06, fog: false }));
  lanes.add(atkLinks);
  // Toko (double spend)
  const shopMat = basic("btc-orange", 1.4, { transparent: true, opacity: 0.9 });
  const shop = new Mesh(new OctahedronGeometry(0.16, 0), shopMat);
  shop.userData.key = "toko";
  shop.visible = false;
  lanes.add(shop);
  const shopPos = new Vector3();

  const target = (b: AtkBlockView, out = new Vector3()) => out.set(X0 + (b.height - minH) * COL_W, laneY(b.lane), 0);

  function styleCube(c: Cube) {
    const b = c.b;
    const secret = b.status === "rahasia", orphan = b.status === "yatim";
    c.fill.color.copy(col(OWNER_TOKEN[b.owner])).multiplyScalar(0.55);
    c.fill.opacity = secret ? 0.1 : orphan ? 0.12 : b.status === "utama" ? 0.6 : 0.42;
    c.solid.visible = !secret;
    c.dashed.visible = secret;
    c.edge.color.copy(col(orphan ? (b.owner === "penyerang" ? "danger" : "teal-dim") : b.owner === "penyerang" ? "danger" : b.status === "utama" ? "cyan-core" : "cyan-mid"));
    c.edge.opacity = orphan ? 0.55 : 1;
    if (c.tx) {
      const voided = b.tx === "tx-bayar" && view?.merchant?.voided;
      (c.tx.material as MeshBasicMaterial).color.copy(col(b.tx === "tx-balik" || voided ? "danger" : "btc-orange")).multiplyScalar(2);
      c.tx.visible = true;
    }
  }

  let dirty = true; // garis penghubung dibangun ulang hanya saat blok bergerak
  function drawBlocks(v: AttackView, now: number): boolean {
    minH = Math.max(...v.blocks.map((b) => b.height)) - COLS + 1;
    const seen = new Set<string>();
    let newHonest = false, newAtk = false, created = false;
    for (const b of v.blocks) {
      seen.add(b.id);
      let c = cubes.get(b.id);
      if (!c) {
        const g = new Group();
        const fill = basic(OWNER_TOKEN[b.owner], 0.55, { transparent: true, opacity: 0.5 });
        const edge = new LineBasicMaterial({ color: col("cyan-core"), fog: false, toneMapped: false, transparent: true });
        const dash = new LineDashedMaterial({ color: col("danger").multiplyScalar(1.6), dashSize: 0.06, gapSize: 0.05, fog: false, toneMapped: false });
        const hit = new Mesh(cubeGeo, fill);
        hit.userData.key = `blk:${b.id}`;
        const solid = new LineSegments(cubeEdge, edge);
        const dashed = new LineSegments(cubeEdge, dash);
        dashed.computeLineDistances();
        g.add(hit, solid, dashed);
        let tx: Mesh | null = null;
        if (b.tx) { tx = new Mesh(txGeo, basic("btc-orange", 2)); tx.position.set(0, CUBE / 2 + 0.1, 0); g.add(tx); }
        // Blok baru terbang dari kelompok penemunya.
        if (view && b.owner !== "awal") { g.position.copy(b.owner === "jujur" ? HONEST_C : ATK_C); if (b.owner === "jujur") newHonest = true; else newAtk = true; }
        else target(b, g.position);
        lanes.add(g);
        c = { id: b.id, g, fill, solid, dashed, edge, dash, hit, tx, target: new Vector3(), lane: b.lane, flash: null, b };
        cubes.set(b.id, c);
        created = true;
      }
      target(b, c.target);
      if (c.lane !== b.lane && view) c.flash = now;
      c.lane = b.lane;
      c.b = b;
      styleCube(c);
    }
    for (const [id, c] of cubes) if (!seen.has(id)) { lanes.remove(c.g); c.fill.dispose(); c.edge.dispose(); c.dash.dispose(); if (c.tx) (c.tx.material as MeshBasicMaterial).dispose(); cubes.delete(id); }
    if (newHonest) flashHonest = now;
    if (newAtk) flashAtk = now;
    dirty = true;
    return created;
  }

  // ---------- Batang perbandingan ----------
  const bars = new Group();
  group.add(bars);
  const barMeshes = BAR_X.map((x) => {
    const m = new Mesh(new BoxGeometry(BAR_W, 1, 0.16), basic("danger", 0.6, { transparent: true, opacity: 0.7 }));
    m.position.set(x, BAR_Y0, 0);
    bars.add(m);
    return m;
  });
  bars.add(line([new Vector3(BAR_X[0] - 0.35, BAR_Y0, 0), new Vector3(BAR_X[2] + 0.35, BAR_Y0, 0), new Vector3(BAR_X[0] - 0.35, BAR_Y0, 0), new Vector3(BAR_X[0] - 0.35, BAR_Y0 + BAR_H, 0)], "teal-dim", 0.8));
  bars.add(line([new Vector3(BAR_X[0] - 0.42, BAR_Y0 + BAR_H, 0), new Vector3(BAR_X[0] - 0.28, BAR_Y0 + BAR_H, 0), new Vector3(BAR_X[0] - 0.42, BAR_Y0 + BAR_H / 2, 0), new Vector3(BAR_X[0] - 0.28, BAR_Y0 + BAR_H / 2, 0)], "teal-dim", 0.8));
  const fair = line([new Vector3(BAR_X[0] - 0.3, 0, 0.1), new Vector3(BAR_X[2] + 0.3, 0, 0.1)], "success", 0.9);
  bars.add(fair);
  const barTarget = [0, 0, 0];
  const barCur = [0, 0, 0];
  function drawBars(v: AttackView) {
    v.bars.forEach((b, i) => {
      const m = barMeshes[i];
      (m.material as MeshBasicMaterial).color.copy(col(TONE[b.tone])).multiplyScalar(0.6);
      m.userData.key = `bar:${b.key}`;
      barTarget[i] = Math.max(0.005, (b.pct / 100) * BAR_H);
    });
    barMeshes.forEach((m, i) => { m.visible = i < v.bars.length; });
    fair.visible = v.fairPct !== null;
    if (v.fairPct !== null) fair.position.y = BAR_Y0 + (v.fairPct / 100) * BAR_H;
  }
  function paintBars(k: number) {
    barMeshes.forEach((m, i) => {
      barCur[i] += (barTarget[i] - barCur[i]) * k;
      m.scale.y = Math.max(0.005, barCur[i]);
      m.position.y = BAR_Y0 + m.scale.y / 2;
    });
  }

  function paintBlocks(time: number, dt: number) {
    const k = ctx.reduced ? 1 : 1 - Math.exp(-dt * 7);
    const main: Vector3[] = [], atkPts: Vector3[] = [];
    const byLaneH = new Map<string, Cube>();
    for (const c of cubes.values()) byLaneH.set(`${c.lane}:${c.b.height}`, c);
    let moving = dirty;
    dirty = false;
    for (const c of cubes.values()) {
      if (c.g.position.distanceToSquared(c.target) > 1e-8) { c.g.position.lerp(c.target, k); moving = true; }
      if (c.flash !== null) moving = true;
      if (c.flash !== null) {
        const f = ctx.reduced ? 1 : Math.min(1, (time - c.flash) / 1.2);
        c.g.scale.setScalar(1 + 0.4 * Math.sin(Math.PI * f));
        if (f >= 1) { c.flash = null; c.g.scale.setScalar(1); }
      }
      // Induk: tinggi sebelumnya di jalur yang sama, atau di rantai utama.
      const p = byLaneH.get(`${c.lane}:${c.b.height - 1}`) ?? byLaneH.get(`0:${c.b.height - 1}`);
      if (p) {
        const pts = c.b.status === "rahasia" ? atkPts : main;
        pts.push(p.g.position.clone().add(tmp.set(CUBE / 2, 0, 0)), c.g.position.clone().add(tmp.set(-CUBE / 2, 0, 0)));
      }
    }
    if (moving) {
      links.geometry.dispose();
      links.geometry = new BufferGeometry().setFromPoints(main);
      atkLinks.geometry.dispose();
      atkLinks.geometry = new BufferGeometry().setFromPoints(atkPts);
      atkLinks.computeLineDistances();
    }
    // Toko di atas blok tx-bayar
    const m = view?.merchant;
    const pay = m?.block ? cubes.get(m.block) : undefined;
    shop.visible = !!pay;
    if (pay && m) {
      shopPos.copy(pay.g.position).add(tmp.set(0, CUBE / 2 + 0.42, 0));
      shop.position.copy(shopPos);
      shopMat.color.copy(col(m.voided ? "danger" : m.delivered ? "success" : "btc-orange")).multiplyScalar(1.4);
      if (!ctx.reduced) shop.rotation.y = time * 0.8;
    }
    // Kedip kelompok penambang yang baru menemukan blok.
    const pulse = (t0: number | null) => (t0 === null || ctx.reduced ? 0 : Math.max(0, 1 - (time - t0) / 0.8));
    const ph = pulse(flashHonest), pa = pulse(flashAtk);
    honestMats.forEach((mm) => mm.color.copy(col("cyan-mid")).multiplyScalar(0.6 + ph * 1.4));
    atkMat.color.copy(col("danger")).multiplyScalar(0.7 + pa * 1.4);
    if (!ctx.reduced) atkMesh.rotation.set(time * 0.3, time * 0.45, 0);
  }

  function apply(v: AttackView) {
    const first = view === null;
    const scenarioChanged = view !== null && view.scenario !== v.scenario;
    if (scenarioChanged) { for (const c of cubes.values()) { lanes.remove(c.g); c.fill.dispose(); c.edge.dispose(); c.dash.dispose(); } cubes.clear(); view = null; }
    const now = lastT;
    const created = drawBlocks(v, now);
    view = v;
    // Ukuran node penyerang mengikuti porsi hashrate (luas ∝ porsi).
    atk.scale.setScalar(0.55 + Math.sqrt(v.share) * 1.1);
    drawBars(v);
    for (const c of cubes.values()) styleCube(c);
    if (ctx.reduced || first) { paintBlocks(now, 1); paintBars(1); }
    if (first) for (const c of cubes.values()) c.g.position.copy(c.target);
    // Shader baru (mis. tepi putus-putus blok rahasia) dikompilasi di latar, bukan saat frame pertama yang memakainya.
    if (created) ctx.compile();
    ctx.invalidate();
  }

  function pose(): RoomPose {
    const portrait = ctx.portrait();
    const w = BOX.maxX - BOX.minX + 0.6, hgt = BOX.maxY - BOX.minY + 0.6;
    const dist = Math.max(10, w * (portrait ? 2.2 : 2.45), hgt * (portrait ? 3.3 : 3));
    const dir = new Vector3(-0.1, 0.08, 1).normalize().multiplyScalar(dist);
    const tgt = new Vector3((BOX.minX + BOX.maxX) / 2, (BOX.minY + BOX.maxY) / 2 - dist * 0.13, 0);
    return { pos: ATTACK_ORIGIN.clone().add(tgt).add(dir), target: ATTACK_ORIGIN.clone().add(tgt) };
  }

  const at = (project: (v: Vector3) => Anchor, p: Vector3) => project(group.localToWorld(p.clone()));
  let prevT = 0;

  return {
    id: "lv-m1-expert",
    group,
    pose,
    update(t) {
      const dt = Math.min(0.1, Math.max(0, t - prevT));
      prevT = t;
      lastT = t;
      paintBlocks(t, dt);
      paintBars(1 - Math.exp(-dt * 6));
    },
    anchors(project) {
      const out = new Map<string, Anchor>();
      const v = view;
      if (!v) return out;
      out.set("grp:jujur", at(project, new Vector3(HONEST_C.x, HONEST_C.y + 0.62, 0.1)));
      out.set("grp:penyerang", at(project, new Vector3(ATK_C.x, ATK_C.y - 0.72, 0.1)));
      // Ujung tiap jalur yang terisi.
      const tip = new Map<number, Cube>();
      for (const c of cubes.values()) { const cur = tip.get(c.lane); if (!cur || c.b.height > cur.b.height) tip.set(c.lane, c); }
      // Label berada DI ATAS titik anchor (alas label = anchor): label untuk jalur bawah diberi jarak setinggi label.
      const below: Record<number, number> = { [-1]: -0.66, [-2]: -0.3 };
      for (const [lane, c] of tip) if (lane !== 0) out.set(`tip:${lane}`, at(project, c.g.position.clone().add(new Vector3(0.05, below[lane] ?? 0.28, 0.1))));
      // Rantai utama: di bawah blok utama paling kiri (cabang selalu di kanan, jadi tempat itu kosong).
      let first: Cube | null = null;
      for (const c of cubes.values()) if (c.lane === 0 && (!first || c.b.height < first.b.height)) first = c;
      if (first) out.set("tip:0", at(project, first.g.position.clone().add(new Vector3(0.3, -0.62, 0.1))));
      if (shop.visible) out.set("toko", at(project, shop.position.clone().add(new Vector3(0, 0.3, 0.1))));
      // Nilai batang ditumpuk di atas area batang (urutan sama dengan batang kiri → kanan, dari atas).
      v.bars.forEach((b, i) => out.set(`val:${b.key}`, at(project, new Vector3(BAR_X[1], BAR_Y0 + BAR_H + 0.3 + (v.bars.length - 1 - i) * 0.58, 0.1))));
      return out;
    },
    pick(ray: Raycaster) {
      const objs = [...honest.children, atkMesh, ...[...cubes.values()].map((c) => c.hit), ...barMeshes.filter((m) => m.visible), ...(shop.visible ? [shop] : [])];
      const hit = ray.intersectObjects(objs, false)[0];
      return (hit?.object.userData.key as string | undefined) ?? null;
    },
    apply,
    dispose() {
      disposeTree(group);
    },
  };
}
