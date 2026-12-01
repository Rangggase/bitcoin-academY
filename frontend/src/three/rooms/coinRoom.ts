// Ruang Modul 3 Pemula: setiap UTXO adalah satu koin 3D dengan nilainya (sat) di muka koin dan glif dari txid-nya.
// Tiga susunan: "pisah" (koin satu per satu), "tumpuk" (saldo = tumpukan koin, bukan satu angka), dan "bayar" (koin
// terpilih pindah UTUH ke input; output baru keluar di sisi lain; fee berupa serpihan, bukan koin). Koin di mempool
// (0 konfirmasi) bergaris tepi putus-putus dan tembus pandang. Hanya data publik yang sampai ke sini.
import {
  BufferGeometry, CanvasTexture, CircleGeometry, CylinderGeometry, Group, LineBasicMaterial, LineSegments, type Material, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, Raycaster, SRGBColorSpace, TetrahedronGeometry, TorusGeometry, Vector3,
} from "three";
import { color as C, font } from "../../design/tokens";
import { glyphFromHash } from "../../design/glyph";
import { type Bounds, type PlacedCoin, coinBounds, coinLayout, coinThickness, GROUP_X } from "../data/coins";
import type { CoinView } from "../data/levelViews";
import { disposeTree } from "../engine/dispose";
import { type Anchor, type Room, type RoomContext, type RoomPose, col } from "../engine/director";

export const COIN_ORIGIN = new Vector3(0, 0, 80);
// Pegas objek fisik (docs/design-spec.md: kekakuan 170, redaman 26).
const STIFF = 170;
const DAMP = 26;

export interface CoinRoom extends Room { apply(v: CoinView): void }

interface Spring { x: number; v: number; to: number }
interface Live {
  key: string;
  sig: string; // berubah → bahan digambar ulang
  p: PlacedCoin;
  g: Group; // posisi + skala jari-jari
  tilt: Group; // rotasi tegak/rebah
  body: Mesh | null;
  mats: Material[];
  hit: Mesh;
  shards: Group | null;
  s: { x: Spring; y: Spring; z: Spring; r: Spring; tilt: Spring };
}

const spring = (x: number): Spring => ({ x, v: 0, to: x });
function stepSpring(s: Spring, dt: number): boolean {
  s.v += ((s.to - s.x) * STIFF - s.v * DAMP) * dt;
  s.x += s.v * dt;
  if (Math.abs(s.to - s.x) < 0.001 && Math.abs(s.v) < 0.01) { s.x = s.to; s.v = 0; return false; }
  return true;
}
const fmt = (n: number) => n.toLocaleString("id-ID");

