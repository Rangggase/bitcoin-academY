// Ruang Modul 3 Expert: PSBT sebagai DOKUMEN yang berpindah antar penanda tangan dan mengumpulkan tanda tangan.
//  - Stasiun (cincin): Creator + Updater di kiri, tiga penanda tangan di tengah (glif = SHA-256 kunci PUBLIK),
//    Combiner, Finalizer + Extractor, dan node regtest (heksagon) di kanan.
//  - Dokumen = lembar tipis. Tiap penanda tangan menerima SALINAN yang terbang dari induk, lalu dicap (cap bertanda
//    glif kunci publik penanda tangan). Combiner mengumpulkan semua cap pada satu dokumen; Finalizer menyegelnya
//    menjadi transaksi (tepi oranye). Siaran hanya terjadi lewat modal konfirmasi di widget; ruang ini tidak menyiarkan.
// Tidak ada kunci privat di sini: hanya hash glif dari kunci publik.
import {
  BoxGeometry, BufferGeometry, CylinderGeometry, EdgesGeometry, Float32BufferAttribute, Group, LineBasicMaterial, LineDashedMaterial, LineLoop,
  LineSegments, Mesh, MeshBasicMaterial, Raycaster, TorusGeometry, Vector3,
} from "three";
import { glyphFromHash } from "../../design/glyph";
import type { ColorToken } from "../../design/tokens";
import { type DocLayout, type DocPlace, STATIONS, type StationId, type StampState, docLayout } from "../data/docFlow";
import type { StudioView } from "../data/levelViews";
import { disposeTree } from "../engine/dispose";
import { type Anchor, type Room, type RoomContext, type RoomPose, col } from "../engine/director";

export const STUDIO_ORIGIN = new Vector3(140, 0, 80);
const BOX = { minX: -5.2, maxX: 4.6, minY: -2.9, maxY: 3.0 };
export const RING_R = 0.78;
const DOC = { w: 0.62, h: 0.82 };
const FLY = 0.9; // detik dokumen berpindah
const STAMP_GAP = 0.2;
const IDS: StationId[] = ["creator", "s1", "s2", "s3", "combiner", "final", "node"];

export interface StudioRoom extends Room { apply(v: StudioView): void }

interface DocObj {
  id: string;
  g: Group;
  paper: MeshBasicMaterial;
  edge: LineBasicMaterial;
  bars: MeshBasicMaterial;
  stamps: Group;
  sig: string;
  cur: Vector3;
  from: Vector3;
  to: Vector3;
  t0: number | null;
}

