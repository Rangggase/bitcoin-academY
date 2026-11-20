// Ruang Modul 2 Pemula: pipa cahaya entropi → checksum → mnemonic → seed → kunci → alamat. Setiap tahap adalah ruang
// kaca berisi sel sebanyak bit/kata/byte tahap itu. ATURAN KEAMANAN: sel TIDAK pernah menyandikan nilai (semua sel
// sama), sehingga tidak ada rahasia yang masuk ke GPU. Tahap rahasia berbingkai kuning + cincin gembok. Satu-satunya
// nilai yang digambar adalah glif dari SHA-256 kunci PUBLIK.
import {
  AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, EdgesGeometry, Group, InstancedMesh, LineBasicMaterial, LineLoop, LineSegments,
  Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, Raycaster, ShaderMaterial, TorusGeometry, Vector3,
} from "three";
import { glyphFromHash } from "../../design/glyph";
import type { PipeView } from "../data/levelViews";
import { disposeTree } from "../engine/dispose";
import { type Anchor, type Room, type RoomContext, type RoomPose, col } from "../engine/director";

export const PIPE_ORIGIN = new Vector3(-70, 0, 0);
const GAP = 2.6;
const BOX = 1.6;

export interface PipeRoom extends Room { apply(v: PipeView): void }

/** Kisi 3D sel untuk n sel di dalam kotak BOX (urutan tetap, tanpa makna nilai). */
function gridPositions(n: number): Vector3[] {
  const side = Math.ceil(Math.cbrt(n));
  const step = (BOX * 0.8) / side;
  const out: Vector3[] = [];
  for (let i = 0; i < n; i++) {
    const x = i % side, y = Math.floor(i / side) % side, z = Math.floor(i / (side * side));
    out.push(new Vector3((x - (side - 1) / 2) * step, (y - (side - 1) / 2) * step, (z - (side - 1) / 2) * step));
  }
  return out;
}