/** Muka koin: nilai asli (sat) dan glif txid, digambar ke kanvas 2D. Tidak pernah memuat data rahasia. */
function faceTexture(value: number, sub: string, txid: string | null, accent: string): CanvasTexture {
  const S = 256;
  const cv = document.createElement("canvas");
  cv.width = cv.height = S;
  const g = cv.getContext("2d")!;
  if (txid) {
    g.save();
    g.translate(S / 2, S / 2);
    g.scale(2.3, 2.3);
    g.translate(-50, -50);
    g.strokeStyle = accent;
    g.globalAlpha = 0.28;
    g.lineWidth = 1;
    g.stroke(new Path2D(glyphFromHash(txid).path));
    g.restore();
  }
  const text = fmt(value);
  let size = 64;
  g.textAlign = "center";
  g.textBaseline = "middle";
  do { g.font = `700 ${size}px ${font["font-display"]}`; size -= 2; } while (g.measureText(text).width > S * 0.8 && size > 16);
  g.lineWidth = 8;
  g.strokeStyle = C["bg-void"];
  g.strokeText(text, S / 2, S / 2 - 8);
  g.fillStyle = C["text-high"];
  g.fillText(text, S / 2, S / 2 - 8);
  g.font = `600 26px ${font["font-display"]}`;
  g.strokeText(sub, S / 2, S / 2 + 44);
  g.fillStyle = accent;
  g.fillText(sub, S / 2, S / 2 + 44);
  const t = new CanvasTexture(cv);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function createCoinRoom(ctx: RoomContext): CoinRoom {
  const group = new Group();
  group.position.copy(COIN_ORIGIN);
  const live = new Map<string, Live>();
  let view: CoinView | null = null;
  let bounds: Bounds = coinBounds([]); // dihitung sekali per apply (pose dan anchor dipanggil tiap frame)
  let thick = 0.3;
  let lastT = 0;
  let fontsReady = false;

  // Geometri dipakai bersama semua koin (jari-jari 1, tebal 1; diskalakan per koin).
  const geo = {
    body: new CylinderGeometry(1, 1, 1, 64, 1).rotateX(Math.PI / 2), // sumbu koin = z (muka menghadap kamera)
    ring: new TorusGeometry(0.97, 0.035, 8, 72),
    dash: new TorusGeometry(0.97, 0.035, 6, 5, (Math.PI * 2) / 24),
    face: new CircleGeometry(0.86, 48),
    hit: new CylinderGeometry(1.05, 1.05, 1, 16).rotateX(Math.PI / 2),
    shard: new TetrahedronGeometry(0.16),
  };
  const guides = new Group();
  group.add(guides);

  const accentOf = (p: PlacedCoin, conf: number): keyof typeof C =>
    p.role === "pay" ? "cyan-mid" : p.role === "change" ? "success" : p.group === "input" ? "btc-orange" : conf === 0 ? "warning" : "cyan-core";

  function make(p: PlacedCoin, conf: number, txid: string | null, from: Vector3 | null, sig: string): Live {
    const g = new Group(), tilt = new Group();
    g.add(tilt);
    const mats: Material[] = [];
    const accent = accentOf(p, conf);
    const pending = p.role === "coin" && conf === 0;
    let body: Mesh | null = null, shards: Group | null = null;
    if (p.role === "fee") {
      // Fee bukan koin: serpihan yang pergi ke penambang (jumlah serpihan hanya ilustrasi).
      shards = new Group();
      const m = new MeshBasicMaterial({ color: col("btc-orange").multiplyScalar(1.5), toneMapped: false, fog: false });
      mats.push(m);
      for (let i = 0; i < 7; i++) {
        const s = new Mesh(geo.shard, m);
        const a = (i / 7) * Math.PI * 2;
        s.position.set(Math.cos(a) * (i === 0 ? 0 : 0.65), Math.sin(a) * (i === 0 ? 0 : 0.55), (i % 3) * 0.15);
        s.rotation.set(i, i * 1.7, i * 0.6);
        shards.add(s);
      }
      tilt.add(shards);
    } else {
      const dim = p.muted ? 0.45 : 1;
      const bm = new MeshStandardMaterial({ color: col("teal-dim").multiplyScalar(0.9 * dim), emissive: col("teal-dim").multiplyScalar(0.22 * dim), roughness: 0.5, metalness: 0.15, flatShading: true, fog: false, transparent: pending || (p.muted && !p.flat), opacity: pending ? (p.flat ? 0.75 : 0.45) : p.muted && !p.flat ? 0.6 : 1 });
      body = new Mesh(geo.body, bm);
      tilt.add(body);
      const rm = new MeshBasicMaterial({ color: col(accent).multiplyScalar(p.muted ? 0.45 : 1.25), toneMapped: false, fog: false });
      mats.push(bm, rm);
      for (const side of [1, -1]) {
        const holder = new Group();
        holder.userData.side = side;
        if (pending) for (let i = 0; i < 12; i++) { const d = new Mesh(geo.dash, rm); d.rotation.z = (i / 12) * Math.PI * 2; holder.add(d); }
        else holder.add(new Mesh(geo.ring, rm));
        tilt.add(holder);
      }
      const fm = new MeshBasicMaterial({ map: faceTexture(p.value, p.role === "coin" ? (pending ? "sat · mempool" : "sat") : "sat · BARU", txid, C[accent]), transparent: true, depthWrite: false, toneMapped: false, fog: false, color: col("text-high").multiplyScalar(p.muted ? 0.5 : 1.1) });
      mats.push(fm);
      const face = new Mesh(geo.face, fm);
      face.userData.face = true;
      tilt.add(face);
    }
    const hm = new MeshBasicMaterial({ visible: false });
    mats.push(hm);
    const hit = new Mesh(geo.hit, hm);
    hit.userData.key = p.key;
    tilt.add(hit);
    group.add(g);
    const start = from ?? new Vector3(p.x, p.y + (ctx.reduced ? 0 : 3), p.z);
    return { key: p.key, sig, p, g, tilt, body, mats, hit, shards, s: { x: spring(start.x), y: spring(start.y), z: spring(start.z), r: spring(from ? 0.05 : p.r), tilt: spring(p.flat ? 1 : 0) } };
  }

  function remove(l: Live) {
    group.remove(l.g);
    for (const m of l.mats) { (m as MeshBasicMaterial).map?.dispose(); m.dispose(); } // geometri dipakai bersama: jangan dibuang di sini
    live.delete(l.key);
  }

  function place(l: Live) {
    const { x, y, z, r, tilt } = l.s;
    l.g.position.set(x.x, y.x, z.x);
    const R = Math.max(0.01, r.x);
    const T = thick;
    l.tilt.rotation.x = -tilt.x * Math.PI / 2;
    if (l.shards) { l.shards.scale.setScalar(R / 0.45); l.hit.scale.set(R * 1.6, R * 1.6, 0.6); return; }
    l.body?.scale.set(R, R, T);
    l.hit.scale.set(R, R, T * 1.2);
    for (const c of l.tilt.children) {
      if (c.userData.side) { c.visible = c.userData.side === 1 || tilt.x > 0.02; /* tegak: tepi belakang tidak terlihat */ c.scale.set(R, R, 1); c.position.z = (c.userData.side as number) * (T / 2 - 0.02); }
      else if (c.userData.face) { c.scale.set(R, R, 1); c.position.z = T / 2 + 0.012; }
    }
  }

  function retargetSprings(l: Live) {
    l.s.x.to = l.p.x; l.s.y.to = l.p.y; l.s.z.to = l.p.z; l.s.r.to = l.p.r; l.s.tilt.to = l.p.flat ? 1 : 0;
    if (ctx.reduced) for (const s of Object.values(l.s)) { s.x = s.to; s.v = 0; }
    place(l);
  }

  function drawGuides(v: CoinView) {
    disposeTree(guides);
    guides.clear();
    if (v.mode !== "bayar") return;
    // Panah dompet → input → output: arah koin, bukan jarak atau waktu.
    const pts: Vector3[] = [];
    const arrow = (x: number) => pts.push(new Vector3(x - 0.12, 0.22, 0), new Vector3(x + 0.12, 0, 0), new Vector3(x - 0.12, -0.22, 0), new Vector3(x + 0.12, 0, 0));
    arrow((GROUP_X.dompet + GROUP_X.input) / 2);
    if (v.plan) arrow((GROUP_X.input + GROUP_X.output) / 2);
    if (v.plan && v.plan.fee > 0) pts.push(new Vector3(-0.2, -1.2, 0), new Vector3(0, -1.32, 0), new Vector3(0.2, -1.2, 0), new Vector3(0, -1.32, 0)); // fee turun ke penambang
    guides.add(new LineSegments(new BufferGeometry().setFromPoints(pts), new LineBasicMaterial({ color: col("cyan-mid"), transparent: true, opacity: 0.8, fog: false })));
  }

  function apply(v: CoinView) {
    const modeChanged = view?.mode !== v.mode;
    const prevBounds = view ? bounds : null;
    view = v;
    const placed = coinLayout(v);
    thick = v.mode === "tumpuk" ? coinThickness(v.coins.length) : 0.36;
    const keys = new Set(placed.map((p) => p.key));
    for (const l of [...live.values()]) if (!keys.has(l.key)) remove(l);
    let created = false;
    for (const p of placed) {
      const c = v.coins.find((x) => `coin:${x.id}` === p.key);
      const conf = c?.confirmations ?? 1;
      const sig = `${p.value}|${conf > 0}|${p.muted}|${p.flat && (p.muted || conf === 0)}|${accentOf(p, conf)}|${fontsReady}`;
      const ex = live.get(p.key);
      if (ex && ex.sig === sig) { ex.p = p; retargetSprings(ex); continue; }
      const l = make(p, conf, c?.txid ?? null, p.role === "coin" ? null : new Vector3(GROUP_X.input, 0, 0), sig); // output lahir dari input
      if (ex) { l.s = ex.s; remove(ex); } // bahan berganti, gerak diteruskan
      live.set(p.key, l);
      created = true;
      retargetSprings(l);
    }
    drawGuides(v);
    const b = coinBounds(placed);
    bounds = b;
    const resized = !prevBounds || Math.abs(b.maxX - b.minX - (prevBounds.maxX - prevBounds.minX)) > 0.5 || Math.abs(b.maxY - b.minY - (prevBounds.maxY - prevBounds.minY)) > 0.5;
    if (modeChanged || resized) ctx.retarget?.("lv-m3-pemula");
    if (created) ctx.compile();
    ctx.invalidate();
  }

  // Huruf display dimuat lazy; gambar ulang muka koin sekali setelah huruf siap.
  void document.fonts.load(`700 64px ${font["font-display"]}`).then(() => { fontsReady = true; if (view) apply(view); }, () => undefined);

  function pose(): RoomPose {
    const b = bounds;
    const bayar = view?.mode === "bayar", tumpuk = view?.mode === "tumpuk", portrait = ctx.portrait();
    const minX = bayar ? -3.8 : b.minX, maxX = bayar ? 3.8 : b.maxX;
    const minY = bayar ? -3.2 : b.minY, maxY = bayar ? 2.7 : b.maxY;
    const w = maxX - minX + 0.6, hgt = maxY - minY + 0.9;
    // Kolom Visual sempit dan bagian bawahnya tertutup kendali: kamera menjauh, target rendah agar koin tampil di atas.
    const dist = Math.max(tumpuk ? 10.5 : 9, w * (portrait ? 2.2 : 2.5), hgt * (portrait ? 3.3 : 3));
    const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
    // Dilihat agak dari samping-atas supaya tebal koin terlihat; tumpukan dilihat lebih dari atas.
    const up = tumpuk ? 0.42 : 0.16, side = tumpuk ? 0.12 : bayar ? -0.22 : -0.45;
    const dir = new Vector3(side, up, 1).normalize().multiplyScalar(dist);
    const target = new Vector3(cx, cy - dist * 0.13, 0);
    return { pos: COIN_ORIGIN.clone().add(target).add(dir), target: COIN_ORIGIN.clone().add(target) };
  }

  return {
    id: "lv-m3-pemula",
    group,
    pose,
    update(t) {
      const dt = Math.min(1 / 30, Math.max(0, t - lastT));
      lastT = t;
      for (const l of live.values()) {
        let moving = false;
        for (const s of Object.values(l.s)) moving = stepSpring(s, dt) || moving;
        if (moving) place(l);
        if (l.shards) l.shards.rotation.z = t * 0.6;
      }
    },
    anchors(project) {
      const out = new Map<string, Anchor>();
      for (const l of live.values()) {
        const r = l.s.r.x;
        const off = l.shards ? new Vector3(0, -1.35, 0) : l.p.flat ? new Vector3(r + 0.15, 0, 0) : new Vector3(0, r + 0.12, 0);
        out.set(l.key, project(group.localToWorld(l.g.position.clone().add(off))));
      }
      if (view?.mode === "bayar") {
        for (const k of ["dompet", "input"] as const) out.set(`group:${k}`, project(group.localToWorld(new Vector3(GROUP_X[k], 1.45, 0))));
      } else out.set("total", project(group.localToWorld(new Vector3(0, bounds.maxY + 0.5, 0))));
      return out;
    },
    pick(ray: Raycaster) {
      const hit = ray.intersectObjects([...live.values()].map((l) => l.hit), false)[0];
      return (hit?.object.userData.key as string | undefined) ?? null;
    },
    apply,
    dispose() {
      disposeTree(group);
      for (const g of Object.values(geo)) g.dispose();
    },
  };
}
