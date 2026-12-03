// Ruang Modul 1 Mahir: konsensus dan jaringan (SIMULASI skala kecil, data dari three/data/netSim).
//  Mode "jaringan":
//   - Enam node di cincin (Penambang A dan B berseberangan, Node Anda dekat A). Garis = sambungan peer.
//   - Mempool tiap node = awan partikel kecil di sisi luar node; transaksi yang kembali karena reorg menyala oranye.
//   - Pesan blok = kubus kecil yang berjalan di sambungan; lamanya sama dengan jeda propagasi.
//   - Kanan: pohon blok. Jalur tengah = rantai aktif Node Anda; cabang kalah (stale) di jalur atas/bawah, bertepi merah.
//     Saat reorg, kubus bergeser antar jalur dan transaksinya terbang kembali ke mempool Node Anda.
//  Mode "halving": garis waktu era subsidi (aturan konsensus nyata), dilihat lurus dari depan agar tinggi batang
//  tidak terdistorsi perspektif. Batang = subsidi per blok; garis = pasokan kumulatif; penanda = tinggi pilihan.
import {
  BoxGeometry, BufferGeometry, Color, EdgesGeometry, Group, IcosahedronGeometry, InstancedMesh, LineBasicMaterial, LineSegments, Matrix4, Mesh,
  MeshBasicMaterial, Quaternion, Raycaster, SphereGeometry, TorusGeometry, Vector3,
} from "three";
import type { ColorToken } from "../../design/tokens";
import type { NetBlockView, NetView } from "../data/levelViews";
import { disposeTree } from "../engine/dispose";
import { type Anchor, type Room, type RoomContext, type RoomPose, col } from "../engine/director";

export const NET_ORIGIN = new Vector3(70, 0, 140);
const RING_C = new Vector3(-3.1, 0.1, 0);
const RING_R = 2.0;
const TREE_X0 = 0.9;
const COL_W = 0.62;
const LANE_H = 0.78;
const CUBE = 0.4;
const NET_BOX = { minX: -5.9, maxX: 5.6, minY: -2.9, maxY: 2.9 };
// Halving: era e menempati x ∈ [HX0 + e·HW, HX0 + (e+1)·HW]; batang subsidi dan garis pasokan berbagi sumbu x (tinggi blok).
const HX0 = -5, HW = 1, HY0 = -1.9, HBAR = 3.4, HSUP = 3.8;
const HALV_BOX = { minX: -5.8, maxX: 5.8, minY: -2.7, maxY: 2.4 };
export const heightX = (h: number) => HX0 + (h / 210_000) * HW;
export const barH = (btc: number) => (btc / 50) * HBAR;
export const supY = (pct: number) => HY0 + (pct / 100) * HSUP;

const MINER_TOKEN: Record<string, ColorToken> = { A: "cyan-core", B: "warning", genesis: "text-mid" };
const MAX_DOTS = 6 * 24;

export interface NetworkRoom extends Room { apply(v: NetView): void }

interface Cube { id: string; g: Group; fill: MeshBasicMaterial; edge: LineBasicMaterial; hit: Mesh; target: Vector3; flash: number | null; b: NetBlockView }
interface Flight { from: Vector3; to: Vector3; t0: number | null }

export function nodePos(i: number, out = new Vector3()): Vector3 {
  const a = Math.PI / 2 - (i * Math.PI * 2) / 6;
  return out.set(RING_C.x + Math.cos(a) * RING_R, RING_C.y + Math.sin(a) * RING_R, 0);
}
/** Posisi deterministik partikel mempool ke-k untuk node ke-i: awan di sisi luar node, menjauhi pusat cincin. */
function dotPos(i: number, id: string, out: Vector3): Vector3 {
  let h = 2166136261;
  for (let c = 0; c < id.length; c++) h = Math.imul(h ^ id.charCodeAt(c), 16777619);
  const u = ((h >>> 0) % 997) / 997, w = (((h >>> 0) / 997) % 991) / 991, z = (((h >>> 0) / 988027) % 983) / 983;
  const a = Math.PI / 2 - (i * Math.PI * 2) / 6 + (u - 0.5) * 1.3;
  const r = RING_R + 0.42 + w * 0.42;
  return out.set(RING_C.x + Math.cos(a) * r, RING_C.y + Math.sin(a) * r, (z - 0.5) * 0.5);
}

