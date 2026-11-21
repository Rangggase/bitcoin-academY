// Ruang Modul 1 Menengah: (1) kubus header yang sedang ditambang dengan cincin 64 batang = 64 nibble hash percobaan
// terakhir; batang terdepan yang wajib nol (syarat target) diberi warna status, dan kubus menyala oranye saat hash
// memenuhi target. (2) Pohon Merkle 3D (bisa diputar dengan seret): jalur bukti menyala, hash saudara (bukti) oranye,
// node duplikat (level ganjil) digambar transparan. Akar Merkle disambung ke kubus header: ubah transaksi → akar
// berubah → header berubah → nonce lama tidak berlaku.
import {
  BoxGeometry, BufferGeometry, Color, EdgesGeometry, Group, InstancedMesh, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, Object3D, Raycaster, Vector3,
} from "three";
import type { MineView } from "../data/levelViews";
import { hashNibbles, proofHighlights, targetNibbles, treeLayout } from "../data/mineMerkle";
import { disposeTree } from "../engine/dispose";
import { type Anchor, type Room, type RoomContext, type RoomPose, col } from "../engine/director";

export const MINE_ORIGIN = new Vector3(70, 0, 60);
const CUBE_AT = new Vector3(-5.5, 0, 0);
const TREE_AT = new Vector3(3.5, -1.8, 0);
const RING_R = 1.35;

export interface MineRoom extends Room { apply(v: MineView): void }