export function createPipeRoom(ctx: RoomContext): PipeRoom {
  const group = new Group();
  group.position.copy(PIPE_ORIGIN);
  interface C { g: Group; cells: InstancedMesh; cellMat: MeshBasicMaterial; edges: LineSegments; hit: Mesh }
  let chambers: C[] = [];
  let tube: LineSegments | null = null;
  let tubeMat: ShaderMaterial | null = null;
  let glyph: LineLoop | null = null;
  let view: PipeView | null = null;
  const xOf = (i: number, n: number) => (i - (n - 1) / 2) * GAP;

  function build(v: PipeView) {
    for (const c of chambers) { group.remove(c.g); disposeTree(c.g); }
    if (tube) { group.remove(tube); disposeTree(tube); }
    const n = v.stages.length;
    chambers = v.stages.map((s, i) => {
      const g = new Group();
      g.position.set(xOf(i, n), 0, 0);
      const glass = new Mesh(new BoxGeometry(BOX, BOX, BOX), new MeshStandardMaterial({ color: 0xbff7f3, roughness: 0.2, transparent: true, opacity: 0.12, depthWrite: false }));
      const edges = new LineSegments(new EdgesGeometry(glass.geometry), new LineBasicMaterial({ color: col(s.secret ? "warning" : "cyan-mid"), transparent: true, opacity: 0.8 }));
      const pos = gridPositions(s.size);
      const cellSize = Math.min(0.12, (BOX * 0.7) / Math.ceil(Math.cbrt(s.size)) * 0.75);
      const cellMat = new MeshBasicMaterial({ toneMapped: false, transparent: true });
      const cells = new InstancedMesh(s.unit === "kata" ? new BoxGeometry(cellSize * 2.2, cellSize * 0.9, 0.04) : new BoxGeometry(cellSize, cellSize, cellSize), cellMat, s.size);
      const d = new Object3D();
      pos.forEach((p, k) => { d.position.copy(p); d.updateMatrix(); cells.setMatrixAt(k, d.matrix); });
      g.add(glass, edges, cells);
      if (s.secret) {
        const ring = new Mesh(new TorusGeometry(BOX * 0.62, 0.025, 6, 48), new MeshBasicMaterial({ color: col("warning"), transparent: true, opacity: 0.7 }));
        ring.rotation.x = Math.PI / 2;
        ring.position.y = -BOX * 0.62;
        g.add(ring);
      }
      const hit = new Mesh(new BoxGeometry(BOX * 1.1, BOX * 1.1, BOX * 1.1), new MeshBasicMaterial({ visible: false }));
      hit.userData.key = `stage:${i}`;
      g.add(hit);
      group.add(g);
      return { g, cells, cellMat, edges, hit };
    });
    // Pipa cahaya antartahap dengan denyut mengalir sampai tahap yang disorot.
    const pts: number[] = [], tt: number[] = [];
    for (let i = 0; i < n - 1; i++) {
      const a = xOf(i, n) + BOX / 2, b = xOf(i + 1, n) - BOX / 2;
      pts.push(a, 0, 0, b, 0, 0);
      tt.push(i / (n - 1), (i + 1) / (n - 1));
    }
    const geo = new BufferGeometry();
    geo.setAttribute("position", new BufferAttribute(new Float32Array(pts), 3));
    geo.setAttribute("aT", new BufferAttribute(new Float32Array(tt), 1));
    tubeMat = new ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uReach: { value: 0 }, uColor: { value: col("cyan-core") }, uPulse: { value: ctx.reduced ? 0 : 1 } },
      vertexShader: `attribute float aT; varying float vT; void main(){ vT = aT; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `uniform float uTime; uniform float uReach; uniform vec3 uColor; uniform float uPulse; varying float vT;
        void main(){ float lit = step(vT, uReach + 0.001); float p = exp(-pow((vT - fract(uTime*0.25)*uReach)*30.0, 2.0)) * uPulse * lit;
          gl_FragColor = vec4(uColor * (0.6 + 1.6 * lit + 2.0 * p), 0.2 + 0.6 * lit); }`,
      transparent: true, depthWrite: false, blending: AdditiveBlending,
    });
    tube = new LineSegments(geo, tubeMat);
    group.add(tube);
    ctx.compile();
  }

  function paint(v: PipeView) {
    chambers.forEach((c, i) => {
      const filled = v.hasWallet && i <= v.current;
      const s = v.stages[i];
      c.cellMat.color = filled ? col(s.secret ? "warning" : "cyan-core").multiplyScalar(i === v.current ? 1.8 : 1.1) : col("text-mid").multiplyScalar(0.35);
      c.cellMat.opacity = filled ? 1 : 0.5;
      (c.edges.material as LineBasicMaterial).opacity = i === v.current ? 1 : 0.45;
      c.g.scale.setScalar(i === v.current ? 1.08 : 1);
    });
    if (tubeMat) tubeMat.uniforms.uReach.value = v.hasWallet ? v.current / Math.max(1, v.stages.length - 1) : 0;
    // Glif dari SHA-256 kunci PUBLIK di depan ruang "Kunci publik".
    if (glyph) { group.remove(glyph); disposeTree(glyph); glyph = null; }
    const pubIdx = v.stages.findIndex((s) => s.id === "publik");
    if (v.publicGlyphHash && pubIdx >= 0 && v.current >= pubIdx) {
      const pts = glyphFromHash(v.publicGlyphHash).points.flatMap(([x, y]) => [(x - 50) / 50 * BOX * 0.45, -(y - 50) / 50 * BOX * 0.45, 0]);
      const geo = new BufferGeometry();
      geo.setAttribute("position", new BufferAttribute(new Float32Array(pts), 3));
      glyph = new LineLoop(geo, new LineBasicMaterial({ color: col("cyan-core").multiplyScalar(1.6), toneMapped: false }));
      glyph.position.set(xOf(pubIdx, v.stages.length), 0, BOX / 2 + 0.05);
      group.add(glyph);
    }
    ctx.invalidate();
  }

  function pose(): RoomPose {
    const portrait = ctx.portrait();
    const n = view?.stages.length ?? 9;
    const x = xOf(view ? view.current : 0, n);
    return { pos: PIPE_ORIGIN.clone().add(new Vector3(x + 1.4, 1.6, portrait ? 9 : 6.4)), target: PIPE_ORIGIN.clone().add(new Vector3(x + 0.6, -0.1, 0)) };
  }

  return {
    id: "lv-m2-pemula",
    group,
    pose,
    update(t) {
      if (tubeMat) tubeMat.uniforms.uTime.value = t;
    },
    anchors(project) {
      const out = new Map<string, Anchor>();
      chambers.forEach((c, i) => out.set(`stage:${i}`, project(c.g.getWorldPosition(new Vector3()).add(new Vector3(0, BOX * 0.75, 0)))));
      return out;
    },
    pick(ray: Raycaster) {
      const hit = ray.intersectObjects(chambers.map((c) => c.hit), false)[0];
      return (hit?.object.userData.key as string | undefined) ?? null;
    },
    apply(v) {
      const rebuild = !view || view.stages.length !== v.stages.length || view.stages.some((s, i) => s.size !== v.stages[i].size);
      const moved = view?.current !== v.current;
      view = v;
      if (rebuild) build(v);
      paint(v);
      if (moved) ctx.retarget?.("lv-m2-pemula");
    },
    dispose() {
      disposeTree(group);
    },
  };
}
