// Ruang Modul 2 Menengah: pohon derivasi BIP32 yang TUMBUH dari m ke alamat. Jalur terpilih (mis. BIP84) menyala;
// cabang lain tampil sebagai tunas redup. Derivasi hardened (purpose', coin', account') diberi cincin dan garis ganda;
// garis putus "batas xpub" di bawah tingkat akun menandai bagian yang bisa diturunkan dari kunci PUBLIK saja.
// Daun = alamat, dengan glif dari SHA-256 kunci publiknya. Tidak ada kunci privat yang masuk ke canvas.
import { BoxGeometry, BufferAttribute, BufferGeometry, Group, LineBasicMaterial, LineDashedMaterial, LineLoop, LineSegments, Mesh, MeshBasicMaterial, Raycaster, TorusGeometry, Vector3 } from "three";
import { glyphFromHash } from "../../design/glyph";
import { type HdNode, hdLayout } from "../data/hdTree";
import type { HdView } from "../data/levelViews";
import { disposeTree } from "../engine/dispose";
import { type Anchor, type Room, type RoomContext, type RoomPose, col } from "../engine/director";

export const HD_ORIGIN = new Vector3(-70, 0, 60);

export interface HdRoom extends Room { apply(v: HdView): void }

interface Live { node: HdNode; g: Group; mat: MeshBasicMaterial; grow: number; from: Vector3; hit: Mesh; glyph: LineLoop | null }

