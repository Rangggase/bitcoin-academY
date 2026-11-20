// Ruang "Network Core" (landing): bola daratan Natural Earth, node (POSISI ILUSTRATIF), busur, paket transaksi (SIMULASI),
// dan rantai blok (data nyata bila tersedia) dengan bidang pindai. Teks tidak pernah dirender ke canvas: label adalah DOM.
import {
  AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CatmullRomCurve3, EdgesGeometry, Group, InstancedMesh, LineBasicMaterial,
  LineSegments, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, Object3D, Plane, PlaneGeometry, PointLight, Points,
  QuadraticBezierCurve3, ShaderMaterial, Sphere, SphereGeometry, TorusGeometry, Vector3,
} from "three";
import { type ChainBlock, blockVisuals, headerLayers } from "../data/blocks";
import { scanFromScroll } from "../data/story";
import { disposeTree } from "../engine/dispose";
import { type Anchor, type Room, type RoomContext, type RoomPose, col } from "../engine/director";

const R = 3; // jari-jari bola
/** Beri kesempatan browser menangani input di antara langkah pembangunan (memecah tugas panjang). */
const yieldToMain = () => new Promise<void>((r) => setTimeout(r, 0));

/** Generator bilangan deterministik (mulberry32) untuk tata letak ilustratif: tata letak sama setiap kali dimuat. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const latLon = (lat: number, lon: number, r: number) => {
  const la = (lat * Math.PI) / 180, lo = (lon * Math.PI) / 180;
  return new Vector3(r * Math.cos(la) * Math.sin(lo), r * Math.sin(la), r * Math.cos(la) * Math.cos(lo));
};

export interface CoreRoom extends Room {
  setScroll(p: number): void; // 0..1 sepanjang cerita landing
  setBlocks(blocks: ChainBlock[]): void;
}

export async function createCoreRoom(ctx: RoomContext, landUrl: string, onLoaded?: () => void): Promise<CoreRoom> {
  const q = ctx.q;
  const group = new Group();
  const activeLight = new PointLight(col("cyan-core"), 6, 6, 1.6);
  group.add(activeLight);

  const world = new Group(); // bola + node + busur + paket berputar bersama
  group.add(world);

  // ---------- Peta titik daratan ----------
  const raw = new Int16Array(await (await fetch(landUrl)).arrayBuffer());
  onLoaded?.();
  const nPts = Math.min(q.mapPoints, raw.length / 2);
  const land: { lat: number; lon: number }[] = [];
  const pos = new Float32Array(nPts * 3);
  const seed = new Float32Array(nPts);
  for (let i = 0; i < nPts; i++) {
    const lat = (raw[i * 2] / 32767) * 90, lon = (raw[i * 2 + 1] / 32767) * 180;
    land.push({ lat, lon });
    latLon(lat, lon, R).toArray(pos, i * 3);
    seed[i] = (i * 0.618034) % 1;
  }
  const dotGeo = new BufferGeometry();
  dotGeo.setAttribute("position", new BufferAttribute(pos, 3));
  dotGeo.setAttribute("aSeed", new BufferAttribute(seed, 1));
  const dotMat = new ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uColor: { value: col("teal-dim") }, uSize: { value: 2.2 * ctx.pixelRatio }, uTwinkle: { value: ctx.reduced ? 0 : 1 } },
    vertexShader: `attribute float aSeed; uniform float uTime; uniform float uSize; uniform float uTwinkle; varying float vA;
      void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mv;
        gl_PointSize = uSize * (7.0 / -mv.z);
        vA = 0.55 + 0.3 * uTwinkle * sin(uTime * 0.6 + aSeed * 6.2831); }`,
    fragmentShader: `uniform vec3 uColor; varying float vA;
      void main(){ vec2 c = gl_PointCoord - 0.5; if (dot(c,c) > 0.25) discard; gl_FragColor = vec4(uColor * 1.15, vA); }`,
    transparent: true, depthWrite: false,
  });
  world.add(new Points(dotGeo, dotMat));
  await yieldToMain();
  // Bola gelap penutup sisi belakang + tepi atmosfer (fresnel) cyan tipis.
  world.add(new Mesh(new SphereGeometry(R * 0.985, 48, 32), new MeshBasicMaterial({ color: col("bg-void") })));
  const rim = new Mesh(new SphereGeometry(R * 1.06, 48, 32), new ShaderMaterial({
    uniforms: { uColor: { value: col("cyan-mid") } },
    vertexShader: `varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `uniform vec3 uColor; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(1.0 - abs(dot(vN, vV)), 3.0); gl_FragColor = vec4(uColor, f * 0.35); }`,
    transparent: true, depthWrite: false, blending: AdditiveBlending,
  }));
  world.add(rim);

  // ---------- Node (posisi ilustratif, dipilih deterministik dari titik daratan) ----------
  const rand = rng(21_000_000);
  const nodePos: Vector3[] = [];
  for (let i = 0; nodePos.length < q.nodes && i < 5000; i++) {
    const p = land[Math.floor(rand() * land.length)];
    const v = latLon(p.lat, p.lon, R * 1.045);
    if (nodePos.every((u) => u.distanceTo(v) > 0.9)) nodePos.push(v);
  }
  const dummy = new Object3D();
  const glassMat = q.transmission
    ? new MeshPhysicalMaterial({ color: 0xbff7f3, transmission: 1, thickness: 0.4, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.1, ior: 1.4, transparent: true, opacity: 0.9 })
    : new MeshPhysicalMaterial({ color: 0x9fe6e0, roughness: 0.15, clearcoat: 1, transparent: true, opacity: 0.22, depthWrite: false });
  const nodeGlass = new InstancedMesh(new BoxGeometry(0.16, 0.16, 0.16), glassMat, nodePos.length);
  const coreMat = new MeshBasicMaterial({ color: col("cyan-core").multiplyScalar(2.2), toneMapped: false });
  const nodeCore = new InstancedMesh(new BoxGeometry(0.06, 0.06, 0.06), coreMat, nodePos.length);
  const ringMat = new MeshBasicMaterial({ color: col("teal-dim"), transparent: true, opacity: 0.7 });
  const nodeRing = new InstancedMesh(new TorusGeometry(0.15, 0.006, 6, 40), ringMat, nodePos.length);
  nodePos.forEach((p, i) => {
    dummy.position.copy(p);
    dummy.lookAt(p.clone().multiplyScalar(2));
    dummy.updateMatrix();
    nodeGlass.setMatrixAt(i, dummy.matrix);
    nodeCore.setMatrixAt(i, dummy.matrix);
    nodeRing.setMatrixAt(i, dummy.matrix);
  });
  world.add(nodeGlass, nodeCore, nodeRing);

  // ---------- Busur koneksi dengan denyut cahaya ----------
  const SEG = 48;
  const curves: QuadraticBezierCurve3[] = [];
  for (let i = 0; i < nodePos.length && curves.length < q.arcs; i++) {
    const near = nodePos.map((v, j) => ({ j, d: v.distanceTo(nodePos[i]) })).filter((x) => x.j !== i).sort((a, b) => a.d - b.d);
    for (const { j } of near.slice(0, 2)) {
      if (j < i || curves.length >= q.arcs) continue;
      const a = nodePos[i], b = nodePos[j];
      const mid = a.clone().add(b).multiplyScalar(0.5);
      const ctrl = mid.normalize().multiplyScalar(R * (1.15 + a.distanceTo(b) * 0.12));
      curves.push(new QuadraticBezierCurve3(a, ctrl, b));
    }
  }
  const arcPos = new Float32Array(curves.length * SEG * 2 * 3);
  const arcT = new Float32Array(curves.length * SEG * 2);
  const arcOff = new Float32Array(curves.length * SEG * 2);
  curves.forEach((c, ci) => {
    const pts = c.getPoints(SEG);
    for (let s = 0; s < SEG; s++) {
      const k = (ci * SEG + s) * 2;
      pts[s].toArray(arcPos, k * 3);
      pts[s + 1].toArray(arcPos, (k + 1) * 3);
      arcT[k] = s / SEG; arcT[k + 1] = (s + 1) / SEG;
      arcOff[k] = arcOff[k + 1] = (ci * 0.37) % 1;
    }
  });
  const arcGeo = new BufferGeometry();
  arcGeo.setAttribute("position", new BufferAttribute(arcPos, 3));
  arcGeo.setAttribute("aT", new BufferAttribute(arcT, 1));
  arcGeo.setAttribute("aOff", new BufferAttribute(arcOff, 1));
  const arcMat = new ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uColor: { value: col("cyan-mid") }, uPulse: { value: ctx.reduced ? 0 : 1 } },
    vertexShader: `attribute float aT; attribute float aOff; varying float vT; varying float vO; void main(){ vT = aT; vO = aOff; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `uniform float uTime; uniform vec3 uColor; uniform float uPulse; varying float vT; varying float vO;
      void main(){ float head = fract(uTime * 0.22 + vO); float d = vT - head; float p = exp(-d*d*180.0) * uPulse;
        gl_FragColor = vec4(uColor * (1.0 + p * 2.5), 0.16 + p * 0.8); }`,
    transparent: true, depthWrite: false, blending: AdditiveBlending,
  });
  world.add(new LineSegments(arcGeo, arcMat));

  // ---------- Paket transaksi (SIMULASI): partikel meluncur di sepanjang busur ----------
  // Posisi dihitung di VERTEX SHADER dari titik kontrol busur (Bezier kuadrat), bukan di CPU tiap frame.
  const nPk = curves.length ? q.packets : 0;
  const pkP0 = new Float32Array(nPk * 3), pkP1 = new Float32Array(nPk * 3), pkP2 = new Float32Array(nPk * 3);
  const pkSize = new Float32Array(nPk), pkPh = new Float32Array(nPk), pkSp = new Float32Array(nPk);
  const pr = rng(7);
  for (let i = 0; i < nPk; i++) {
    // Nilai simulasi berdistribusi log-normal (banyak kecil, sedikit besar), seperti transaksi pada umumnya.
    const value = Math.exp(9 + 2.2 * Math.sqrt(-2 * Math.log(pr() + 1e-9)) * Math.cos(2 * Math.PI * pr()));
    pkSize[i] = Math.min(4.5, 1.2 + Math.log10(value) * 0.45);
    const c = curves[Math.floor(pr() * curves.length)];
    c.v0.toArray(pkP0, i * 3); c.v1.toArray(pkP1, i * 3); c.v2.toArray(pkP2, i * 3);
    pkPh[i] = pr();
    pkSp[i] = 0.05 + pr() * 0.08;
  }
  const pkGeo = new BufferGeometry();
  pkGeo.setAttribute("position", new BufferAttribute(pkP0, 3)); // menentukan jumlah titik; posisi sebenarnya di shader
  pkGeo.setAttribute("aP1", new BufferAttribute(pkP1, 3));
  pkGeo.setAttribute("aP2", new BufferAttribute(pkP2, 3));
  pkGeo.setAttribute("aSize", new BufferAttribute(pkSize, 1));
  pkGeo.setAttribute("aPh", new BufferAttribute(pkPh, 1));
  pkGeo.setAttribute("aSp", new BufferAttribute(pkSp, 1));
  pkGeo.boundingSphere = new Sphere(new Vector3(), R * 2); // untuk frustum culling
  const pkMat = new ShaderMaterial({
    uniforms: { uColor: { value: col("cyan-core").multiplyScalar(1.6) }, uPx: { value: ctx.pixelRatio }, uTime: { value: 0 } },
    vertexShader: `attribute vec3 aP1; attribute vec3 aP2; attribute float aSize; attribute float aPh; attribute float aSp; uniform float uPx; uniform float uTime;
      void main(){ float t = fract(aPh + uTime * aSp); float u = 1.0 - t;
        vec3 p = u*u*position + 2.0*u*t*aP1 + t*t*aP2;
        vec4 mv = modelViewMatrix*vec4(p,1.0); gl_Position = projectionMatrix*mv; gl_PointSize = aSize * uPx * (9.0 / -mv.z); }`,
    fragmentShader: `uniform vec3 uColor; void main(){ vec2 c = gl_PointCoord - 0.5; float d = dot(c,c); if (d > 0.25) discard; gl_FragColor = vec4(uColor, 1.0 - d * 3.0); }`,
    transparent: true, depthWrite: false, blending: AdditiveBlending,
  });
  const packets = new Points(pkGeo, pkMat);
  packets.visible = !ctx.reduced;
  world.add(packets);
  await yieldToMain();

  // ---------- Lantai grid yang memudar ----------
  const floor = new Mesh(new PlaneGeometry(60, 60), new ShaderMaterial({
    uniforms: { uColor: { value: col("cyan-core") } },
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform vec3 uColor; varying vec3 vW;
      void main(){ vec2 g = abs(fract(vW.xz) - 0.5) / fwidth(vW.xz); float line = 1.0 - min(min(g.x, g.y), 1.0);
        float fade = exp(-length(vW.xz - vec2(4.0, 0.0)) * 0.12); gl_FragColor = vec4(uColor, line * 0.06 * fade); }`,
    transparent: true, depthWrite: false,
  }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -3.4;
  group.add(floor);

  // ---------- Debu halus ----------
  const dr = rng(99);
  const dust = new Float32Array(260 * 3).map((_, i) => (i % 3 === 1 ? (dr() - 0.5) * 10 : (dr() - 0.5) * 26));
  const dustGeo = new BufferGeometry();
  dustGeo.setAttribute("position", new BufferAttribute(dust, 3));
  const dustMat = new ShaderMaterial({
    uniforms: { uColor: { value: col("text-mid") } },
    vertexShader: `void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); gl_Position = projectionMatrix*mv; gl_PointSize = 1.6; }`,
    fragmentShader: `uniform vec3 uColor; void main(){ gl_FragColor = vec4(uColor, 0.18); }`,
    transparent: true, depthWrite: false,
  });
  group.add(new Points(dustGeo, dustMat));

  // ---------- Rantai blok + bidang pindai ----------
  const chain = new Group();
  chain.position.set(4.2, -0.9, -1.5);
  group.add(chain);
  // three.js menyimpan sisi bidang dengan jarak ≥ 0. Bidang menyapu dari atas ke bawah: bagian yang SUDAH disapu (di atas
  // bidang) memperlihatkan lapisan header; bagian yang belum (di bawah) masih kaca utuh.
  const scanY = new Plane(new Vector3(0, -1, 0), 0); // kaca: simpan y ≤ bidang
  const scanYInv = new Plane(new Vector3(0, 1, 0), 0); // lapisan header: simpan y ≥ bidang
  let blockMeshes: Group | null = null;
  let newestCenter = new Vector3();
  let newestSize = 1;
  let scanProgress = 0;
  const scanLine = new LineSegments(new EdgesGeometry(new PlaneGeometry(1, 1)), new LineBasicMaterial({ color: col("cyan-core").multiplyScalar(2), toneMapped: false, transparent: true }));
  scanLine.rotation.x = -Math.PI / 2;
  group.add(scanLine);

  function buildChain(blocks: ChainBlock[]) {
    if (blockMeshes) { chain.remove(blockMeshes); disposeTree(blockMeshes); }
    blockMeshes = new Group();
    const vis = blockVisuals(blocks);
    const STEP = 1.55;
    blocks.forEach((b, i) => {
      const v = vis[i];
      const g = new Group();
      g.position.set(i * STEP, 0, -i * 0.15);
      const newest = i === blocks.length - 1;
      // Kualitas Tinggi: material fisik dengan clearcoat. Sedang/Rendah: material standar (lebih murah per piksel).
      const glassOpts = { color: 0xbff7f3, roughness: 0.1, transparent: true, opacity: 0.18 + 0.12 * v.glow, depthWrite: false, clippingPlanes: newest ? [scanY] : [] };
      const glass = new Mesh(new BoxGeometry(v.scale, v.scale, v.scale), q.transmission ? new MeshPhysicalMaterial({ ...glassOpts, clearcoat: 1 }) : new MeshStandardMaterial(glassOpts));
      const edges = new LineSegments(new EdgesGeometry(glass.geometry), new LineBasicMaterial({ color: col("cyan-mid"), transparent: true, opacity: 0.35 + 0.5 * v.glow, clippingPlanes: newest ? [scanY] : [] }));
      const coreS = v.scale * 0.32;
      const core = new Mesh(new BoxGeometry(coreS, coreS, coreS), new MeshBasicMaterial({ color: col(newest ? "btc-orange" : "cyan-core").multiplyScalar(0.6 + 1.8 * v.glow), toneMapped: false, clippingPlanes: newest ? [scanY] : [] }));
      g.add(glass, edges, core);
      g.userData = { key: `block:${b.height}` };
      if (newest) {
        // Lapisan header (6 field, tebal sebanding jumlah byte), hanya tampak di bawah bidang pindai.
        const layers = headerLayers(b);
        const total = 80;
        let y = v.scale / 2;
        layers.forEach((l, li) => {
          const h = (l.bytes / total) * v.scale * 0.92;
          y -= h / 2 + 0.006;
          const slab = new Mesh(new BoxGeometry(v.scale * 0.94, Math.max(h - 0.012, 0.02), v.scale * 0.94), new MeshBasicMaterial({
            color: col(li % 2 ? "cyan-mid" : "teal-dim").multiplyScalar(li % 2 ? 0.9 : 1.4), transparent: true, opacity: 0.55, toneMapped: false, clippingPlanes: [scanYInv],
          }));
          slab.position.y = y;
          slab.userData = { key: `layer:${l.key}` };
          g.add(slab);
          y -= h / 2;
        });
        newestCenter = new Vector3().setFromMatrixPosition(chain.matrixWorld).add(g.position);
        newestSize = v.scale;
      }
      blockMeshes!.add(g);
      if (i > 0) {
        // Tautan "hash sebelumnya": garis dari blok sebelumnya ke blok ini.
        const link = new BufferGeometry().setFromPoints([new Vector3((i - 1) * STEP + vis[i - 1].scale / 2, 0, -(i - 1) * 0.15), new Vector3(i * STEP - v.scale / 2, 0, -i * 0.15)]);
        blockMeshes!.add(new LineSegments(link, new LineBasicMaterial({ color: col("teal-dim"), transparent: true, opacity: 0.8 })));
      }
    });
    chain.add(blockMeshes);
    chain.updateMatrixWorld(true);
    ctx.compile(); // kompilasi shader di latar (KHR_parallel_shader_compile bila ada)
    const last = blockMeshes.children.filter((c) => c instanceof Group).at(-1) as Group | undefined;
    if (last) newestCenter = last.getWorldPosition(new Vector3());
    activeLight.position.copy(newestCenter).add(new Vector3(0, 0.9, 0.8));
    applyScan();
    ctx.invalidate();
  }

  function applyScan() {
    const top = newestCenter.y + newestSize / 2 + 0.02;
    const bottom = newestCenter.y - newestSize / 2 - 0.02;
    const y = top - (top - bottom) * scanProgress;
    scanY.constant = y;
    scanYInv.constant = -y;
    scanLine.position.set(newestCenter.x, y, newestCenter.z);
    scanLine.scale.setScalar(newestSize * 1.25);
    scanLine.visible = scanProgress > 0.001 && scanProgress < 0.999;
  }


  // ---------- Pose kamera dari scroll (keyframe: angkasa → jaringan → rantai → pindai) ----------
  let scroll = 0;
  const posC = () => {
    const portrait = ctx.portrait();
    const P = portrait
      ? [new Vector3(0, 1.0, 17), new Vector3(1.2, 1.4, 11)]
      : [new Vector3(-1.6, 1.0, 14.5), new Vector3(1.4, 1.5, 7.2)];
    const T = portrait ? [new Vector3(0, -3.2, 0), new Vector3(0, -2.4, 0)] : [new Vector3(-2.7, 0.2, 0), new Vector3(-1.6, 0.3, 0)];
    P.push(newestCenter.clone().add(new Vector3(-0.4, 1.6, 6.4)), newestCenter.clone().add(portrait ? new Vector3(0.6, 0.6, 7.0) : new Vector3(0.4, 0.9, 6.0)));
    T.push(newestCenter.clone().add(new Vector3(-1.6, 0, 0)), newestCenter.clone().add(portrait ? new Vector3(0, -1.0, 0) : new Vector3(-1.3, -0.1, 0)));
    return { P: new CatmullRomCurve3(P), T: new CatmullRomCurve3(T) };
  };

  function pose(): RoomPose {
    // Gerakan dikurangi: kamera melompat ke bagian terdekat (tanpa animasi). Normal: mengikuti scroll halus.
    const p = ctx.reduced ? Math.round(scroll * 3) / 3 : scroll;
    const e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
    const c = posC();
    return { pos: c.P.getPoint(e), target: c.T.getPoint(e) };
  }

  await yieldToMain();
  return {
    id: "core",
    group,
    pose,
    update(t) {
      world.rotation.y = t * 0.03;
      dotMat.uniforms.uTime.value = t;
      arcMat.uniforms.uTime.value = t;
      pkMat.uniforms.uTime.value = t;
    },
    anchors(project) {
      const out = new Map<string, Anchor>();
      if (!blockMeshes || scanProgress <= 0) return out;
      const v = new Vector3();
      blockMeshes.traverse((o) => {
        const key = o.userData?.key as string | undefined;
        if (!key) return;
        o.getWorldPosition(v);
        if (key.startsWith("layer:")) v.x += newestSize * 0.47; // ujung kanan lapisan
        out.set(key, project(v));
      });
      return out;
    },
    setScroll(p) {
      scroll = Math.max(0, Math.min(1, p));
      scanProgress = scanFromScroll(scroll);
      applyScan();
      ctx.invalidate();
    },
    setBlocks(blocks) {
      if (blocks.length) buildChain(blocks);
    },
    dispose() {
      disposeTree(group);
    },
  };
}
