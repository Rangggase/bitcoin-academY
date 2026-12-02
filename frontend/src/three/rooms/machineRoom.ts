// Ruang Modul 3 Menengah: "mesin transaksi". Koin terpilih antre di kiri, ditarik ke dalam mesin dan dilebur (inti
// mesin berpendar oranye), lalu koin baru keluar di kanan: penerima (cyan) dan kembalian (hijau). Fee bukan koin:
// serpihan oranye terbang ke penambang di atas mesin. Tanda tangan tidak valid → output bertepi merah. Linimasa
// diputar ulang setiap transaksi baru (wtxid berubah); saat gerakan dikurangi langsung tampil keadaan akhir.
import {
  BoxGeometry, BufferGeometry, EdgesGeometry, Group, LineBasicMaterial, LineDashedMaterial, LineSegments, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, Raycaster, TetrahedronGeometry, Vector3,
} from "three";
import { type ColorToken, font } from "../../design/tokens";
import type { MachineView } from "../data/levelViews";
import { MACHINE, MINER, PHASE, type MachineItem, itemAt, machineLayout, meltGlow } from "../data/txMachine";
import { disposeTree } from "../engine/dispose";
import { type Anchor, type Room, type RoomContext, type RoomPose, col } from "../engine/director";
import { type CoinObj, coinKit } from "../objects/coin";

export const MACHINE_ORIGIN = new Vector3(0, 0, 150);
const DURATION = 2.6; // detik untuk seluruh linimasa peleburan
const THICK = 0.32;

export interface MachineRoom extends Room { apply(v: MachineView): void }

interface Obj { id: string; sig: string; item: MachineItem; coin: CoinObj; g: Group; x: number; y: number; r: number }

