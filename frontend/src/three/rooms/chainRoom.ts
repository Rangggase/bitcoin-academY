// Ruang Modul 1 Pemula: rantai empat blok. Klik/pilih blok → blok "dibuka" (exploded view): 6 lapisan field melayang
// terpisah dengan label DOM. Mengubah data sebuah blok membuat blok itu dan rantai di belakangnya retak dan merah:
// sambungan "hash sebelumnya" yang tidak cocok digambar putus. Semua nilai berasal dari hash yang dihitung sungguhan.
import { BoxGeometry, BufferGeometry, EdgesGeometry, Group, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, MeshStandardMaterial, Raycaster, Vector3 } from "three";
import { BLOCK_FIELDS, type ChainView, chainStates } from "../data/levelViews";
import { disposeTree } from "../engine/dispose";
import { type Anchor, type Room, type RoomContext, type RoomPose, col } from "../engine/director";

export const CHAIN_ORIGIN = new Vector3(70, 0, 0);
const STEP = 2.4;
const SIZE = 1.15;

export interface ChainRoom extends Room { apply(v: ChainView): void }

export function createChainRoom(ctx: RoomContext): ChainRoom {
  const group = new Group();
  group.position.copy(CHAIN_ORIGIN);
  interface B { g: Group; glass: Mesh; edges: LineSegments; core: Mesh; slabs: Mesh[]; hit: Mesh; spread: number }
  let blocks: B[] = [];
  let links: Group | null = null;
  let view: ChainView | null = null;
  const x0 = (n: number) => -((n - 1) * STEP) / 2;

  function build(v: ChainView) {
    for (const b of blocks) { group.remove(b.g); disposeTree(b.g); }
    blocks = v.blocks.map((_, i) => {
      const g = new Group();
      g.position.set(x0(v.blocks.length) + i * STEP, 0, 0);
      const glass = new Mesh(new BoxGeometry(SIZE, SIZE, SIZE), new MeshStandardMaterial({ color: 0xbff7f3, roughness: 0.15, transparent: true, opacity: 0.22, depthWrite: false }));
      const edges = new LineSegments(new EdgesGeometry(glass.geometry), new LineBasicMaterial({ transparent: true }));
      const core = new Mesh(new BoxGeometry(0.3, 0.3, 0.3), new MeshBasicMaterial({ toneMapped: false }));
      const slabs = BLOCK_FIELDS.map((f, k) => {
        const s = new Mesh(new BoxGeometry(SIZE * 0.92, SIZE / 7, SIZE * 0.92), new MeshBasicMaterial({ transparent: true, opacity: 0, toneMapped: false, depthWrite: false }));
        s.userData = { key: `field:${f.key}`, k };
        s.visible = false;
        g.add(s);
        return s;
      });
      const hit = new Mesh(new BoxGeometry(SIZE * 1.4, SIZE * 1.6, SIZE * 1.4), new MeshBasicMaterial({ visible: false }));
      hit.userData.key = `block:${i}`;
      g.add(glass, edges, core, hit);
      group.add(g);
      return { g, glass, edges, core, slabs, hit, spread: 0 };
    });
    ctx.compile();
  }

  function paint(v: ChainView) {
    if (links) { group.remove(links); disposeTree(links); }
    const L = new Group();
    links = L;
    const states = chainStates(v.blocks);
    v.blocks.forEach((b, i) => {
      const st = states[i];
      const bad = st !== "valid";
      const B = blocks[i];
      (B.edges.material as LineBasicMaterial).color = col(bad ? "danger" : "cyan-mid");
      (B.edges.material as LineBasicMaterial).opacity = bad ? 1 : 0.75;
      (B.core.material as MeshBasicMaterial).color = bad ? col("danger").multiplyScalar(1.6) : col(i === v.blocks.length - 1 ? "btc-orange" : "cyan-core").multiplyScalar(1.8);
      (B.glass.material as MeshStandardMaterial).color = bad ? col("danger") : col("text-high");
      B.slabs.forEach((s, k) => {
        (s.material as MeshBasicMaterial).color = col(k === 5 ? (bad ? "danger" : "btc-orange") : k % 2 ? "cyan-mid" : "teal-dim").multiplyScalar(k === 5 ? 1.4 : 1.1);
      });
      if (i > 0) {
        // Sambungan "hash sebelumnya": utuh (cyan) bila cocok; putus dengan celah dan merah bila tidak.
        const a = new Vector3(x0(v.blocks.length) + (i - 1) * STEP + SIZE / 2, 0, 0);
        const c = new Vector3(x0(v.blocks.length) + i * STEP - SIZE / 2, 0, 0);
        const mat = new LineBasicMaterial({ color: col(b.linkOk ? "cyan-mid" : "danger"), transparent: true, opacity: b.linkOk ? 0.9 : 1 });
        if (b.linkOk) L.add(new LineSegments(new BufferGeometry().setFromPoints([a, c]), mat));
        else {
          // Retak: dua potongan zig-zag dengan celah di tengah.
          const m = a.clone().lerp(c, 0.5);
          const pts = [a, m.clone().add(new Vector3(-0.12, 0.08, 0)), m.clone().add(new Vector3(-0.12, 0.08, 0)), m.clone().add(new Vector3(-0.04, -0.06, 0)),
            m.clone().add(new Vector3(0.06, 0.07, 0)), m.clone().add(new Vector3(0.12, -0.05, 0)), m.clone().add(new Vector3(0.12, -0.05, 0)), c];
          L.add(new LineSegments(new BufferGeometry().setFromPoints(pts), mat));
        }
      }
    });
    group.add(L);
    ctx.invalidate();
  }

  function layout(animate: boolean) {
    // Exploded view: lapisan blok terbuka melayang terpisah; blok lain tertutup.
    let moving = false;
    blocks.forEach((B, i) => {
      const target = view?.open === i ? 1 : 0;
      B.spread = animate ? B.spread + (target - B.spread) * 0.18 : target;
      if (Math.abs(B.spread - target) < 0.002) B.spread = target; else moving = true;
      const e = B.spread;
      B.glass.visible = B.edges.visible = e < 0.98;
      (B.glass.material as MeshStandardMaterial).opacity = 0.22 * (1 - e);
      (B.edges.material as LineBasicMaterial).opacity *= 1;
      B.core.visible = e < 0.5;
      B.slabs.forEach((s, k) => {
        s.visible = e > 0.01;
        (s.material as MeshBasicMaterial).opacity = 0.75 * e;
        const closedY = -SIZE / 2 + (k + 0.5) * (SIZE / 6);
        const openY = -1.5 + k * 0.62;
        s.position.y = closedY + (openY - closedY) * e;
      });
    });
    return moving;
  }

  function pose(): RoomPose {
    const portrait = ctx.portrait();
    const n = view?.blocks.length ?? 4;
    if (view?.open != null) {
      const x = x0(n) + view.open * STEP;
      return { pos: CHAIN_ORIGIN.clone().add(new Vector3(x + 1.0, 0.6, portrait ? 12.5 : 11.5)), target: CHAIN_ORIGIN.clone().add(new Vector3(x + 0.3, -1.6, 0)) };
    }
    return { pos: CHAIN_ORIGIN.clone().add(new Vector3(0.6, 3.2, portrait ? 26 : 23)), target: CHAIN_ORIGIN.clone().add(new Vector3(0, -2.4, 0)) };
  }

  return {
    id: "lv-m1-pemula",
    group,
    pose,
    update() {
      if (layout(true)) ctx.invalidate();
    },
    anchors(project) {
      const out = new Map<string, Anchor>();
      blocks.forEach((B, i) => {
        out.set(`block:${i}`, project(B.g.getWorldPosition(new Vector3()).add(new Vector3(0, SIZE * 0.95, 0))));
        if (view?.open === i && B.spread > 0.6) B.slabs.forEach((s) => out.set(s.userData.key as string, project(s.getWorldPosition(new Vector3()).add(new Vector3(SIZE * 0.48, 0, 0)))));
      });
      return out;
    },
    pick(ray: Raycaster) {
      const hit = ray.intersectObjects(blocks.map((b) => b.hit), false)[0];
      return (hit?.object.userData.key as string | undefined) ?? null;
    },
    apply(v) {
      const rebuild = !view || view.blocks.length !== v.blocks.length;
      const openChanged = view?.open !== v.open;
      view = v;
      if (rebuild) build(v);
      paint(v);
      if (ctx.reduced) layout(false);
      if (openChanged) ctx.retarget?.("lv-m1-pemula");
      ctx.invalidate();
    },
    dispose() {
      disposeTree(group);
    },
  };
}