export function createHdRoom(ctx: RoomContext): HdRoom {
  const group = new Group();
  group.position.copy(HD_ORIGIN);
  const live = new Map<string, Live>();
  const edgesGroup = new Group();
  group.add(edgesGroup);
  let xpubLine: LineSegments | null = null;
  let bbox = { minX: -4, maxX: 4 };
  let pathX = 0; // posisi x rata-rata daun pada cabang terpilih

  const colorFor = (n: HdNode) => n.stub ? col("teal-dim").multiplyScalar(0.8) : n.onPath ? col("cyan-core").multiplyScalar(n.level === "index" ? 2.2 : 1.8) : col("cyan-mid");
  const sizeFor = (n: HdNode) => (n.level === "master" ? 0.55 : n.stub ? 0.2 : n.level === "index" ? (n.onPath ? 0.32 : 0.22) : 0.34);

  function makeNode(n: HdNode, from: Vector3): Live {
    const g = new Group();
    const s = sizeFor(n);
    const mat = new MeshBasicMaterial({ color: colorFor(n), toneMapped: false, transparent: true, opacity: n.stub ? 0.55 : 1 });
    g.add(new Mesh(new BoxGeometry(s, s, s), mat));
    if (n.hardened && !n.stub) {
      // Cincin = derivasi hardened: anak hanya bisa dihitung dengan kunci PRIVAT induk.
      const ring = new Mesh(new TorusGeometry(s * 0.95, 0.018, 6, 32), new MeshBasicMaterial({ color: col("warning"), transparent: true, opacity: 0.85 }));
      g.add(ring);
    }
    const hit = new Mesh(new BoxGeometry(Math.max(0.6, s * 1.8), Math.max(0.6, s * 1.8), 0.6), new MeshBasicMaterial({ visible: false }));
    hit.userData.key = `node:${n.id}`;
    g.add(hit);
    g.position.copy(from);
    group.add(g);
    return { node: n, g, mat, grow: ctx.reduced ? 1 : 0, from: from.clone(), hit, glyph: null };
  }

  function setGlyph(l: Live, hash: string | null) {
    if (l.glyph) { l.g.remove(l.glyph); disposeTree(l.glyph); l.glyph = null; }
    if (!hash) return;
    const r = l.node.onPath ? 0.42 : 0.26;
    const pts = glyphFromHash(hash).points.flatMap(([x, y]) => [((x - 50) / 50) * r, -((y - 50) / 50) * r - (l.node.onPath ? 0.75 : 0.55), 0]);
    const geo = new BufferGeometry();
    geo.setAttribute("position", new BufferAttribute(new Float32Array(pts), 3));
    l.glyph = new LineLoop(geo, new LineBasicMaterial({ color: col("cyan-core").multiplyScalar(l.node.onPath ? 1.6 : 0.9), toneMapped: false }));
    l.g.add(l.glyph);
  }

  function rebuildEdges() {
    disposeTree(edgesGroup);
    edgesGroup.clear();
    const normal: Vector3[] = [], hot: Vector3[] = [], dim: Vector3[] = [];
    for (const l of live.values()) {
      if (!l.node.parent) continue;
      const p = live.get(l.node.parent);
      if (!p) continue;
      const a = p.g.position.clone(), b = l.g.position.clone();
      const list = l.node.onPath ? hot : l.node.stub ? dim : normal;
      if (l.node.hardened && !l.node.stub) {
        // Garis ganda = hardened
        const off = new Vector3(0.05, 0, 0);
        list.push(a.clone().add(off), b.clone().add(off), a.clone().sub(off), b.clone().sub(off));
      } else list.push(a, b);
    }
    edgesGroup.add(new LineSegments(new BufferGeometry().setFromPoints(normal), new LineBasicMaterial({ color: col("cyan-mid"), transparent: true, opacity: 0.6 })));
    edgesGroup.add(new LineSegments(new BufferGeometry().setFromPoints(dim), new LineBasicMaterial({ color: col("teal-dim"), transparent: true, opacity: 0.45 })));
    edgesGroup.add(new LineSegments(new BufferGeometry().setFromPoints(hot), new LineBasicMaterial({ color: col("cyan-core").multiplyScalar(1.6), toneMapped: false })));
  }

  function layoutAndGrow(animate: boolean): boolean {
    let moving = false;
    for (const l of live.values()) {
      const target = new Vector3(l.node.x, l.node.y, 0);
      if (animate && l.grow < 1) { l.grow = Math.min(1, l.grow + 0.08); moving = true; } else l.grow = 1;
      const e = 1 - Math.pow(1 - l.grow, 3);
      l.g.position.lerpVectors(l.from, target, e);
      l.g.scale.setScalar(0.2 + 0.8 * e);
    }
    rebuildEdges();
    return moving;
  }

  function apply(v: HdView) {
    const nodes = hdLayout(v.sel);
    const ids = new Set(nodes.map((n) => n.id));
    for (const [id, l] of live) if (!ids.has(id)) { group.remove(l.g); disposeTree(l.g); live.delete(id); }
    for (const n of nodes) {
      const ex = live.get(n.id);
      if (ex && ex.node.onPath === n.onPath && ex.node.stub === n.stub) { ex.from = ex.g.position.clone(); ex.node = n; continue; }
      if (ex) { group.remove(ex.g); disposeTree(ex.g); live.delete(n.id); }
      const parent = n.parent ? live.get(n.parent) : null;
      live.set(n.id, makeNode(n, parent ? parent.g.position.clone() : new Vector3(n.x, n.y, 0))); // tumbuh dari induknya
    }
    for (const l of live.values()) setGlyph(l, l.node.leafIndex !== null && v.hasWallet ? v.leafGlyphs[l.node.leafIndex] ?? null : null);
    const xs = nodes.map((n) => n.x);
    bbox = { minX: Math.min(...xs) - 0.6, maxX: Math.max(...xs) + 0.6 };
    const leafXs = nodes.filter((n) => n.level === "index").map((n) => n.x);
    pathX = leafXs.reduce((a, b) => a + b, 0) / Math.max(1, leafXs.length);
    // Batas xpub: di bawah tingkat akun, kunci anak non-hardened bisa diturunkan dari kunci publik.
    if (xpubLine) { group.remove(xpubLine); disposeTree(xpubLine); }
    xpubLine = new LineSegments(new BufferGeometry().setFromPoints([new Vector3(bbox.minX - 0.4, 0.35, 0), new Vector3(bbox.maxX + 0.4, 0.35, 0)]), new LineDashedMaterial({ color: col("success"), dashSize: 0.18, gapSize: 0.12, transparent: true, opacity: 0.8 }));
    xpubLine.computeLineDistances();
    group.add(xpubLine);
    layoutAndGrow(!ctx.reduced);
    ctx.retarget?.("lv-m2-menengah");
    ctx.compile();
    ctx.invalidate();
  }

  function pose(): RoomPose {
    const portrait = ctx.portrait();
    const cx = (bbox.minX + bbox.maxX) / 2; // seluruh pohon (keempat cabang purpose) harus tetap masuk kolom Visual
    void pathX;
    const width = bbox.maxX - bbox.minX;
    const dist = Math.max(15, width * (portrait ? 3.1 : 2.8)); // kolom Visual sempit: seluruh lebar pohon harus masuk
    return { pos: HD_ORIGIN.clone().add(new Vector3(cx + 0.5, 2.2, dist)), target: HD_ORIGIN.clone().add(new Vector3(cx, -2.4, 0)) };
  }

  return {
    id: "lv-m2-menengah",
    group,
    pose,
    update() {
      if ([...live.values()].some((l) => l.grow < 1) && layoutAndGrow(true)) ctx.invalidate();
    },
    anchors(project) {
      const out = new Map<string, Anchor>();
      for (const l of live.values()) {
        const n = l.node;
        if (n.stub && n.level !== "purpose") continue;
        const below = n.level === "index" ? (n.onPath ? 1.3 : 0.95) : -0.45;
        out.set(`node:${n.id}`, project(group.localToWorld(l.g.position.clone().add(new Vector3(0, n.level === "index" ? -below : 0.45, 0)))));
      }
      out.set("xpub", project(group.localToWorld(new Vector3(bbox.minX + 0.2, 0.35, 0)))); // ujung kiri: area kosong
      return out;
    },
    pick(ray: Raycaster) {
      const hit = ray.intersectObjects([...live.values()].map((l) => l.hit), false)[0];
      return (hit?.object.userData.key as string | undefined) ?? null;
    },
    apply,
    dispose() {
      disposeTree(group);
    },
  };
}