export function createMachineRoom(ctx: RoomContext): MachineRoom {
  const group = new Group();
  group.position.copy(MACHINE_ORIGIN);
  const kit = coinKit();
  const objs = new Map<string, Obj>();
  let view: MachineView | null = null;
  let items: MachineItem[] = [];
  let lastKey: string | null = null;
  let start: number | null = null; // waktu mulai linimasa (detik); null = belum dimulai di frame berikutnya
  let p = 1;
  let lastT = 0;
  let fontsReady = false;

  // ---------- Mesin ----------
  const S = MACHINE.half * 2;
  const glassMat = new MeshStandardMaterial({ color: 0xbff7f3, roughness: 0.15, transparent: true, opacity: 0.16, depthWrite: false });
  const glass = new Mesh(new BoxGeometry(S, S, S), glassMat);
  const edgeMat = new LineBasicMaterial({ toneMapped: false, fog: false });
  const edges = new LineSegments(new EdgesGeometry(glass.geometry), edgeMat);
  const coreMat = new MeshBasicMaterial({ toneMapped: false, fog: false });
  const core = new Mesh(new BoxGeometry(0.55, 0.55, 0.55), coreMat);
  const machineHit = new Mesh(new BoxGeometry(S * 1.1, S * 1.1, S * 1.1), new MeshBasicMaterial({ visible: false }));
  machineHit.userData.key = "mesin";
  const machine = new Group();
  machine.position.set(MACHINE.x, MACHINE.y, 0);
  machine.add(glass, edges, core, machineHit);
  group.add(machine);

  // ---------- Penambang (tujuan fee) ----------
  const minerMat = new MeshBasicMaterial({ color: col("btc-orange").multiplyScalar(0.9), toneMapped: false, fog: false, transparent: true, opacity: 0.85 });
  const miner = new Mesh(new BoxGeometry(0.5, 0.5, 0.5), minerMat);
  miner.position.set(MINER.x, MINER.y, 0);
  const minerHit = new Mesh(new BoxGeometry(1.4, 1.4, 1), new MeshBasicMaterial({ visible: false }));
  minerHit.userData.key = "fee";
  miner.add(minerHit);
  group.add(miner);

  // ---------- Serpihan fee (jumlah serpihan hanya ilustrasi) ----------
  const shardMat = new MeshBasicMaterial({ color: col("btc-orange").multiplyScalar(1.6), toneMapped: false, fog: false });
  const shardGeo = new TetrahedronGeometry(0.13);
  const shards = Array.from({ length: 8 }, (_, i) => {
    const m = new Mesh(shardGeo, shardMat);
    m.userData.phase = (i / 8) * Math.PI * 2;
    group.add(m);
    return m;
  });

  // ---------- Garis alur (arah koin, bukan jarak) ----------
  const flow = new Group();
  group.add(flow);
  function drawFlow(v: MachineView) {
    disposeTree(flow);
    flow.clear();
    const pts: Vector3[] = [];
    const arrow = (x: number, y: number) => pts.push(new Vector3(x - 0.14, y + 0.22, 0), new Vector3(x + 0.1, y, 0), new Vector3(x - 0.14, y - 0.22, 0), new Vector3(x + 0.1, y, 0));
    if (v.inputs.length || v.wallet.length) arrow(-1.7, 0);
    if (v.outs.length) arrow(1.75, 0);
    if (v.fee !== null) pts.push(new Vector3(-0.2, 1.75, 0), new Vector3(0, 1.95, 0), new Vector3(0.2, 1.75, 0), new Vector3(0, 1.95, 0));
    const l = new LineSegments(new BufferGeometry().setFromPoints(pts), new LineBasicMaterial({ color: col("cyan-mid"), transparent: true, opacity: 0.8, fog: false }));
    const rail = new LineSegments(new BufferGeometry().setFromPoints([new Vector3(MINER.x, MACHINE.half + 0.1, 0), new Vector3(MINER.x, MINER.y - 0.35, 0)]), new LineDashedMaterial({ color: col("btc-orange"), dashSize: 0.12, gapSize: 0.1, transparent: true, opacity: 0.5, fog: false }));
    rail.computeLineDistances();
    flow.add(l, rail);
  }

  const accentOf = (it: MachineItem, v: MachineView): ColorToken =>
    it.kind === "wallet" ? "cyan-core" : it.kind === "input" ? "btc-orange" : v.state === "tidak-valid" ? "danger" : it.kind === "change" ? "success" : "cyan-mid";

  function ensure(it: MachineItem, v: MachineView) {
    const wallet = v.wallet.find((w) => w.id === it.id);
    const muted = it.kind === "wallet";
    const sub = it.kind === "wallet" ? (wallet?.usable ? "sat" : "sat · tunggu") : it.kind === "input" ? "sat · input" : it.kind === "change" ? "sat · kembalian" : "sat · penerima";
    const sig = `${it.kind}|${it.value}|${accentOf(it, v)}|${sub}|${fontsReady}`;
    const ex = objs.get(it.id);
    if (ex && ex.sig === sig) { ex.item = it; return false; }
    const coin = kit.make({ value: it.value, sub, txid: it.txid, accent: accentOf(it, v), muted, pending: it.kind === "wallet" && !wallet?.usable }, it.key);
    const g = new Group();
    g.add(coin.root);
    group.add(g);
    const start0 = ex ? { x: ex.x, y: ex.y, r: ex.r } : itemAt(it, it.kind === "pay" || it.kind === "change" ? 0 : 1);
    if (ex) { group.remove(ex.g); ex.coin.dispose(); }
    objs.set(it.id, { id: it.id, sig, item: it, coin, g, ...start0 });
    return true;
  }

  /** Posisi tujuan. Input yang disorot setelah dilebur "dipanggil keluar" lagi ke antrean supaya terlihat apa yang disorot. */
  function targetOf(o: Obj) {
    if (o.item.kind === "input" && view?.focus === o.item.key && o.item.to.r < 0.1) return o.item.from;
    return itemAt(o.item, p);
  }

  function place(o: Obj) {
    o.g.position.set(o.x, o.y, 0);
    o.coin.layout(o.r, THICK, 0);
    o.g.visible = o.r > 0.06;
  }

  function paintMachine() {
    const v = view;
    const glow = meltGlow(p);
    const state = v?.state ?? "kosong";
    const tone: ColorToken = state === "gagal" || state === "tidak-valid" ? "danger" : state === "tersiar" ? "success" : "cyan-mid";
    edgeMat.color = col(glow > 0.05 ? "btc-orange" : tone).multiplyScalar(1.2);
    coreMat.color = glow > 0.02 ? col("btc-orange").multiplyScalar(1 + glow * 2.2) : col(tone === "cyan-mid" ? (state === "kosong" ? "teal-dim" : "cyan-core") : tone).multiplyScalar(state === "kosong" ? 0.8 : 1.4);
    core.scale.setScalar(1 + glow * 0.5);
    // Fokus: sorot satu objek (dari hex yang disorot di zona Data, atau klik).
    for (const o of objs.values()) o.coin.setAccent(accentOf(o.item, v!), v?.focus === o.item.key ? 2.8 : 1.25);
    minerMat.color = col("btc-orange").multiplyScalar(v?.focus === "fee" ? 2 : 0.9);
    edgeMat.color.multiplyScalar(v?.focus === "mesin" ? 1.8 : 1);
  }

  function placeShards(t: number) {
    const v = view;
    const on = !!v && v.fee !== null && v.fee > 0;
    const [a, b] = PHASE.fee;
    const k = Math.min(1, Math.max(0, (p - a) / (b - a)));
    for (const m of shards) {
      m.visible = on && p > a;
      if (!m.visible) continue;
      const ph = m.userData.phase as number;
      // Dari inti mesin naik ke penambang, lalu berputar pelan mengelilinginya.
      const orbit = 0.55 + 0.1 * Math.sin(ph * 3);
      const ox = Math.cos(ph + t * 0.8) * orbit, oz = Math.sin(ph + t * 0.8) * orbit * 0.6;
      m.position.set(MACHINE.x + (MINER.x + ox - MACHINE.x) * k, MACHINE.y + (MINER.y + 0.05 * Math.sin(ph) - MACHINE.y) * k, oz * k);
      m.rotation.set(ph + t, ph * 2 + t * 0.7, 0);
    }
  }

  function apply(v: MachineView) {
    view = v;
    items = machineLayout(v);
    if (v.buildKey !== lastKey) {
      lastKey = v.buildKey;
      if (v.buildKey && !ctx.reduced) { start = null; p = 0; } else p = 1;
    }
    const ids = new Set(items.map((i) => i.id));
    for (const o of [...objs.values()]) if (!ids.has(o.id)) { group.remove(o.g); o.coin.dispose(); objs.delete(o.id); }
    let created = false;
    for (const it of items) created = ensure(it, v) || created;
    if (ctx.reduced) for (const o of objs.values()) { Object.assign(o, targetOf(o)); place(o); }
    drawFlow(v);
    paintMachine();
    placeShards(lastT);
    const nb = bounds();
    if (Math.abs(nb.minX - box.minX) > 0.3 || Math.abs(nb.maxX - box.maxX) > 0.3) { box = nb; ctx.retarget?.("lv-m3-menengah"); }
    if (created) ctx.compile();
    ctx.invalidate();
  }

  void document.fonts.load(`700 64px ${font["font-display"]}`).then(() => { fontsReady = true; if (view) apply(view); }, () => undefined);

  // Dihitung sekali per apply (pose dipanggil tiap frame). Ruang output selalu disediakan, jadi kamera tidak
  // berpindah saat koin baru keluar dari mesin di tengah peleburan.
  let box = { minX: -3.7, maxX: 3.8, minY: -2.9, maxY: MINER.y + 0.5 };
  function bounds() {
    let minX = -3.7, maxX = 3.8;
    for (const it of items) for (const q of [it.from, it.to]) if (q.r > 0.1) { minX = Math.min(minX, q.x - q.r); maxX = Math.max(maxX, q.x + q.r); }
    return { minX, maxX, minY: -2.9, maxY: MINER.y + 0.5 };
  }

  function pose(): RoomPose {
    const b = box;
    const portrait = ctx.portrait();
    const w = b.maxX - b.minX + 0.6, hgt = b.maxY - b.minY + 0.6;
    const dist = Math.max(10, w * (portrait ? 2.2 : 2.45), hgt * (portrait ? 3.3 : 3));
    const dir = new Vector3(-0.25, 0.14, 1).normalize().multiplyScalar(dist);
    const target = new Vector3((b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2 - dist * 0.13, 0);
    return { pos: MACHINE_ORIGIN.clone().add(target).add(dir), target: MACHINE_ORIGIN.clone().add(target) };
  }

  return {
    id: "lv-m3-menengah",
    group,
    pose,
    update(t) {
      const dt = Math.min(1 / 20, Math.max(0, t - lastT));
      lastT = t;
      if (start === null && view?.buildKey) start = t;
      if (start !== null && p < 1) p = Math.min(1, (t - start) / DURATION);
      const follow = 1 - Math.exp(-dt * 12); // mengejar posisi target tanpa pantulan
      for (const o of objs.values()) {
        const target = targetOf(o);
        o.x += (target.x - o.x) * follow;
        o.y += (target.y - o.y) * follow;
        o.r += (target.r - o.r) * follow;
        place(o);
      }
      paintMachine();
      placeShards(t);
      core.rotation.set(t * 0.4, t * 0.6, 0);
    },
    anchors(project) {
      const out = new Map<string, Anchor>();
      const at = (x: number, y: number) => project(group.localToWorld(new Vector3(x, y, 0)));
      out.set("mesin", at(MACHINE.x, -MACHINE.half - 0.35));
      out.set("fee", at(MINER.x, MINER.y + 0.55));
      for (const o of objs.values()) if (o.r > 0.2) out.set(o.item.key, at(o.x, o.y + o.r + 0.1)); // koin yang sedang lahir/dilebur tanpa label
      return out;
    },
    pick(ray: Raycaster) {
      const hit = ray.intersectObjects([...[...objs.values()].map((o) => o.coin.hit), machineHit, minerHit], false)[0];
      return (hit?.object.userData.key as string | undefined) ?? null;
    },
    apply,
    dispose() {
      for (const o of objs.values()) o.coin.dispose();
      disposeTree(group);
      kit.dispose();
    },
  };
}