export function createStudioRoom(ctx: RoomContext): StudioRoom {
  const group = new Group();
  group.position.copy(STUDIO_ORIGIN);
  const basic = (k: ColorToken, gain = 1, extra: Partial<MeshBasicMaterial> = {}) => Object.assign(new MeshBasicMaterial({ color: col(k).multiplyScalar(gain), toneMapped: false, fog: false }), extra);
  const tint = (m: MeshBasicMaterial | LineBasicMaterial, k: ColorToken, gain = 1) => { m.color.copy(col(k)).multiplyScalar(gain); };
  const glyphLoop = (hash: string, r: number, k: ColorToken, gain = 1.3) => {
    const pts = glyphFromHash(hash).points.flatMap(([x, y]) => [((x - 50) / 50) * r, -((y - 50) / 50) * r, 0]);
    const geo = new BufferGeometry();
    geo.setAttribute("position", new Float32BufferAttribute(pts, 3));
    return new LineLoop(geo, new LineBasicMaterial({ color: col(k).multiplyScalar(gain), toneMapped: false, fog: false }));
  };

  let view: StudioView | null = null;
  let lay: DocLayout | null = null;
  let lastT = 0;

  // ---------- Stasiun ----------
  const ringGeo = new TorusGeometry(RING_R, 0.032, 8, 64);
  const hexGeo = new TorusGeometry(RING_R, 0.04, 8, 6);
  const hitGeo = new CylinderGeometry(RING_R, RING_R, 0.1, 20);
  const stations = new Map<StationId, { g: Group; mat: MeshBasicMaterial; hit: Mesh; glyph: LineLoop | null; hash: string }>();
  for (const id of IDS) {
    const p = STATIONS[id];
    const g = new Group();
    g.position.set(p.x, p.y, 0);
    const mat = basic("teal-dim", 0.8);
    const ring = new Mesh(id === "node" ? hexGeo : ringGeo, mat);
    if (id === "node") ring.rotation.z = Math.PI / 6;
    const hit = new Mesh(hitGeo, new MeshBasicMaterial({ visible: false }));
    hit.rotation.x = Math.PI / 2;
    hit.userData.key = `st:${id}`;
    g.add(ring, hit);
    group.add(g);
    stations.set(id, { g, mat, hit, glyph: null, hash: "" });
  }
  // Ikon kecil di stasiun yang bukan penanda tangan: tumpukan lembar (Creator), dua panah bertemu (Combiner),
  // segel (Finalizer), dan tiga titik jaringan (node).
  const iconMat = new LineBasicMaterial({ color: col("teal-dim"), transparent: true, opacity: 0.7, fog: false });
  const icon = (id: StationId, pts: number[][]) => {
    const p = STATIONS[id];
    const l = new LineSegments(new BufferGeometry().setFromPoints(pts.map(([x, y]) => new Vector3(p.x + x, p.y + y, -0.05))), iconMat);
    group.add(l);
  };
  icon("creator", [[-0.25, -0.3], [0.25, -0.3], [0.25, -0.3], [0.25, 0.3], [0.25, 0.3], [-0.25, 0.3], [-0.25, 0.3], [-0.25, -0.3], [-0.15, -0.4], [0.35, -0.4], [0.35, -0.4], [0.35, 0.2]]);
  icon("combiner", [[-0.35, 0.3], [0, 0], [-0.35, -0.3], [0, 0], [-0.35, 0], [0.3, 0]]);
  icon("final", [[-0.22, 0], [-0.05, -0.2], [-0.05, -0.2], [0.25, 0.22]]);
  icon("node", [[-0.3, -0.15], [0, 0.25], [0, 0.25], [0.3, -0.15], [0.3, -0.15], [-0.3, -0.15]]);

  // ---------- Jalur antar stasiun ----------
  const links = new Map<string, { l: LineSegments; mat: LineDashedMaterial }>();
  const trim = (a: { x: number; y: number }, b: { x: number; y: number }) => {
    const d = new Vector3(b.x - a.x, b.y - a.y, 0);
    const len = d.length();
    d.normalize();
    return [new Vector3(a.x, a.y, -0.02).addScaledVector(d, RING_R + 0.06), new Vector3(a.x, a.y, -0.02).addScaledVector(d, len - RING_R - 0.06)];
  };
  const linkKey = (a: StationId, b: StationId) => `${a}>${b}`;
  for (const [a, b] of [["creator", "s1"], ["creator", "s2"], ["creator", "s3"], ["s1", "combiner"], ["s2", "combiner"], ["s3", "combiner"], ["combiner", "final"], ["final", "node"]] as [StationId, StationId][]) {
    const mat = new LineDashedMaterial({ color: col("teal-dim"), dashSize: 0.12, gapSize: 0.1, transparent: true, opacity: 0.45, fog: false });
    const l = new LineSegments(new BufferGeometry().setFromPoints(trim(STATIONS[a], STATIONS[b])), mat);
    l.computeLineDistances();
    group.add(l);
    links.set(linkKey(a, b), { l, mat });
  }

  // ---------- Dokumen ----------
  const paperGeo = new BoxGeometry(DOC.w, DOC.h, 0.03);
  const edgeGeo = new EdgesGeometry(new BoxGeometry(DOC.w, DOC.h, 0.03));
  const barGeo = new BoxGeometry(1, 0.035, 0.01);
  const stampGeo = new CylinderGeometry(0.085, 0.085, 0.02, 24);
  const slotGeo = new TorusGeometry(0.085, 0.012, 6, 24);
  const docs = new Map<string, DocObj>();
  const stampToken: Record<StampState, ColorToken> = { kosong: "teal-dim", ok: "btc-orange", bad: "danger", cadangan: "teal-dim", segel: "btc-orange" };

  function makeDoc(id: string): DocObj {
    const g = new Group();
    const paper = basic("bg-deep", 1, { transparent: true, opacity: 0.92 });
    const edge = new LineBasicMaterial({ color: col("cyan-mid"), transparent: true, opacity: 1, toneMapped: false, fog: false });
    const bars = basic("cyan-mid", 0.55, { transparent: true, opacity: 0.9 });
    g.add(new Mesh(paperGeo, paper), new LineSegments(edgeGeo, edge));
    [[0.27, 0.42], [0.17, 0.32], [0.07, 0.38], [-0.03, 0.24]].forEach(([y, w]) => {
      const b = new Mesh(barGeo, bars);
      b.scale.x = w;
      b.position.set(-DOC.w / 2 + 0.08 + w / 2, y, 0.02);
      g.add(b);
    });
    const stamps = new Group();
    stamps.position.set(0, -0.24, 0.03);
    g.add(stamps);
    group.add(g);
    const o: DocObj = { id, g, paper, edge, bars, stamps, sig: "", cur: new Vector3(), from: new Vector3(), to: new Vector3(), t0: null };
    return o;
  }

  function paintDoc(o: DocObj, d: DocPlace, v: StudioView) {
    const sig = `${d.kind}|${d.dim}|${d.stamps.map((s) => `${s.n}:${s.state}`).join(",")}`;
    if (sig === o.sig) return;
    o.sig = sig;
    const fin = d.kind === "final";
    tint(o.edge, fin ? "btc-orange" : d.kind === "gabungan" ? "cyan-core" : "cyan-mid", fin ? 1.6 : 1);
    o.edge.opacity = d.dim ? 0.3 : 1;
    o.paper.opacity = d.dim ? 0.45 : 0.92;
    tint(o.bars, fin ? "btc-orange" : "cyan-mid", fin ? 0.9 : 0.55);
    o.bars.opacity = d.dim ? 0.35 : 0.9;
    o.g.scale.setScalar(fin ? 1.08 : 1);
    for (const c of [...o.stamps.children]) { o.stamps.remove(c); disposeTree(c); }
    const n = d.stamps.length;
    d.stamps.forEach((s, i) => {
      const x = (i - (n - 1) / 2) * STAMP_GAP;
      const k = stampToken[s.state];
      if (s.state === "kosong") {
        const r = new Mesh(slotGeo, basic(k, 0.9, { transparent: true, opacity: 0.8 }));
        r.position.x = x;
        o.stamps.add(r);
        return;
      }
      const disc = new Mesh(stampGeo, basic(k, s.state === "segel" ? 1.5 : s.state === "cadangan" ? 0.7 : 1.15, { transparent: true, opacity: d.dim ? 0.45 : 1 }));
      disc.rotation.x = Math.PI / 2;
      disc.position.x = x;
      o.stamps.add(disc);
      const signer = v.signers.find((q) => q.n === s.n);
      if (signer) {
        const gl = glyphLoop(signer.glyph, 0.06, "bg-void", 1);
        gl.position.set(x, 0, 0.015);
        o.stamps.add(gl);
      }
    });
  }

  function apply(v: StudioView) {
    const first = view === null;
    view = v;
    lay = docLayout(v);
    // Stasiun: aktif = cyan; glif penanda tangan di tengah cincin (tertutup dokumen saat salinan tiba).
    for (const id of IDS) {
      const s = stations.get(id)!;
      const on = lay.active.includes(id);
      const isFinal = id === "final" || id === "node";
      tint(s.mat, on ? (isFinal ? "btc-orange" : "cyan-mid") : "teal-dim", on ? 1.3 : 0.8);
      if (id.startsWith("s")) {
        const k = v.signers.find((q) => `s${q.n}` === id);
        const hash = k?.glyph ?? "";
        if (hash !== s.hash) {
          if (s.glyph) { s.g.remove(s.glyph); disposeTree(s.glyph); s.glyph = null; }
          if (hash) { s.glyph = glyphLoop(hash, 0.3, "cyan-mid", 1.1); s.glyph.position.z = -0.04; s.g.add(s.glyph); }
          s.hash = hash;
        }
      }
    }
    const nodeOn = v.mode === "node";
    stations.get("node")!.g.visible = true;
    tint(stations.get("node")!.mat, lay.active.includes("node") ? "btc-orange" : v.canReview ? "warning" : "teal-dim", lay.active.includes("node") ? 1.4 : nodeOn ? 1 : 0.5);
    for (const k of lay.links) {
      const e = links.get(linkKey(k.a, k.b))!;
      const toNode = k.b === "node";
      tint(e.mat, k.on ? (toNode || k.a === "combiner" ? "btc-orange" : "cyan-mid") : "teal-dim", k.on ? 1.3 : 0.8);
      e.mat.opacity = k.on ? 0.9 : toNode && !nodeOn ? 0.15 : 0.4;
      e.mat.dashSize = k.on ? 10 : 0.12; // garis penuh saat dilalui
      e.mat.gapSize = k.on ? 0 : 0.1;
    }
    // Dokumen: yang baru muncul terbang dari dokumen asalnya; yang hilang dibuang.
    const alive = new Set(lay.docs.map((d) => d.id));
    for (const [id, o] of docs) if (!alive.has(id)) { group.remove(o.g); disposeTree(o.g); docs.delete(id); }
    for (const d of lay.docs) {
      let o = docs.get(d.id);
      const to = new Vector3(d.x, d.y, 0.08);
      if (!o) {
        o = makeDoc(d.id);
        docs.set(d.id, o);
        const src = d.from ? docs.get(d.from) : undefined;
        const start = src ? src.cur.clone() : d.kind === "induk" ? new Vector3(STATIONS.creator.x - 1.2, STATIONS.creator.y, 0.08) : to.clone();
        o.cur.copy(first ? to : start);
        o.from.copy(o.cur);
        o.to.copy(to);
        o.t0 = null;
      } else if (!o.to.equals(to)) {
        o.from.copy(o.cur);
        o.to.copy(to);
        o.t0 = null;
      }
      paintDoc(o, d, v);
      // Urutan kedalaman: dokumen yang lebih "maju" di depan.
      o.g.renderOrder = d.kind === "final" ? 4 : d.kind === "gabungan" ? 3 : d.kind === "salinan" ? 2 : 1;
    }
    if (ctx.reduced) for (const o of docs.values()) { o.cur.copy(o.to); o.t0 = -1; }
    place(lastT);
    ctx.compile();
    ctx.invalidate();
  }

  function place(t: number) {
    for (const o of docs.values()) {
      if (o.t0 === null) o.t0 = t;
      const u = o.t0 < 0 ? 1 : Math.min(1, (t - o.t0) / FLY);
      const e = u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2;
      if (u < 1) {
        o.cur.lerpVectors(o.from, o.to, e);
        o.cur.z += Math.sin(Math.PI * u) * 0.9; // terangkat ke arah kamera saat berpindah
        o.g.rotation.z = Math.sin(Math.PI * u) * 0.25 * Math.sign(o.to.x - o.from.x || 1);
      } else { o.cur.copy(o.to); o.g.rotation.z = 0; }
      o.g.position.copy(o.cur);
    }
  }

  function pose(): RoomPose {
    const portrait = ctx.portrait();
    const w = BOX.maxX - BOX.minX + 0.6, hgt = BOX.maxY - BOX.minY + 0.6;
    const dist = Math.max(10, w * (portrait ? 2.2 : 2.45), hgt * (portrait ? 3.3 : 3));
    const dir = new Vector3(-0.2, 0.12, 1).normalize().multiplyScalar(dist);
    const target = new Vector3((BOX.minX + BOX.maxX) / 2, (BOX.minY + BOX.maxY) / 2 - dist * 0.13, 0);
    return { pos: STUDIO_ORIGIN.clone().add(target).add(dir), target: STUDIO_ORIGIN.clone().add(target) };
  }

  const at = (project: (v: Vector3) => Anchor, x: number, y: number, z = 0) => project(group.localToWorld(new Vector3(x, y, z)));

  return {
    id: "lv-m3-expert",
    group,
    pose,
    update(t) {
      lastT = t;
      place(t);
    },
    anchors(project) {
      const out = new Map<string, Anchor>();
      if (!view) return out;
      for (const id of IDS) {
        const p = STATIONS[id];
        // Label node di BAWAH heksagon (di atasnya ada Finalizer); lainnya di atas cincin.
        out.set(`st:${id}`, id === "node" ? at(project, p.x, p.y - RING_R - 0.5) : at(project, p.x, p.y + RING_R + (id.startsWith("s") ? 0.16 : 0.2)));
      }
      return out;
    },
    pick(ray: Raycaster) {
      const hit = ray.intersectObjects([...stations.values()].map((s) => s.hit), false)[0];
      return (hit?.object.userData.key as string | undefined) ?? null;
    },
    apply,
    dispose() {
      disposeTree(group);
    },
  };
}
