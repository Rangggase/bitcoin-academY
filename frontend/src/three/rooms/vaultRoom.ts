// Ruang Modul 2 Expert: "brankas".
//  - Multisig: tiga kunci (Alice, Bob, Carol; glif = SHA-256 kunci PUBLIK) dan satu pintu brankas dengan m lubang kunci.
//    Menandatangani = kunci mendapat token tanda tangan; Combiner = kunci masuk ke lubang menurut urutan skrip;
//    Finalizer dengan tanda tangan valid = kunci diputar dan pintu berayun terbuka. Tanda tangan rusak = lubang merah.
//  - Schnorr & Taproot: penggabungan kunci. Tiga kunci menunjuk ke kunci internal P (ILUSTRASI MuSig2); pohon skrip
//    (daun A, daun B → akar Merkle) dan P di-hash menjadi tweak t; P + t·G = Q, satu-satunya yang tampak di rantai.
// Tidak ada kunci privat di sini: hanya hash glif dari kunci publik.
import {
  BoxGeometry, BufferGeometry, CylinderGeometry, Float32BufferAttribute, Group, LineBasicMaterial, LineDashedMaterial, LineLoop, LineSegments, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, OctahedronGeometry, Raycaster, SphereGeometry, TorusGeometry, Vector3,
} from "three";
import { glyphFromHash } from "../../design/glyph";
import type { ColorToken } from "../../design/tokens";
import type { VaultView, VaultWho } from "../data/levelViews";
import { DOOR, TAP, type VaultLayout, keyHome, vaultLayout } from "../data/vault";
import { disposeTree } from "../engine/dispose";
import { type Anchor, type Room, type RoomContext, type RoomPose, col } from "../engine/director";

export const VAULT_ORIGIN = new Vector3(-140, 0, 80);
const BOX = { minX: -4.9, maxX: 3.5, minY: -2.8, maxY: 2.7 };
const OPEN_ANGLE = -0.95; // pintu berayun ke arah kamera, engsel di kiri
const HINGE_X = DOOR.x - DOOR.r;
const WHO: VaultWho[] = ["Alice", "Bob", "Carol"];

export interface VaultRoom extends Room { apply(v: VaultView): void }

interface KeyObj {
  who: VaultWho;
  g: Group;
  ringMat: MeshBasicMaterial;
  shaft: Group;
  shaftMat: MeshBasicMaterial;
  token: Mesh;
  glyph: LineLoop | null;
  glyphHash: string;
  hit: Mesh;
  cur: { x: number; y: number; z: number; rot: number; turn: number };
  tgt: { x: number; y: number; z: number; rot: number; turn: number };
}

