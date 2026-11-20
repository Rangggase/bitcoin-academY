// Ruang "Peta modul": empat stasiun di orbit = empat modul, urut searah jalur belajar. Cincin di tiap stasiun = 4 level
// (Pemula → Expert); segmen terisi terang bila level selesai, redup bila terbuka, abu-abu bila terkunci, sangat tipis bila
// belum ada kontennya. Data dari progres lokal (browser ini). Bentuk tiap stasiun melambangkan isi modul (ilustratif).
// Ruang modul (#/modul/mX) = pose kamera dekat stasiun itu; stasiun lain diredupkan (objek terisolasi).
import {
  AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CylinderGeometry, EdgesGeometry, Group, LineBasicMaterial, LineLoop,
  LineSegments, Mesh, MeshBasicMaterial, MeshStandardMaterial, OctahedronGeometry, PlaneGeometry, Raycaster, ShaderMaterial, TorusGeometry, Vector3,
} from "three";
import { type LevelStatus, type StationData, stationAngle } from "../data/orbit";
import { disposeTree } from "../engine/dispose";
import { type Anchor, type Room, type RoomContext, type RoomPose, col } from "../engine/director";

export const ORBIT_ORIGIN = new Vector3(0, 6, -70);
const RADIUS = 8;
const LEVEL_COLOR: Record<LevelStatus, { c: Parameters<typeof col>[0]; k: number; o: number }> = {
  selesai: { c: "cyan-core", k: 2.0, o: 1 }, // emissive → bloom
  terbuka: { c: "cyan-mid", k: 0.9, o: 0.8 },
  terkunci: { c: "text-mid", k: 0.35, o: 0.55 },
  "belum-ada": { c: "text-mid", k: 0.2, o: 0.25 },
};

export interface OrbitRoom extends Room {
  setStations(s: StationData[]): void;
  setFocus(id: string | null): void;
  highlight(id: string | null, level?: number | null): void;
  focus(): string | null;
}

/** Bentuk stasiun yang melambangkan isi modul (geometri dasar, tanpa aset luar). */
function emblem(id: string, mat: MeshStandardMaterial, coreMat: MeshBasicMaterial): Group {
  const g = new Group();
  const add = (m: Mesh) => { g.add(m); return m; };
  if (id === "m1") {
    // Edukasi: rantai tiga blok
    [-0.85, 0, 0.85].forEach((x, i) => {
      add(new Mesh(new BoxGeometry(0.6, 0.6, 0.6), mat)).position.set(x, 0, 0);
      if (i === 2) add(new Mesh(new BoxGeometry(0.2, 0.2, 0.2), coreMat)).position.set(x, 0, 0);
    });
  } else if (id === "m2") {
    // Dompet & kriptografi: kristal kunci di dalam cincin
    add(new Mesh(new OctahedronGeometry(0.6), mat));
    add(new Mesh(new TorusGeometry(0.95, 0.04, 8, 48), mat)).rotation.x = Math.PI / 2;
    add(new Mesh(new OctahedronGeometry(0.18), coreMat));
  } else if (id === "m3") {
    // Transaksi: tumpukan koin (UTXO)
    [0, 0.22, 0.44].forEach((y) => { add(new Mesh(new CylinderGeometry(0.55, 0.55, 0.16, 32), mat)).position.y = y - 0.22; });
    add(new Mesh(new CylinderGeometry(0.18, 0.18, 0.17, 24), coreMat)).position.y = 0.22;
  } else {
    // Harga & DCA: batang data pada sumbu waktu
    [0.4, 0.7, 0.55, 1.0].forEach((hgt, i) => { add(new Mesh(new BoxGeometry(0.28, hgt, 0.28), mat)).position.set(-0.55 + i * 0.37, hgt / 2 - 0.5, 0); });
    add(new Mesh(new BoxGeometry(0.12, 0.12, 0.12), coreMat)).position.set(0.56, 0.62, 0);
  }
  return g;
}

