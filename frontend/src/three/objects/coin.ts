// Objek dasar "koin UTXO" yang dipakai ulang oleh ruang Modul 3 (Pemula: koin & saldo, Menengah: mesin transaksi).
// Muka koin memuat nilai sungguhan (sat) dan glif dari txid-nya; tidak pernah memuat data rahasia.
// Koin bersumbu z (muka menghadap kamera). layout(R, T, flat): jari-jari, tebal, dan 0 = tegak … 1 = rebah.
import {
  CanvasTexture, CircleGeometry, CylinderGeometry, Group, type Material, Mesh, MeshBasicMaterial, MeshStandardMaterial, SRGBColorSpace, TorusGeometry,
} from "three";
import { color as C, type ColorToken, font } from "../../design/tokens";
import { glyphFromHash } from "../../design/glyph";
import { col } from "../engine/director";

const fmt = (n: number) => n.toLocaleString("id-ID");

/** Muka koin: nilai asli (sat) dan glif txid, digambar ke kanvas 2D. */
export function faceTexture(value: number, sub: string, txid: string | null, accent: string): CanvasTexture {
  const S = 256;
  const cv = document.createElement("canvas");
  cv.width = cv.height = S;
  const g = cv.getContext("2d")!;
  if (txid && /^[0-9a-f]{64}$/i.test(txid)) {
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

export interface CoinLook {
  value: number;
  sub: string; // teks kecil di bawah nilai, mis. "sat", "sat · BARU"
  txid: string | null; // untuk glif; null = koin baru (belum punya txid sendiri)
  accent: ColorToken; // warna tepi
  pending?: boolean; // 0 konfirmasi: tepi putus-putus, tembus pandang
  muted?: boolean; // diredupkan
  solid?: boolean; // tetap padat walau redup (mis. di tumpukan)
}
export interface CoinObj {
  root: Group;
  hit: Mesh;
  layout(R: number, T: number, flat: number): void;
  /** Warna tepi baru (mis. sorotan) tanpa membangun ulang. */
  setAccent(k: ColorToken, gain?: number): void;
  dispose(): void;
}

export function coinKit() {
  // Geometri dipakai bersama semua koin (jari-jari 1, tebal 1; diskalakan per koin).
  const geo = {
    body: new CylinderGeometry(1, 1, 1, 64, 1).rotateX(Math.PI / 2),
    ring: new TorusGeometry(0.97, 0.035, 8, 72),
    dash: new TorusGeometry(0.97, 0.035, 6, 5, (Math.PI * 2) / 24),
    face: new CircleGeometry(0.86, 48),
    hit: new CylinderGeometry(1.05, 1.05, 1, 16).rotateX(Math.PI / 2),
  };

  function make(o: CoinLook, key: string): CoinObj {
    const root = new Group(), tilt = new Group();
    root.add(tilt);
    const mats: Material[] = [];
    const dim = o.muted ? 0.45 : 1;
    const see = o.pending || (o.muted && !o.solid);
    const bm = new MeshStandardMaterial({ color: col("teal-dim").multiplyScalar(0.9 * dim), emissive: col("teal-dim").multiplyScalar(0.22 * dim), roughness: 0.5, metalness: 0.15, flatShading: true, fog: false, transparent: see, opacity: o.pending ? (o.solid ? 0.75 : 0.45) : see ? 0.6 : 1 });
    const body = new Mesh(geo.body, bm);
    const rm = new MeshBasicMaterial({ color: col(o.accent).multiplyScalar(o.muted ? 0.45 : 1.25), toneMapped: false, fog: false });
    const fm = new MeshBasicMaterial({ map: faceTexture(o.value, o.sub, o.txid, C[o.accent]), transparent: true, depthWrite: false, toneMapped: false, fog: false, color: col("text-high").multiplyScalar(o.muted ? 0.5 : 1.1) });
    const hm = new MeshBasicMaterial({ visible: false });
    mats.push(bm, rm, fm, hm);
    tilt.add(body);
    const rims: Group[] = [];
    for (const side of [1, -1]) {
      const holder = new Group();
      holder.userData.side = side;
      if (o.pending) for (let i = 0; i < 12; i++) { const d = new Mesh(geo.dash, rm); d.rotation.z = (i / 12) * Math.PI * 2; holder.add(d); }
      else holder.add(new Mesh(geo.ring, rm));
      tilt.add(holder);
      rims.push(holder);
    }
    const face = new Mesh(geo.face, fm);
    tilt.add(face);
    const hit = new Mesh(geo.hit, hm);
    hit.userData.key = key;
    tilt.add(hit);
    return {
      root, hit,
      layout(R, T, flat) {
        const r = Math.max(0.01, R);
        tilt.rotation.x = (-flat * Math.PI) / 2;
        body.scale.set(r, r, T);
        hit.scale.set(r, r, T * 1.2);
        for (const h of rims) {
          h.visible = h.userData.side === 1 || flat > 0.02; // tegak: tepi belakang tidak terlihat (hemat draw call)
          h.scale.set(r, r, 1);
          h.position.z = (h.userData.side as number) * (T / 2 - 0.02);
        }
        face.scale.set(r, r, 1);
        face.position.z = T / 2 + 0.012;
      },
      setAccent(k, gain = 1.25) { rm.color = col(k).multiplyScalar(gain); },
      dispose() { fm.map?.dispose(); for (const m of mats) m.dispose(); },
    };
  }
  return { make, hitGeometry: geo.hit, dispose: () => { for (const g of Object.values(geo)) g.dispose(); } };
}