export function createVaultRoom(ctx: RoomContext): VaultRoom {
  const group = new Group();
  group.position.copy(VAULT_ORIGIN);
  const basic = (k: ColorToken, gain = 1, extra: Partial<MeshBasicMaterial> = {}) => Object.assign(new MeshBasicMaterial({ color: col(k).multiplyScalar(gain), toneMapped: false, fog: false }), extra);
  const tint = (m: MeshBasicMaterial | LineBasicMaterial, k: ColorToken, gain = 1) => { m.color.copy(col(k)).multiplyScalar(gain); };
  const glyphLoop = (hash: string, r: number, k: ColorToken, gain = 1.3) => {
    const pts = glyphFromHash(hash).points.flatMap(([x, y]) => [((x - 50) / 50) * r, -((y - 50) / 50) * r, 0]);
    const geo = new BufferGeometry();
    geo.setAttribute("position", new Float32BufferAttribute(pts, 3));
    return new LineLoop(geo, new LineBasicMaterial({ color: col(k).multiplyScalar(gain), toneMapped: false, fog: false }));
  };

  let view: VaultView | null = null;
  let lay: VaultLayout | null = null;
  let lastT = 0;

  // ================= Multisig: pintu brankas =================
  const msG = new Group();
  group.add(msG);
  const frame = new Mesh(new TorusGeometry(DOOR.r + 0.16, 0.09, 12, 72), basic("teal-dim", 0.8));
  frame.position.set(DOOR.x, DOOR.y, -0.05);
  const insideMat = basic("btc-orange", 1.8);
  const inside = new Mesh(new OctahedronGeometry(0.5), insideMat);
  inside.position.set(DOOR.x, DOOR.y, -0.7);
  const back = new Mesh(new CylinderGeometry(DOOR.r + 0.1, DOOR.r + 0.1, 0.05, 64), new MeshStandardMaterial({ color: 0x0b0710, roughness: 0.9 }));
  back.rotation.x = Math.PI / 2;
  back.position.set(DOOR.x, DOOR.y, -1.0);
  msG.add(frame, inside, back);

  const pivot = new Group(); // engsel pintu
  pivot.position.set(HINGE_X, DOOR.y, 0);
  msG.add(pivot);
  const door = new Group();
  door.position.set(DOOR.r, 0, 0);
  pivot.add(door);
  const body = new Mesh(new CylinderGeometry(DOOR.r, DOOR.r, 0.24, 64), new MeshStandardMaterial({ color: 0x241a2c, roughness: 0.45, metalness: 0.55 }));
  body.rotation.x = Math.PI / 2;
  const rimMat = basic("cyan-mid", 0.9);
  const rim = new Mesh(new TorusGeometry(DOOR.r, 0.06, 10, 72), rimMat);
  rim.position.z = 0.13;
  const wheel = new Group(); // roda pengunci: berputar saat pintu dibuka
  wheel.position.z = 0.14;
  const spokeMat = basic("teal-dim", 1.1);
  for (let i = 0; i < 6; i++) {
    const s = new Mesh(new BoxGeometry(DOOR.r * 1.55, 0.05, 0.03), spokeMat);
    s.rotation.z = (i / 6) * Math.PI;
    wheel.add(s);
  }
  wheel.add(new Mesh(new TorusGeometry(DOOR.r * 0.42, 0.035, 8, 48), spokeMat));
  const doorHit = new Mesh(new CylinderGeometry(DOOR.r, DOOR.r, 0.3, 24), new MeshBasicMaterial({ visible: false }));
  doorHit.rotation.x = Math.PI / 2;
  doorHit.userData.key = "door";
  door.add(body, rim, wheel, doorHit);

  // Lubang kunci (maksimal 3), menempel pada pintu.
  const slots = Array.from({ length: 3 }, () => {
    const mat = basic("teal-dim", 1);
    const ring = new Mesh(new TorusGeometry(0.3, 0.045, 8, 32), mat);
    const hole = new Mesh(new CylinderGeometry(0.26, 0.26, 0.02, 24), basic("bg-void", 1));
    hole.rotation.x = Math.PI / 2;
    const g = new Group();
    g.add(ring, hole);
    g.position.z = 0.16;
    door.add(g);
    return { g, mat };
  });

  // ================= Kunci (dipakai kedua mode) =================
  const shaftGeo = new BoxGeometry(1.0, 0.075, 0.075);
  const toothGeo = new BoxGeometry(0.07, 0.2, 0.06);
  const tokenGeo = new OctahedronGeometry(0.13);
  const keys: KeyObj[] = WHO.map((who, i) => {
    const g = new Group();
    const ringMat = basic("cyan-mid", 1);
    const ring = new Mesh(new TorusGeometry(0.42, 0.04, 10, 48), ringMat);
    const shaftMat = basic("cyan-mid", 0.8);
    const shaft = new Group();
    const bar = new Mesh(shaftGeo, shaftMat);
    bar.position.x = 0.92;
    const t1 = new Mesh(toothGeo, shaftMat); t1.position.set(1.22, -0.12, 0);
    const t2 = new Mesh(toothGeo, shaftMat); t2.position.set(1.36, -0.1, 0); t2.scale.y = 0.7;
    shaft.add(bar, t1, t2);
    const token = new Mesh(tokenGeo, basic("btc-orange", 1.7));
    token.position.set(0, 0.62, 0);
    const hit = new Mesh(new BoxGeometry(1.9, 1.0, 0.4), new MeshBasicMaterial({ visible: false }));
    hit.position.x = 0.45;
    hit.userData.key = `key:${who}`;
    g.add(ring, shaft, token, hit);
    group.add(g);
    const h0 = keyHome(i);
    const st = { x: h0.x, y: h0.y, z: 0.4, rot: 0, turn: 0 };
    return { who, g, ringMat, shaft, shaftMat, token, glyph: null, glyphHash: "", hit, cur: { ...st }, tgt: { ...st } };
  });

  // ================= Schnorr & Taproot =================
  const tapG = new Group();
  group.add(tapG);
  const nodeAt = (m: Mesh | Group, p: { x: number; y: number }) => { m.position.set(p.x, p.y, 0); tapG.add(m); return m; };
  const pRingMat = basic("cyan-core", 1.2);
  const pNode = nodeAt(new Group(), TAP.P) as Group;
  pNode.add(new Mesh(new TorusGeometry(0.5, 0.045, 10, 48), pRingMat));
  const qRingMat = basic("btc-orange", 1.5);
  const qNode = nodeAt(new Group(), TAP.Q) as Group;
  qNode.add(new Mesh(new TorusGeometry(0.64, 0.07, 12, 56), qRingMat));
  const tMat = basic("warning", 1.3);
  const tNode = nodeAt(new Mesh(new OctahedronGeometry(0.22), tMat), TAP.t);
  const rootMat = basic("cyan-mid", 1.1);
  const rootNode = nodeAt(new Mesh(new BoxGeometry(0.3, 0.3, 0.3), rootMat), TAP.root);
  const aMat = basic("cyan-mid", 1.1), bMat = basic("cyan-mid", 1.1);
  const leafA = nodeAt(new Mesh(new BoxGeometry(0.62, 0.36, 0.14), aMat), TAP.A);
  const leafB = nodeAt(new Mesh(new BoxGeometry(0.62, 0.36, 0.14), bMat), TAP.B);
  const hitBox = (key: string, p: { x: number; y: number }, s: number) => { const m = new Mesh(new BoxGeometry(s, s, 0.4), new MeshBasicMaterial({ visible: false })); m.userData.key = key; return nodeAt(m, p); };
  const tapHits = [hitBox("P", TAP.P, 1.1), hitBox("Q", TAP.Q, 1.4), hitBox("A", TAP.A, 0.8), hitBox("B", TAP.B, 0.8), hitBox("t", TAP.t, 0.6), hitBox("root", TAP.root, 0.6)];
  let pGlyph: LineLoop | null = null, qGlyph: LineLoop | null = null, pHash = "", qHash = "";

  const edge = (a: { x: number; y: number }, b: { x: number; y: number }) => {
    const mat = new LineBasicMaterial({ color: col("cyan-mid"), transparent: true, opacity: 0.9, fog: false });
    const l = new LineSegments(new BufferGeometry().setFromPoints([new Vector3(a.x, a.y, 0), new Vector3(b.x, b.y, 0)]), mat);
    tapG.add(l);
    return { l, mat, a, b };
  };
  const E = {
    PQ: edge({ x: TAP.P.x + 0.5, y: TAP.P.y }, { x: TAP.Q.x - 0.64, y: TAP.Q.y }),
    Pt: edge(TAP.P, TAP.t),
    tQ: edge(TAP.t, TAP.Q),
    rt: edge(TAP.root, TAP.t),
    Ar: edge(TAP.A, TAP.root),
    Br: edge(TAP.B, TAP.root),
  };
  // Garis putus-putus ILUSTRASI: tiga kunci → P (MuSig2). Bukan perhitungan nyata di widget.
  const musigMat = new LineDashedMaterial({ color: col("warning"), dashSize: 0.14, gapSize: 0.1, transparent: true, opacity: 0.75, fog: false });
  const musig = new LineSegments(new BufferGeometry(), musigMat);
  tapG.add(musig);
  const spark = new Mesh(new SphereGeometry(0.09, 12, 12), basic("btc-orange", 2.2));
  tapG.add(spark);

  // ================= Terapkan =================
  const keyLocal = (x: number, z: number, angle: number) => {
    // Titik yang menempel pada pintu diputar bersama engsel.
    const dx = x - HINGE_X;
    return { x: HINGE_X + dx * Math.cos(angle) + z * Math.sin(angle), z: -dx * Math.sin(angle) + z * Math.cos(angle) };
  };
  let doorCur = 0, doorTgt = 0, wheelCur = 0, wheelTgt = 0;

  function setGlyph(k: KeyObj, hash: string) {
    if (k.glyphHash === hash) return;
    if (k.glyph) { k.g.remove(k.glyph); disposeTree(k.glyph); }
    k.glyph = glyphLoop(hash, 0.36, "cyan-core");
    k.glyphHash = hash;
    k.g.add(k.glyph);
  }

  function apply(v: VaultView) {
    const prevMode = view?.mode;
    view = v;
    const multisig = v.mode === "multisig";
    msG.visible = multisig;
    tapG.visible = !multisig;
    lay = vaultLayout(v);
    for (const k of keys) {
      const kv = v.keys.find((x) => x.who === k.who);
      if (kv) setGlyph(k, kv.glyph);
      k.g.visible = !!kv;
    }

    if (multisig) {
      slots.forEach((s, i) => {
        const sp = lay!.slots[i];
        s.g.visible = !!sp;
        if (!sp) return;
        s.g.position.set(sp.x - DOOR.x, sp.y - DOOR.y, 0.16);
        tint(s.mat, sp.bad ? "danger" : sp.filled ? (lay!.open ? "success" : "btc-orange") : "teal-dim", sp.filled ? 1.6 : 1.1);
      });
      tint(rimMat, lay.lock === "rusak" ? "danger" : lay.lock === "terbuka" ? "success" : lay.lock === "siap" ? "btc-orange" : "cyan-mid", lay.lock === "terkunci" ? 0.8 : 1.4);
      doorTgt = lay.open ? OPEN_ANGLE : 0;
      wheelTgt = lay.open ? Math.PI / 2 : 0;
      inside.visible = lay.open;
      for (const k of keys) {
        const p = lay.keys.find((x) => x.who === k.who);
        if (!p) continue;
        const inSlot = p.state === "slot";
        k.tgt = { x: p.x, y: p.y, z: inSlot ? 0.62 : 0.4, rot: inSlot ? Math.PI / 2 : 0, turn: inSlot && lay.open ? -Math.PI / 2 : 0 };
        k.token.visible = p.state !== "diam";
        tint(k.ringMat, p.bad ? "danger" : p.state === "slot" ? (lay.open ? "success" : "btc-orange") : p.state === "diam" ? "cyan-mid" : p.state === "cadangan" ? "teal-dim" : "btc-orange", p.state === "cadangan" ? 1 : 1.3);
        tint(k.shaftMat, p.bad ? "danger" : p.state === "cadangan" ? "teal-dim" : "cyan-mid", 0.85);
        k.shaft.visible = true;
      }
    } else {
      // Mode Taproot: kunci berbaris di kiri, menunjuk ke P (ILUSTRASI MuSig2).
      keys.forEach((k, i) => {
        k.tgt = { x: -4.25, y: 2.15 - i * 1.1, z: 0.3, rot: 0, turn: 0 };
        k.token.visible = false;
        tint(k.ringMat, "cyan-mid", 0.9);
        tint(k.shaftMat, "warning", 0.7);
      });
      const pts: Vector3[] = [];
      keys.forEach((_, i) => pts.push(new Vector3(-4.25 + 1.45, 2.15 - i * 1.1, 0), new Vector3(TAP.P.x - 0.5, TAP.P.y + (1 - i) * 0.18, 0)));
      musig.geometry.dispose();
      musig.geometry = new BufferGeometry().setFromPoints(pts);
      musig.computeLineDistances();
      const t = v.tap;
      if (t) {
        if (t.glyphP !== pHash) { if (pGlyph) { pNode.remove(pGlyph); disposeTree(pGlyph); } pGlyph = glyphLoop(t.glyphP, 0.42, "cyan-core"); pNode.add(pGlyph); pHash = t.glyphP; }
        if (t.glyphQ !== qHash) { if (qGlyph) { qNode.remove(qGlyph); disposeTree(qGlyph); } qGlyph = glyphLoop(t.glyphQ, 0.54, "btc-orange", 1.6); qNode.add(qGlyph); qHash = t.glyphQ; }
      }
      const tree = !!t?.withTree;
      const script = tree && v.path === "skrip";
      for (const m of [rootNode, leafA, leafB, E.rt.l, E.Ar.l, E.Br.l]) m.visible = tree;
      const hi = (e: { mat: LineBasicMaterial }, on: boolean, k: ColorToken = "cyan-mid") => { tint(e.mat, on ? k : "teal-dim", on ? 1.5 : 0.8); e.mat.opacity = on ? 0.95 : 0.35; };
      hi(E.PQ, !script, "btc-orange");
      hi(E.Pt, true);
      hi(E.tQ, true, "warning");
      hi(E.rt, script);
      hi(E.Ar, script);
      hi(E.Br, false);
      tint(aMat, script ? "cyan-core" : "cyan-mid", script ? 1.6 : 0.9);
      tint(bMat, script ? "teal-dim" : "cyan-mid", script ? 0.5 : 0.9);
      tint(rootMat, script ? "cyan-core" : "cyan-mid", script ? 1.4 : 0.9);
      tint(qRingMat, t && !t.ok ? "danger" : "btc-orange", 1.5);
    }

    if (ctx.reduced) {
      for (const k of keys) k.cur = { ...k.tgt };
      doorCur = doorTgt;
      wheelCur = wheelTgt;
    }
    if (prevMode !== undefined && prevMode !== v.mode) ctx.retarget?.("lv-m2-expert");
    place(lastT);
    ctx.compile();
    ctx.invalidate();
  }

  function place(t: number) {
    pivot.rotation.y = doorCur;
    wheel.rotation.z = wheelCur;
    const inDoor = view?.mode === "multisig";
    for (const k of keys) {
      const c = k.cur;
      // Kunci di lubang ikut berayun bersama pintu.
      const slotted = inDoor && c.rot > 0.5;
      const w = slotted ? keyLocal(c.x, c.z, doorCur) : { x: c.x, z: c.z };
      k.g.position.set(w.x, c.y, w.z);
      k.g.rotation.set(0, slotted ? doorCur : 0, c.turn);
      k.shaft.rotation.y = c.rot;
      k.token.rotation.set(t * 0.9, t * 1.3, 0);
    }
    inside.scale.setScalar(0.4 + 0.6 * Math.min(1, Math.abs(doorCur / OPEN_ANGLE)));
    inside.rotation.set(t * 0.5, t * 0.7, 0);
    tNode.rotation.set(t * 0.6, t * 0.9, 0);
    // Percikan berjalan di sepanjang jalur yang dipilih (Taproot).
    if (view?.mode === "taproot") {
      const script = !!view.tap?.withTree && view.path === "skrip";
      const route = script ? [TAP.A, TAP.root, TAP.t, TAP.Q] : [TAP.P, TAP.Q];
      const u = ctx.reduced ? 1 : (t * 0.45) % 1;
      const seg = Math.min(route.length - 2, Math.floor(u * (route.length - 1)));
      const f = u * (route.length - 1) - seg;
      const a = route[seg], b = route[seg + 1];
      spark.position.set(a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f, 0.05);
      spark.visible = !ctx.reduced;
    }
  }

  function pose(): RoomPose {
    const portrait = ctx.portrait();
    const w = BOX.maxX - BOX.minX + 0.6, hgt = BOX.maxY - BOX.minY + 0.6;
    const dist = Math.max(10, w * (portrait ? 2.2 : 2.45), hgt * (portrait ? 3.3 : 3));
    const dir = new Vector3(-0.22, 0.12, 1).normalize().multiplyScalar(dist);
    const target = new Vector3((BOX.minX + BOX.maxX) / 2, (BOX.minY + BOX.maxY) / 2 - dist * 0.13, 0);
    return { pos: VAULT_ORIGIN.clone().add(target).add(dir), target: VAULT_ORIGIN.clone().add(target) };
  }

  const at = (project: (v: Vector3) => Anchor, x: number, y: number, z = 0) => project(group.localToWorld(new Vector3(x, y, z)));

  return {
    id: "lv-m2-expert",
    group,
    pose,
    update(t) {
      const dt = Math.min(1 / 20, Math.max(0, t - lastT));
      lastT = t;
      const f = 1 - Math.exp(-dt * 6);
      for (const k of keys) {
        const c = k.cur, g = k.tgt;
        c.x += (g.x - c.x) * f; c.y += (g.y - c.y) * f; c.z += (g.z - c.z) * f; c.rot += (g.rot - c.rot) * f;
        // Kunci diputar setelah duduk di lubang; pintu berayun setelah kunci diputar.
        const seated = Math.abs(g.x - c.x) + Math.abs(g.y - c.y) < 0.05;
        if (seated || g.turn === 0) c.turn += (g.turn - c.turn) * f;
      }
      const turned = keys.every((k) => Math.abs(k.tgt.turn - k.cur.turn) < 0.08);
      if (doorTgt === 0 || turned) { wheelCur += (wheelTgt - wheelCur) * f; if (Math.abs(wheelTgt - wheelCur) < 0.15 || doorTgt === 0) doorCur += (doorTgt - doorCur) * f * 0.8; }
      place(t);
    },
    anchors(project) {
      const out = new Map<string, Anchor>();
      const v = view;
      if (!v) return out;
      for (const k of keys) {
        if (!k.g.visible) continue;
        const p = k.g.position;
        const slotted = v.mode === "multisig" && lay?.keys.find((x) => x.who === k.who)?.state === "slot";
        out.set(`key:${k.who}`, at(project, p.x, slotted ? p.y + 0.62 : p.y - 0.72, p.z)); // di lubang: label di atas kepala kunci
      }
      if (v.mode === "multisig") {
        out.set("lock", at(project, DOOR.x, DOOR.y + DOOR.r + 0.38));
        if (lay?.open) out.set("inside", at(project, DOOR.x, DOOR.y - DOOR.r - 0.4, 0));
      } else {
        out.set("P", at(project, TAP.P.x, TAP.P.y + 0.72));
        out.set("Q", at(project, TAP.Q.x, TAP.Q.y + 0.9));
        out.set("t", at(project, TAP.t.x + 0.95, TAP.t.y + 0.05));
        out.set("musig", at(project, -3.3, 2.75));
        if (v.tap?.withTree) {
          out.set("root", at(project, TAP.root.x + 1.0, TAP.root.y));
          out.set("A", at(project, TAP.A.x, TAP.A.y - 0.45));
          out.set("B", at(project, TAP.B.x, TAP.B.y - 0.45));
        }
      }
      return out;
    },
    pick(ray: Raycaster) {
      const targets = view?.mode === "taproot" ? tapHits : [...keys.map((k) => k.hit), doorHit];
      const hit = ray.intersectObjects(targets, false)[0];
      return (hit?.object.userData.key as string | undefined) ?? null;
    },
    apply,
    dispose() {
      disposeTree(group);
    },
  };
}