export function createOrbitRoom(ctx: RoomContext): OrbitRoom {
  const group = new Group();
  group.position.copy(ORBIT_ORIGIN);
  const ring = new Group(); // stasiun berputar pelan bersama cincin orbit
  group.add(ring);

  // Inti: oktahedron kerangka (pusat jalur belajar) + lintasan orbit dengan denyut berjalan searah urutan modul.
  const hub = new LineSegments(new EdgesGeometry(new OctahedronGeometry(1.1)), new LineBasicMaterial({ color: col("cyan-mid"), transparent: true, opacity: 0.6 }));
  group.add(hub);
  const SEG = 256;
  const pathPos = new Float32Array(SEG * 3);
  const pathT = new Float32Array(SEG);
  for (let i = 0; i < SEG; i++) {
    const a = stationAngle(0, 4) + (i / SEG) * Math.PI * 2;
    pathPos.set([Math.cos(a) * RADIUS, -0.9, Math.sin(a) * RADIUS], i * 3);
    pathT[i] = i / SEG;
  }
  const pathGeo = new BufferGeometry();
  pathGeo.setAttribute("position", new BufferAttribute(pathPos, 3));
  pathGeo.setAttribute("aT", new BufferAttribute(pathT, 1));
  const pathMat = new ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uColor: { value: col("cyan-mid") }, uPulse: { value: ctx.reduced ? 0 : 1 } },
    vertexShader: `attribute float aT; varying float vT; void main(){ vT = aT; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `uniform float uTime; uniform vec3 uColor; uniform float uPulse; varying float vT;
      void main(){ float d = vT - fract(uTime * 0.05); d = d - floor(d + 0.5); float p = exp(-d*d*900.0) * uPulse; gl_FragColor = vec4(uColor * (1.0 + 2.0 * p), 0.22 + 0.7 * p); }`,
    transparent: true, depthWrite: false, blending: AdditiveBlending,
  });
  ring.add(new LineLoop(pathGeo, pathMat));

  // Lantai grid tipis di bawah orbit
  const floor = new Mesh(new PlaneGeometry(50, 50), new ShaderMaterial({
    uniforms: { uColor: { value: col("cyan-core") } },
    vertexShader: `varying vec3 vL; void main(){ vL = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 uColor; varying vec3 vL;
      void main(){ vec2 g = abs(fract(vL.xy * 0.5) - 0.5) / fwidth(vL.xy * 0.5); float line = 1.0 - min(min(g.x, g.y), 1.0);
        gl_FragColor = vec4(uColor, line * 0.05 * exp(-length(vL.xy) * 0.09)); }`,
    transparent: true, depthWrite: false,
  }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -2.2;
  group.add(floor);

  interface Station { id: string; g: Group; hit: Mesh; mats: (MeshStandardMaterial | MeshBasicMaterial | LineBasicMaterial)[]; segs: Mesh[]; levels: LevelStatus[] }
  let stations: Station[] = [];
  let focusId: string | null = null;
  let hl: { id: string | null; level: number | null } = { id: null, level: null };

  function paint() {
    for (const s of stations) {
      const dim = focusId !== null && focusId !== s.id;
      const hot = hl.id === s.id;
      for (const m of s.mats) m.opacity = (m.userData.base as number) * (dim ? 0.18 : 1);
      s.segs.forEach((seg, i) => {
        const L = LEVEL_COLOR[s.levels[i]];
        const mat = seg.material as MeshBasicMaterial;
        const boost = hot && (hl.level === null || hl.level === i) ? 1.6 : 1;
        mat.color = col(L.c).multiplyScalar(L.k * boost);
        mat.opacity = L.o * (dim ? 0.18 : 1);
        seg.scale.setScalar(hot && hl.level === i ? 1.08 : 1);
      });
      s.g.scale.setScalar(hot ? 1.08 : 1);
    }
    (hub.material as LineBasicMaterial).opacity = focusId ? 0.12 : 0.6; // ruang modul: inti orbit mundur ke latar
    ctx.invalidate();
  }

  function build(data: StationData[]) {
    for (const s of stations) { ring.remove(s.g); disposeTree(s.g); }
    stations = data.map((d, i) => {
      const g = new Group();
      const a = stationAngle(i, data.length);
      g.position.set(Math.cos(a) * RADIUS, 0, Math.sin(a) * RADIUS);
      g.rotation.y = -a + Math.PI / 2; // menghadap keluar orbit
      const mat = new MeshStandardMaterial({ color: 0xbff7f3, roughness: 0.2, transparent: true, opacity: 0.32, depthWrite: false });
      mat.userData.base = 0.32;
      const coreMat = new MeshBasicMaterial({ color: col("cyan-core").multiplyScalar(d.levels.includes("selesai") ? 2.2 : 1.2), toneMapped: false, transparent: true });
      coreMat.userData.base = 1;
      const em = emblem(d.id, mat, coreMat);
      em.position.y = 0.3;
      g.add(em);
      const edgeMat = new LineBasicMaterial({ color: col("cyan-mid"), transparent: true, opacity: 0.55 });
      edgeMat.userData.base = 0.55;
      for (const c of em.children) {
        if (!(c instanceof Mesh) || c.material !== mat) continue;
        const e = new LineSegments(new EdgesGeometry(c.geometry), edgeMat);
        e.position.copy(c.position).add(em.position); // position/rotation three.js tidak bisa ditimpa, jadi disalin
        e.rotation.copy(c.rotation);
        g.add(e);
      }
      // Cincin progres: 4 segmen busur (Pemula → Expert), di bidang horizontal di bawah emblem.
      const segs: Mesh[] = [];
      const arc = (Math.PI * 2) / 4 - 0.22;
      for (let k = 0; k < 4; k++) {
        const seg = new Mesh(new TorusGeometry(1.55, 0.06, 6, 32, arc), new MeshBasicMaterial({ transparent: true, toneMapped: false, depthWrite: false }));
        seg.rotation.x = -Math.PI / 2;
        seg.rotation.z = Math.PI / 2 + 0.11 + k * (Math.PI / 2); // mulai dari depan, searah jarum jam
        seg.position.y = -0.85;
        g.add(seg);
        segs.push(seg);
      }
      // Kotak tak terlihat untuk klik (raycast)
      const hit = new Mesh(new BoxGeometry(3.4, 3, 3.4), new MeshBasicMaterial({ visible: false }));
      hit.userData.key = `station:${d.id}`;
      g.add(hit);
      ring.add(g);
      return { id: d.id, g, hit, mats: [mat, coreMat, edgeMat], segs, levels: d.levels };
    });
    paint();
    ctx.compile();
  }

  const wp = new Vector3();
  function stationWorld(id: string): Vector3 | null {
    const s = stations.find((x) => x.id === id);
    if (!s) return null;
    return s.g.getWorldPosition(wp).clone();
  }

  function pose(): RoomPose {
    const portrait = ctx.portrait();
    const P = focusId ? stationWorld(focusId) : null;
    if (!P) {
      // Peta: dari atas-depan; layar lebar menggeser orbit ke kanan agar panel teks di kiri lega.
      return portrait
        ? { pos: ORBIT_ORIGIN.clone().add(new Vector3(0, 10, 25)), target: ORBIT_ORIGIN.clone().add(new Vector3(0, -3.5, 0)) }
        : { pos: ORBIT_ORIGIN.clone().add(new Vector3(-5, 14, 29)), target: ORBIT_ORIGIN.clone().add(new Vector3(-6.8, -1.6, 0)) };
    }
    // Ruang modul: kamera mendekat dari luar orbit; stasiun di kanan panel (lebar) atau di separuh atas (tegak).
    const out = P.clone().sub(ORBIT_ORIGIN).setY(0).normalize();
    const camPos = P.clone().add(out.clone().multiplyScalar(portrait ? 8.5 : 8.2)).add(new Vector3(0, portrait ? 1.6 : 2.4, 0));
    const fwd = P.clone().sub(camPos).normalize();
    const right = new Vector3().crossVectors(fwd, new Vector3(0, 1, 0)).normalize();
    const target = portrait ? P.clone().add(new Vector3(0, -1.8, 0)) : P.clone().sub(right.multiplyScalar(3.0)).add(new Vector3(0, -0.4, 0));
    return { pos: camPos, target };
  }

  return {
    id: "orbit",
    group,
    pose,
    update(t) {
      if (focusId === null) ring.rotation.y = -t * 0.02; // berputar pelan hanya di peta, diam di ruang modul
      hub.rotation.y = t * 0.15;
      pathMat.uniforms.uTime.value = t;
    },
    anchors(project) {
      const out = new Map<string, Anchor>();
      for (const s of stations) out.set(`station:${s.id}`, project(s.g.getWorldPosition(new Vector3()).add(new Vector3(0, 1.7, 0))));
      return out;
    },
    pick(ray: Raycaster) {
      const hits = ray.intersectObjects(stations.map((s) => s.hit), false);
      return (hits[0]?.object.userData.key as string | undefined) ?? null;
    },
    setStations: build,
    setFocus(id) {
      focusId = id;
      paint();
    },
    focus: () => focusId,
    highlight(id, level = null) {
      hl = { id, level: level ?? null };
      paint();
    },
    dispose() {
      disposeTree(group);
    },
  };
}