export function createMineRoom(ctx: RoomContext): MineRoom {
  const group = new Group();
  group.position.copy(MINE_ORIGIN);

  // ---------- Kubus header + cincin hash ----------
  const cube = new Group();
  cube.position.copy(CUBE_AT);
  const glass = new Mesh(new BoxGeometry(1.1, 1.1, 1.1), new MeshStandardMaterial({ color: 0xbff7f3, roughness: 0.15, transparent: true, opacity: 0.2, depthWrite: false }));
  const edges = new LineSegments(new EdgesGeometry(glass.geometry), new LineBasicMaterial({ transparent: true, opacity: 0.85 }));
  const coreMat = new MeshBasicMaterial({ toneMapped: false });
  const core = new Mesh(new BoxGeometry(0.34, 0.34, 0.34), coreMat);
  cube.add(glass, edges, core);
  const bars = new InstancedMesh(new BoxGeometry(0.06, 1, 0.06), new MeshBasicMaterial({ toneMapped: false }), 64);
  cube.add(bars);
  const cubeHit = new Mesh(new BoxGeometry(3.2, 3.2, 1.2), new MeshBasicMaterial({ visible: false }));
  cubeHit.userData.key = "header";
  cube.add(cubeHit);
  group.add(cube);

  // ---------- Pohon Merkle ----------
  const tree = new Group();
  tree.position.copy(TREE_AT);
  group.add(tree);
  let treeContent: Group | null = null;
  let link: LineSegments | null = null;
  let leafHits: Mesh[] = [];
  let rootPos = new Vector3();
  let treeWidth = 4;
  let treeCenterX = 0; // pusat bounding box pohon (node duplikat membuat pohon berat ke kanan)
  let view: MineView | null = null;
  let leafPos: Vector3[] = [];
  const d = new Object3D();
  const c = new Color();

  function paintRing(v: MineView) {
    const nib = hashNibbles(v.hash);
    const { zeroNibbles, partialMax } = targetNibbles(v.zeroBits);
    nib.forEach((n, i) => {
      const a = Math.PI / 2 - (i / 64) * Math.PI * 2; // mulai di atas, searah jarum jam
      const len = 0.08 + (n / 15) * 0.6;
      d.position.set(Math.cos(a) * (RING_R + len / 2), Math.sin(a) * (RING_R + len / 2), 0);
      d.rotation.set(0, 0, a - Math.PI / 2);
      d.scale.set(1, len, 1);
      d.updateMatrix();
      bars.setMatrixAt(i, d.matrix);
      const required = i < zeroNibbles || (partialMax !== null && i === zeroNibbles);
      const ok = i < zeroNibbles ? n === 0 : n <= (partialMax ?? 15);
      c.copy(v.meets ? col("btc-orange") : required ? col(ok ? "success" : "danger") : col("teal-dim")).multiplyScalar(required || v.meets ? 1.6 : 1);
      bars.setColorAt(i, c);
    });
    bars.instanceMatrix.needsUpdate = true;
    if (bars.instanceColor) bars.instanceColor.needsUpdate = true;
    coreMat.color = v.meets ? col("btc-orange").multiplyScalar(2.4) : col("cyan-core").multiplyScalar(v.mining ? 1.6 : 1.1);
    (edges.material as LineBasicMaterial).color = v.meets ? col("btc-orange") : col("cyan-mid");
  }

  function buildTree(v: MineView) {
    if (treeContent) { tree.remove(treeContent); disposeTree(treeContent); }
    if (link) { group.remove(link); disposeTree(link); link = null; }
    const content = new Group();
    treeContent = content;
    const nodes = treeLayout({ levels: v.tree.levels, duplicated: v.tree.duplicated, root: v.tree.root });
    const hl = proofHighlights({ levels: v.tree.levels, duplicated: v.tree.duplicated, root: v.tree.root }, v.selected);
    const roleOf = (l: number, i: number, dup: boolean) => hl.find((x) => x.level === l && x.index === i && x.duplicate === dup)?.role ?? null;
    const pos = new Map<string, Vector3>();
    leafHits = [];
    leafPos = [];
    const xs = nodes.map((n) => n.x);
    treeWidth = Math.max(...xs) - Math.min(...xs) + 1.2;
    treeCenterX = (Math.max(...xs) + Math.min(...xs)) / 2;
    for (const n of nodes) {
      const p = new Vector3(n.x, n.y, 0);
      pos.set(`${n.level}:${n.index}:${n.duplicate}`, p);
      const role = roleOf(n.level, n.index, n.duplicate);
      const color = role === "jalur" ? col("cyan-core").multiplyScalar(1.9) : role === "saudara" ? col("btc-orange").multiplyScalar(1.7) : role === "akar" ? col("cyan-core").multiplyScalar(2.2) : col("teal-dim");
      const s = n.level === v.tree.levels.length - 1 ? 0.48 : 0.34;
      const m = new Mesh(new BoxGeometry(s, s, s), new MeshBasicMaterial({ color, toneMapped: false, transparent: n.duplicate, opacity: n.duplicate ? 0.35 : 1 }));
      m.position.copy(p);
      content.add(m);
      if (n.duplicate) {
        const e = new LineSegments(new EdgesGeometry(m.geometry), new LineBasicMaterial({ color, transparent: true, opacity: 0.9 }));
        e.position.copy(p);
        content.add(e);
      }
      if (n.level === 0 && !n.duplicate) {
        const hit = new Mesh(new BoxGeometry(0.9, 0.9, 0.9), new MeshBasicMaterial({ visible: false }));
        hit.position.copy(p);
        hit.userData.key = `leaf:${n.index}`;
        content.add(hit);
        leafHits.push(hit);
        leafPos[n.index] = p.clone();
      }
    }
    // Garis anak → induk; garis jalur bukti lebih terang.
    const pts: Vector3[] = [], hot: Vector3[] = [];
    v.tree.levels.forEach((lv, l) => {
      if (l === 0) return;
      lv.forEach((_, i) => {
        const parent = pos.get(`${l}:${i}:false`)!;
        for (const ci of [i * 2, i * 2 + 1]) {
          const below = v.tree.levels[l - 1];
          const child = pos.get(`${l - 1}:${ci}:${ci >= below.length}`);
          if (!child) continue;
          const onPath = roleOf(l - 1, ci, ci >= below.length) !== null && roleOf(l, i, false) !== null;
          (onPath ? hot : pts).push(child, parent);
        }
      });
    });
    content.add(new LineSegments(new BufferGeometry().setFromPoints(pts), new LineBasicMaterial({ color: col("teal-dim"), transparent: true, opacity: 0.6 })));
    content.add(new LineSegments(new BufferGeometry().setFromPoints(hot), new LineBasicMaterial({ color: col("cyan-core").multiplyScalar(1.6), toneMapped: false })));
    tree.add(content);
    // Akar Merkle → kubus header (akar masuk ke header yang ditambang).
    rootPos = pos.get(`${v.tree.levels.length - 1}:0:false`)!.clone().add(TREE_AT);
    link = new LineSegments(new BufferGeometry().setFromPoints([rootPos, CUBE_AT.clone().add(new Vector3(0.6, 0.2, 0))]), new LineBasicMaterial({ color: col("btc-orange"), transparent: true, opacity: 0.7 }));
    group.add(link);
    ctx.compile();
  }

  function pose(): RoomPose {
    const portrait = ctx.portrait();
    if (view?.mode === "merkle") {
      const center = TREE_AT.clone().add(new Vector3(treeCenterX, 1.8, 0));
      // Kolom Visual sempit dan bagian bawahnya tertutup kendali: kamera jauh, target rendah agar pohon tampil di atas.
      const dist = Math.max(13, treeWidth * (portrait ? 2.8 : 2.3));
      return { pos: MINE_ORIGIN.clone().add(center).add(new Vector3(0.6, 1.0, dist)), target: MINE_ORIGIN.clone().add(center).add(new Vector3(0, -2.6, 0)) };
    }
    return { pos: MINE_ORIGIN.clone().add(CUBE_AT).add(new Vector3(0.5, 0.6, portrait ? 13 : 11.5)), target: MINE_ORIGIN.clone().add(CUBE_AT).add(new Vector3(0, -1.9, 0)) };
  }

  let lastTreeSig = "";
  return {
    id: "lv-m1-menengah",
    group,
    pose,
    update(t) {
      if (view?.mining) cube.rotation.y = Math.sin(t * 2) * 0.08;
    },
    anchors(project) {
      const out = new Map<string, Anchor>();
      out.set("header", project(group.localToWorld(CUBE_AT.clone().add(new Vector3(0, 2.2, 0)))));
      out.set("root", project(group.localToWorld(rootPos.clone().add(new Vector3(0, 0.6, 0)))));
      leafPos.forEach((p, i) => out.set(`leaf:${i}`, project(group.localToWorld(p.clone().add(TREE_AT).add(new Vector3(0, -0.55, 0))))));
      return out;
    },
    pick(ray: Raycaster) {
      const hit = ray.intersectObjects([...leafHits, cubeHit], false)[0];
      return (hit?.object.userData.key as string | undefined) ?? null;
    },
    apply(v) {
      const modeChanged = view?.mode !== v.mode;
      view = v;
      paintRing(v);
      const sig = `${v.tree.root}|${v.selected}`;
      if (sig !== lastTreeSig) { lastTreeSig = sig; buildTree(v); }
      if (modeChanged) ctx.retarget?.("lv-m1-menengah");
      ctx.invalidate();
    },
    dispose() {
      disposeTree(group);
    },
  };
}