export function createNetworkRoom(ctx: RoomContext): NetworkRoom {
  const group = new Group();
  group.position.copy(NET_ORIGIN);
  const basic = (k: ColorToken, gain = 1, extra: Partial<MeshBasicMaterial> = {}) => Object.assign(new MeshBasicMaterial({ color: col(k).multiplyScalar(gain), toneMapped: false, fog: false }), extra);
  const line = (pts: Vector3[], k: ColorToken, opacity = 0.6) => new LineSegments(new BufferGeometry().setFromPoints(pts), new LineBasicMaterial({ color: col(k), transparent: true, opacity, fog: false }));
  const m4 = new Matrix4(), q = new Quaternion(), sc = new Vector3(), pos = new Vector3(), tmp = new Vector3(), cTmp = new Color();

  let view: NetView | null = null;
  let lastT = 0;
  let appliedAt = 0;

  // =================== Mode jaringan ===================
  const net = new Group();
  group.add(net);
  // Sambungan peer
  const linkPts: Vector3[] = [];
  for (let i = 0; i < 6; i++) linkPts.push(nodePos(i), nodePos((i + 1) % 6));
  net.add(line(linkPts, "teal-dim", 0.7));
  // Node
  const nodeGeo = new IcosahedronGeometry(0.26, 0);
  const nodeEdge = new EdgesGeometry(nodeGeo);
  const nodeMeshes: { mesh: Mesh; mat: MeshBasicMaterial; edge: LineBasicMaterial; ring: Mesh | null }[] = [];
  for (let i = 0; i < 6; i++) {
    const mat = basic("teal-dim", 0.6, { transparent: true, opacity: 0.8 });
    const mesh = new Mesh(nodeGeo, mat);
    nodePos(i, mesh.position);
    const edge = new LineBasicMaterial({ color: col("cyan-mid"), fog: false, toneMapped: false });
    mesh.add(new LineSegments(nodeEdge, edge));
    let ring: Mesh | null = null;
    if (i === 0 || i === 3 || i === 1) {
      // Penambang: cincin berwarna penambang. Node Anda: cincin oranye.
      ring = new Mesh(new TorusGeometry(0.4, 0.022, 6, 36), basic(i === 1 ? "btc-orange" : i === 0 ? "cyan-core" : "warning", 1.3));
      mesh.add(ring);
    }
    net.add(mesh);
    nodeMeshes.push({ mesh, mat, edge, ring });
  }
  // Mempool: partikel
  const dots = new InstancedMesh(new SphereGeometry(0.045, 6, 5), new MeshBasicMaterial({ toneMapped: false, fog: false }), MAX_DOTS);
  dots.count = 0;
  dots.frustumCulled = false;
  net.add(dots);
  // Pesan blok di sambungan
  const msgs = new InstancedMesh(new BoxGeometry(0.13, 0.13, 0.13), new MeshBasicMaterial({ toneMapped: false, fog: false }), 64);
  msgs.count = 0;
  msgs.frustumCulled = false;
  net.add(msgs);
  // Pohon blok
  const tree = new Group();
  net.add(tree);
  const cubeGeo = new BoxGeometry(CUBE, CUBE, CUBE);
  const cubeEdge = new EdgesGeometry(cubeGeo);
  let cubes = new Map<string, Cube>();
  const treeLinks = new LineSegments(new BufferGeometry(), new LineBasicMaterial({ color: col("teal-dim"), transparent: true, opacity: 0.8, fog: false }));
  tree.add(treeLinks);
  const laneLine = line([new Vector3(TREE_X0 - 0.4, 0, -0.3), new Vector3(TREE_X0 + COL_W * 7 + 0.4, 0, -0.3)], "cyan-mid", 0.25);
  tree.add(laneLine);
  // Transaksi yang kembali ke mempool saat reorg
  const flyMesh = new InstancedMesh(new SphereGeometry(0.06, 6, 5), basic("btc-orange", 2), 64);
  flyMesh.count = 0;
  flyMesh.frustumCulled = false;
  net.add(flyMesh);
  let flights: Flight[] = [];
  const andaRing = new Mesh(new TorusGeometry(0.5, 0.03, 6, 40), basic("danger", 1.6, { transparent: true, opacity: 0 }));
  nodePos(1, andaRing.position);
  net.add(andaRing);
  let reorgT0: number | null = null;
  let lastReorgKey: string | null = null;

  let minH = 0;
  const blockTarget = (b: NetBlockView, out = new Vector3()) => out.set(TREE_X0 + (b.height - minH) * COL_W, b.lane * LANE_H, 0);

  function drawTree(v: NetView, now: number) {
    minH = v.blocks.length ? Math.min(...v.blocks.map((b) => b.height)) : 0;
    const seen = new Set<string>();
    for (const b of v.blocks) {
      seen.add(b.id);
      let c = cubes.get(b.id);
      const target = blockTarget(b);
      if (!c) {
        const g = new Group();
        const fill = basic(MINER_TOKEN[b.miner], 0.5, { transparent: true, opacity: 0.5 });
        const edge = new LineBasicMaterial({ color: col("cyan-core"), fog: false, toneMapped: false, transparent: true });
        const hit = new Mesh(cubeGeo, fill);
        hit.userData.key = `blk:${b.id}`;
        g.add(hit, new LineSegments(cubeEdge, edge));
        // Blok baru muncul dari node penambangnya.
        if (view && b.miner !== "genesis") g.position.copy(nodePos(b.miner === "A" ? 0 : 3));
        else g.position.copy(target);
        if (!view) g.position.copy(target);
        tree.add(g);
        c = { id: b.id, g, fill, edge, hit, target, flash: null, b };
        cubes.set(b.id, c);
      }
      c.target.copy(target);
      c.b = b;
      // aktif: terang bertepi cyan; stale: pudar bertepi merah; belum sampai ke Node Anda: pudar bertepi cyan redup.
      const stale = b.status === "stale", pending = b.status === "belum-sampai";
      c.fill.opacity = stale ? 0.16 : pending ? 0.22 : 0.55;
      c.edge.color.copy(col(stale ? "danger" : pending ? "teal-dim" : "cyan-core")).multiplyScalar(stale || pending ? 1 : 1.2);
      c.edge.opacity = stale ? 0.85 : pending ? 0.9 : 1;
    }
    for (const [id, c] of cubes) if (!seen.has(id)) { tree.remove(c.g); c.fill.dispose(); c.edge.dispose(); cubes.delete(id); }
    if (v.reorg && v.reorg.key !== lastReorgKey) {
      if (lastReorgKey !== null || view) {
        reorgT0 = null;
        for (const id of v.reorg.disconnected) { const c = cubes.get(id); if (c) c.flash = now; }
        const from = v.reorg.disconnected.map((id) => cubes.get(id)?.g.position.clone()).filter((p): p is Vector3 => !!p);
        const to = nodePos(1);
        flights = from.length ? v.reorg.returned.slice(0, 64).map((_, k) => ({ from: from[k % from.length].clone(), to: to.clone().add(new Vector3((k % 5) * 0.08 - 0.16, 0.35, 0)), t0: null })) : [];
      }
      lastReorgKey = v.reorg.key;
    }
  }

  function paintTree(time: number, dt: number) {
    const k = ctx.reduced ? 1 : 1 - Math.exp(-dt * 7);
    const pts: Vector3[] = [];
    for (const c of cubes.values()) {
      c.g.position.lerp(c.target, k);
      if (c.flash !== null) {
        const f = ctx.reduced ? 1 : Math.min(1, (time - c.flash) / 1.4);
        c.g.scale.setScalar(1 + 0.35 * Math.sin(Math.PI * f));
        if (f >= 1) { c.flash = null; c.g.scale.setScalar(1); }
      }
      const p = c.b.parent ? cubes.get(c.b.parent) : null;
      if (p) pts.push(p.g.position.clone().add(tmp.set(CUBE / 2, 0, 0)), c.g.position.clone().add(tmp.set(-CUBE / 2, 0, 0)));
    }
    treeLinks.geometry.dispose();
    treeLinks.geometry = new BufferGeometry().setFromPoints(pts);
    // Cincin bahaya di Node Anda saat reorg
    if (lastReorgKey !== null && flights.length) {
      if (reorgT0 === null) reorgT0 = time;
    }
    if (reorgT0 !== null) {
      const f = ctx.reduced ? 1 : Math.min(1, (time - reorgT0) / 1.6);
      (andaRing.material as MeshBasicMaterial).opacity = 0.9 * (1 - f);
      andaRing.scale.setScalar(1 + f * 0.8);
      if (f >= 1) reorgT0 = null;
    } else (andaRing.material as MeshBasicMaterial).opacity = 0;
  }

  function paintFlights(time: number) {
    let n = 0, alive = 0;
    for (const f of flights) {
      if (f.t0 === null) f.t0 = time;
      const k = ctx.reduced ? 1 : Math.min(1, (time - f.t0) / 1.3);
      if (k >= 1) continue;
      alive++;
      const e = k * k * (3 - 2 * k);
      pos.lerpVectors(f.from, f.to, e);
      pos.y += Math.sin(Math.PI * e) * 0.9;
      flyMesh.setMatrixAt(n++, m4.compose(pos, q, sc.setScalar(1)));
    }
    flyMesh.count = n;
    flyMesh.instanceMatrix.needsUpdate = true;
    if (!alive) flights = [];
  }

  function paintNodes() {
    const v = view;
    if (!v) return;
    let n = 0;
    const returned = new Set(v.reorg?.returned ?? []);
    v.nodes.forEach((nd, i) => {
      const m = nodeMeshes[i];
      m.edge.color.copy(col(nd.splitSide ? "danger" : "cyan-mid"));
      m.mat.color.copy(col(nd.splitSide ? "danger" : "teal-dim")).multiplyScalar(nd.splitSide ? 0.6 : 0.7);
      for (const id of nd.mempool) {
        if (n >= MAX_DOTS) break;
        dotPos(i, id, pos);
        dots.setMatrixAt(n, m4.compose(pos, q, sc.setScalar(1)));
        dots.setColorAt(n, cTmp.copy(col(nd.id === "anda" && returned.has(id) ? "btc-orange" : "cyan-mid")).multiplyScalar(nd.id === "anda" && returned.has(id) ? 2 : 0.9));
        n++;
      }
    });
    // Posisi partikel hanya bergantung pada data: unggah ulang ke GPU hanya saat tampilan berubah (bukan tiap frame).
    // Mengunggah buffer instanced tiap frame memicu jeda ±0,8 detik di proses GPU (ANGLE/D3D11) saat berpindah tampilan.
    dots.count = n;
    dots.instanceMatrix.needsUpdate = true;
    if (dots.instanceColor) dots.instanceColor.needsUpdate = true;
  }
  function spinRings(time: number) {
    nodeMeshes.forEach((m, i) => { if (m.ring) m.ring.rotation.set(Math.sin(time * 0.7 + i) * 0.4, time * 0.5, 0); });
  }

  const idx: Record<string, number> = { A: 0, anda: 1, n1: 2, B: 3, n2: 4, n3: 5 };
  function paintMsgs(now: number) {
    const v = view;
    if (!v) return;
    const frac = ctx.reduced ? 1 : Math.min(1, Math.max(0, (now - appliedAt) / (v.stepMs / 1000)));
    let n = 0;
    for (const w of v.waves) {
      if (n >= 64) break;
      const span = Math.max(1, w.at - w.sent);
      const k = Math.min(1, Math.max(0, (v.tick - w.sent + frac) / span));
      pos.lerpVectors(nodePos(idx[w.from]), nodePos(idx[w.to], tmp), k);
      msgs.setMatrixAt(n, m4.compose(pos, q, sc.setScalar(1)));
      msgs.setColorAt(n, cTmp.copy(col(MINER_TOKEN[w.miner])).multiplyScalar(1.8));
      n++;
    }
    msgs.count = n;
    msgs.instanceMatrix.needsUpdate = true;
    if (msgs.instanceColor) msgs.instanceColor.needsUpdate = true;
  }

  // =================== Mode halving ===================
  const halv = new Group();
  group.add(halv);
  let halvKey = "";
  const marker = new Group();
  const markerLine = line([new Vector3(0, HY0, 0.02), new Vector3(0, HY0 + HSUP + 0.1, 0.02)], "btc-orange", 1);
  const markerDot = new Mesh(new SphereGeometry(0.09, 10, 8), basic("btc-orange", 2));
  marker.add(markerLine, markerDot);
  function drawHalving(v: NetView) {
    const key = v.halving.eras.map((e) => e.subsidyBtc).join(",");
    if (key !== halvKey) {
      halvKey = key;
      disposeTree(halv);
      halv.clear();
      const eras = v.halving.eras;
      const axis = [new Vector3(HX0, HY0, 0), new Vector3(HX0 + eras.length * HW, HY0, 0), new Vector3(HX0, HY0, 0), new Vector3(HX0, HY0 + HSUP, 0)];
      for (let e = 0; e <= eras.length; e++) axis.push(new Vector3(HX0 + e * HW, HY0 - 0.08, 0), new Vector3(HX0 + e * HW, HY0 + 0.08, 0));
      halv.add(line(axis, "teal-dim", 0.9));
      eras.forEach((e) => {
        const hgt = Math.max(0.004, barH(e.subsidyBtc));
        const bar = new Mesh(new BoxGeometry(HW * 0.78, hgt, 0.18), basic(e.era === 0 ? "cyan-core" : "cyan-mid", 0.55, { transparent: true, opacity: 0.6 }));
        bar.position.set(HX0 + (e.era + 0.5) * HW, HY0 + hgt / 2, 0);
        bar.userData.key = `era:${e.era}`;
        halv.add(bar);
      });
      // Pasokan kumulatif: naik linear di tiap era (subsidi tetap dalam era), dari 0% di blok 0.
      const sup: Vector3[] = [];
      let prev = new Vector3(HX0, supY(0), 0.05);
      eras.forEach((e) => { const p = new Vector3(HX0 + (e.era + 1) * HW, supY(e.cumulativePct), 0.05); sup.push(prev, p); prev = p; });
      halv.add(line(sup, "success", 0.95));
      halv.add(line([new Vector3(HX0, supY(100), 0.05), new Vector3(HX0 + eras.length * HW, supY(100), 0.05)], "success", 0.3));
      halv.add(marker);
    }
    marker.position.set(heightX(v.halving.height), 0, 0);
    const era = v.halving.eras[Math.min(v.halving.eras.length - 1, Math.floor(v.halving.height / 210_000))];
    markerDot.position.set(0, HY0 + (era && v.halving.height < v.halving.eras.length * 210_000 ? barH(era.subsidyBtc) : 0) + 0.12, 0.05);
  }

  let mode: NetView["mode"] | null = null;
  function apply(v: NetView) {
    const now = lastT;
    const modeChanged = mode !== v.mode;
    mode = v.mode;
    net.visible = v.mode === "jaringan";
    halv.visible = v.mode === "halving";
    if (v.mode === "jaringan") drawTree(v, now);
    else drawHalving(v);
    view = v;
    appliedAt = now;
    paintNodes();
    paintMsgs(now);
    if (ctx.reduced) { paintTree(now, 1); paintFlights(now); }
    if (modeChanged) ctx.retarget?.("lv-m1-mahir");
    ctx.invalidate();
  }

  function pose(): RoomPose {
    const portrait = ctx.portrait();
    const b = mode === "halving" ? HALV_BOX : NET_BOX;
    const w = b.maxX - b.minX + 0.6, hgt = b.maxY - b.minY + 0.6;
    // Faktor jarak sama dengan ruang level lain (kolom Visual sempit; panel kendali menutupi bagian bawah).
    const dist = Math.max(10, w * (portrait ? 2.2 : 2.45), hgt * (portrait ? 3.3 : 3));
    // Halving: lurus dari depan (tanpa sudut) supaya tinggi batang dan garis bisa dibandingkan apa adanya.
    const dir = (mode === "halving" ? new Vector3(0, 0, 1) : new Vector3(-0.12, 0.1, 1).normalize()).multiplyScalar(dist);
    // Titik bidik digeser turun: gambar naik ke ruang di atas panel kendali (pola yang sama dengan ruang mempool).
    const target = new Vector3((b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2 - dist * 0.13, 0);
    return { pos: NET_ORIGIN.clone().add(target).add(dir), target: NET_ORIGIN.clone().add(target) };
  }

  const at = (project: (v: Vector3) => Anchor, x: number, y: number, z = 0) => project(group.localToWorld(new Vector3(x, y, z)));
  let prevT = 0;

  return {
    id: "lv-m1-mahir",
    group,
    pose,
    update(t) {
      const dt = Math.min(0.1, Math.max(0, t - prevT));
      prevT = t;
      lastT = t;
      if (mode !== "jaringan") return;
      spinRings(t);
      paintMsgs(t);
      paintTree(t, dt);
      paintFlights(t);
    },
    anchors(project) {
      const out = new Map<string, Anchor>();
      const v = view;
      if (!v) return out;
      if (v.mode === "jaringan") {
        v.nodes.forEach((nd, i) => {
          const p = nodePos(i);
          const below = p.y < RING_C.y - 0.5;
          out.set(`node:${nd.id}`, at(project, p.x, p.y + (below ? -0.5 : 0.52), 0.1));
        });
        // Label di ujung tiap cabang (blok tertinggi per jalur).
        const top = new Map<number, NetBlockView>();
        for (const b of v.blocks) { const cur = top.get(b.lane); if (!cur || b.height > cur.height) top.set(b.lane, b); }
        for (const b of top.values()) {
          const c = cubes.get(b.id);
          if (c) out.set(`blk:${b.id}`, at(project, c.g.position.x + 0.05, c.g.position.y + 0.42, 0.1));
        }
        if (reorgT0 !== null || flights.length) out.set("reorg", at(project, nodePos(1).x + 0.95, nodePos(1).y + 0.2, 0.1));
      } else {
        v.halving.eras.slice(0, 6).forEach((e) => out.set(`era:${e.era}`, at(project, HX0 + (e.era + 0.5) * HW, HY0 + barH(e.subsidyBtc) + 0.28, 0.1)));
        out.set("sup", at(project, HX0 + v.halving.eras.length * HW - 0.6, supY(100) + 0.25, 0.1));
        out.set("mark", at(project, heightX(v.halving.height), HY0 + HSUP + 0.35, 0.1));
        out.set("axis", at(project, HX0 + v.halving.eras.length * HW / 2, HY0 - 0.42, 0.1));
      }
      return out;
    },
    pick(ray: Raycaster) {
      const objs = mode === "halving" ? halv.children.filter((o) => o.userData.key) : [...nodeMeshes.map((m) => m.mesh), ...[...cubes.values()].map((c) => c.hit)];
      const hit = ray.intersectObjects(objs, false)[0];
      if (!hit) return null;
      const i = nodeMeshes.findIndex((m) => m.mesh === hit.object);
      if (i >= 0) return `node:${["A", "anda", "n1", "B", "n2", "n3"][i]}`;
      return (hit.object.userData.key as string | undefined) ?? null;
    },
    apply,
    dispose() {
      disposeTree(group);
    },
  };
}
