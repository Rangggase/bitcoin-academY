// SceneDirector: SATU renderer WebGL, SATU scene, dan kamera yang terbang antar "ruang" (Group di lokasi berbeda).
// Ruang yang tidak terlibat disembunyikan (tidak digambar). Renderer, pasca-proses, loop, ukuran, pointer, dan
// penerbangan diurus di sini; ruang hanya membangun objek dan menyatakan pose kamera yang diinginkan.
import { AmbientLight, BufferAttribute, BufferGeometry, Color, DirectionalLight, FogExp2, Group, HalfFloatType, LinearSRGBColorSpace, Material, Mesh, NoToneMapping, PerspectiveCamera, Raycaster, Scene, Vector2, Vector3, WebGLRenderer, WebGLRenderTarget } from "three";
import { BlendFunction, BloomEffect, ChromaticAberrationEffect, Effect, EffectComposer, EffectPass, NoiseEffect, Pass, RenderPass, VignetteEffect, VignetteTechnique } from "postprocessing";
import { color as C } from "../../design/tokens";
import { QUALITY, type QualityLevel, type QualityParams } from "../../settings/quality";
import { easeInOut, flightControl, flightDuration, quadBezier } from "../data/orbit";
import { disposeTree } from "./dispose";
import { type IdleState, SLOW_FRAME_MS, idleState, invalidateActivity, keyWakesScene, typingActivity } from "./idle";

export type Anchor = { x: number; y: number; visible: boolean };
/** Persegi tampilan dalam piksel CSS kanvas. Tanpa y/h: hanya pemusatan horizontal. */
export interface ViewRect { x: number; w: number; y?: number; h?: number }

export interface RoomContext {
  q: QualityParams;
  reduced: boolean;
  pixelRatio: number;
  portrait: () => boolean;
  /** Rasio lebar/tinggi persegi tempat scene dipaskan (setViewRect dengan y dan h), atau null bila tidak dipaskan. */
  fitAspect?: () => number | null;
  invalidate: () => void;
  compile: () => void; // kompilasi shader baru di latar
  retarget?: (roomId: string) => void; // pose ruang berubah: terbang ke pose baru bila ruang itu aktif
}
export interface RoomPose { pos: Vector3; target: Vector3 }
export interface Room {
  readonly id: string;
  readonly group: Group;
  pose(): RoomPose;
  update?(t: number): void; // animasi berkelanjutan (tidak dipanggil saat gerakan dikurangi)
  anchors?(project: (v: Vector3) => Anchor): Map<string, Anchor>;
  pick?(ray: Raycaster): string | null;
  dispose(): void;
}

export interface DirectorOptions {
  quality: Exclude<QualityLevel, "off">;
  reduced: boolean;
  bloom: boolean;
  grain: boolean;
  parallax: boolean;
  /** `throttled` = frame dari mode hemat (30 FPS saat diam): jangan dinilai sebagai perangkat lambat. */
  onFrame?: (dtMs: number, now: number, throttled: boolean) => void;
  onAnchors?: (a: Map<string, Anchor>) => void;
  onPick?: (key: string) => void;
  onFlight?: (flying: boolean) => void;
  /** Keadaan loop render berubah (aktif / hemat / diam); dipakai lencana FPS mode pengembang. */
  onIdle?: (state: IdleState) => void;
}

export const col = (k: keyof typeof C) => new Color(C[k]);

/** Batas tunggu kompilasi shader di gerbang: lewat dari ini scene tetap digambar (shader yang belum siap ditunggu seperti dulu). */
export const WARM_MAX_MS = 1500;
/**
 * Setelah shader terkompilasi, lokasi uniform/atribut tiap program diambil di potongan tugas sepanjang ini. three
 * mengambilnya malas saat program pertama dipakai (getActiveUniform/getUniformLocation sinkron ke proses GPU): terukur
 * 24–39 ms per pembukaan level di frame pertama pada CPU 4× (bagian 18 tahap 5).
 */
export const UNIFORM_SLICE_MS = 8;
/** Potongan waktu gambar awal (unggah geometri, uniform material) per tugas sebelum frame pertama. */
export const PREDRAW_SLICE_MS = 12;
/** Jeda sejak gerbang kompilasi selesai / pindah ruang sampai status tautan program diperiksa (juga saat adegan diam). */
export const PROGRAM_CHECK_MS = 1000;

/** Nama program yang gagal ditautkan; program yang sudah diperiksa dicatat di `checked` agar tak ditanya ulang. */
export function failedPrograms(
  gl: Pick<WebGL2RenderingContext, "getProgramParameter" | "LINK_STATUS">,
  programs: readonly { id: number; name: string; program: unknown }[],
  checked: Set<number>,
): string[] {
  const out: string[] = [];
  for (const p of programs) {
    if (checked.has(p.id)) continue;
    checked.add(p.id);
    if (!gl.getProgramParameter(p.program as WebGLProgram, gl.LINK_STATUS)) out.push(p.name || `#${p.id}`);
  }
  return out;
}

/**
 * Semua materi layar penuh milik pass pasca-proses, termasuk pass di dalam efek (mis. luminance dan mipmap blur bloom).
 * Ditelusuri lewat properti objek karena pustaka tidak menyediakan daftarnya; Set mencegah putaran.
 */
export function postMaterials(passes: readonly Pass[]): Material[] {
  const out = new Set<Material>();
  const seen = new Set<object>();
  const walk = (o: unknown, depth: number): void => {
    if (!o || typeof o !== "object" || seen.has(o) || depth > 3) return;
    seen.add(o);
    if (o instanceof Material) { out.add(o); return; }
    if (Array.isArray(o)) { for (const x of o) walk(x, depth); return; }
    if (!(o instanceof Pass) && !(o instanceof Effect)) return;
    if (o instanceof Pass && o.fullscreenMaterial) out.add(o.fullscreenMaterial);
    for (const v of Object.values(o)) if (v instanceof Material || v instanceof Pass || v instanceof Effect || Array.isArray(v)) walk(v, depth + 1);
  };
  for (const p of passes) walk(p, 0);
  return [...out];
}


export class Director {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(42, 1, 0.1, 160);
  readonly ctx: RoomContext;
  private composer: EffectComposer | null = null;
  private rooms = new Map<string, Room>();
  private active: Room | null = null;
  private flight: { from: RoomPose; start: number; dur: number; prev: Room | null; last: number; wall0: number } | null = null;
  private raf = 0;
  private lastT = performance.now();
  private lastActivity = performance.now();
  /** Tombol terakhir ditekan di kolom teks dan belum ada input lain sesudahnya (bagian 21b). */
  private typing = false;
  private idle: IdleState = "aktif";
  private disposed = false;
  private paused = false;
  private pointer = new Vector2();
  private yaw = 0;
  private pitch = 0;
  private dragging = false;
  private dragFrom = new Vector2();
  private downAt = new Vector2();
  private ro: ResizeObserver;
  private camTgt = new Vector3();
  private listeners: [EventTarget, string, EventListener][] = [];
  // Gerbang kompilasi: frame pertama TIDAK menggambar sampai shader scene dan pasca-proses selesai dikompilasi di latar
  // (KHR_parallel_shader_compile). Tanpa gerbang, gambar pertama menunggu penautan ±16 program di thread utama
  // (terukur blokir 130–250 ms di Chrome/Edge). Scene tampil sedikit lebih lambat, halaman tetap responsif.
  private warm: "belum" | "proses" | "siap" = "belum";
  private checkedPrograms = new Set<number>();
  private checkTimer = 0;
  private compileTimer = 0;
  private compiling = 0; // waktu mulai compileAsync dari queueCompile(); 0 = tidak sedang mengompilasi

  constructor(private canvas: HTMLCanvasElement, private opts: DirectorOptions) {
    const q = QUALITY[opts.quality];
    this.renderer = new WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: "high-performance", stencil: false, depth: true });
    const r = this.renderer;
    // three memanggil getProgramInfoLog/getShaderInfoLog untuk SETIAP program pada pemakaian pertama bila cek ini aktif;
    // di Chrome tiap panggilan itu bolak-balik sinkron ke proses GPU (terukur 130–244 ms per pembukaan level, bagian 14i).
    // Produksi mematikannya dan memakai checkPrograms() yang tertunda; mode dev tetap memakai cek bawaan three.
    r.debug.checkShaderErrors = import.meta.env.DEV;
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.dprMax));
    // Dengan three r187 + postprocessing 6.39, outputColorSpace=SRGB membuat konversi sRGB terjadi DUA kali (latar #07060B
    // terukur tampil ±#2E2A3A). Keluaran renderer dibiarkan linear; konversi sRGB dilakukan TEPAT SEKALI oleh efek terakhir.
    r.outputColorSpace = LinearSRGBColorSpace;
    r.toneMapping = NoToneMapping;
    r.localClippingEnabled = true;
    r.info.autoReset = false;
    r.setClearColor(col("bg-deep"));
    this.scene.fog = new FogExp2(col("bg-deep"), 0.03);
    this.scene.add(new AmbientLight(0x6f5a70, 0.35));
    const sun = new DirectionalLight(0xbfe9ff, 1.1);
    sun.position.set(-4, 6, 5);
    this.scene.add(sun);

    this.ctx = {
      q, reduced: opts.reduced, pixelRatio: r.getPixelRatio(),
      portrait: () => !this.fitRect() && (canvas.clientWidth || innerWidth) < (canvas.clientHeight || innerHeight),
      fitAspect: () => { const f = this.fitRect(); return f ? f.w / f.h : null; },
      invalidate: () => this.invalidate(),
      compile: () => this.queueCompile(),
      retarget: (id) => { if (this.active?.id === id) this.retarget(); },
    };

    this.on(window, "pointermove", (e) => this.onMove(e as PointerEvent));
    this.on(canvas, "pointerdown", (e) => this.onDown(e as PointerEvent));
    this.on(window, "pointerup", (e) => this.onUp(e as PointerEvent));
    this.on(document, "visibilitychange", () => { if (!document.hidden) this.wake(); });
    // Input pengguna membangunkan loop (mode hemat/diam → aktif). Mengetik di kolom teks tidak membangunkan, dan scene
    // yang sedang aktif langsung turun ke hemat dan tetap hemat selama mengetik (keyWakesScene, typingActivity,
    // invalidateActivity; bagian 21–21b).
    for (const type of ["wheel", "touchstart", "scroll"]) this.on(window, type, () => this.wake());
    this.on(window, "keydown", (e) => {
      if (keyWakesScene(e.target as HTMLElement | null)) { this.wake(); return; }
      this.typing = true;
      this.lastActivity = typingActivity(this.lastActivity, performance.now());
    });
    canvas.dataset.idle = this.idle;
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(canvas);
    this.resize();
  }

  /**
   * Rantai pasca-proses dibuat saat gerbang kompilasi dimulai (frame pertama dengan ruang aktif), bukan di konstruktor:
   * pembuatan renderer + composer + efek sekaligus terukur 56–105 ms dalam satu tugas di CPU 4× (bagian 18 tahap 5).
   */
  private ensureComposer(): EffectComposer {
    if (this.composer) return this.composer;
    const c = new EffectComposer(this.renderer, { frameBufferType: HalfFloatType });
    c.addPass(new RenderPass(this.scene, this.camera));
    const fx: Effect[] = [];
    if (this.ctx.q.bloom && this.opts.bloom) fx.push(new BloomEffect({ luminanceThreshold: 0.85, luminanceSmoothing: 0.1, intensity: 1.1, mipmapBlur: true, radius: 0.7 }));
    if (this.ctx.q.chromatic) fx.push(new ChromaticAberrationEffect({ offset: new Vector2(0.0006, 0.0004), radialModulation: true, modulationOffset: 0.4 }));
    if (this.ctx.q.vignette) fx.push(new VignetteEffect({ technique: VignetteTechnique.DEFAULT, darkness: 0.6, offset: 0.35 }));
    if (this.ctx.q.grain && this.opts.grain) {
      const n = new NoiseEffect({ blendFunction: BlendFunction.OVERLAY, premultiply: false });
      n.blendMode.opacity.value = 0.06;
      fx.push(n);
    }
    fx.push(new Effect("SrgbEncode", `
      vec3 toSrgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c)); }
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) { outputColor = vec4(toSrgb(max(inputColor.rgb, 0.0)), inputColor.a); }`,
      { blendFunction: BlendFunction.SET }));
    c.addPass(new EffectPass(this.camera, ...fx));
    c.setSize(this.canvas.clientWidth || innerWidth, this.canvas.clientHeight || innerHeight);
    this.composer = c;
    return c;
  }

  private on(t: EventTarget, type: string, f: EventListener) {
    t.addEventListener(type, f, { passive: true });
    this.listeners.push([t, type, f]);
  }

  addRoom(room: Room): void {
    room.group.visible = false;
    this.rooms.set(room.id, room);
    this.scene.add(room.group);
  }
  room<T extends Room>(id: string): T | undefined {
    return this.rooms.get(id) as T | undefined;
  }
  get activeId(): string | null {
    return this.active?.id ?? null;
  }

  /** Masuk ke ruang. Pertama kali atau `instant`: langsung. Selain itu: terbang 1,2–1,8 s di lintasan melengkung. */
  go(id: string, instant = false): void {
    const next = this.rooms.get(id);
    if (!next) return;
    const prev = this.active;
    this.active = next;
    next.group.visible = true;
    if (this.warm === "siap" && prev !== next) this.scheduleCheck();
    if (!prev || instant || this.opts.reduced) {
      if (prev && prev !== next) prev.group.visible = false;
      this.flight = null;
      this.opts.onFlight?.(false);
    } else {
      const from = { pos: this.camera.position.clone(), target: this.camTgt.clone() };
      const to = next.pose();
      const now = performance.now();
      this.flight = { from, start: now, dur: flightDuration(from.pos.distanceTo(to.pos)) * 1000, prev: prev === next ? null : prev, last: now, wall0: now };
      this.opts.onFlight?.(true);
    }
    this.invalidate();
  }

  /** Pose ruang aktif berubah (mis. fokus stasiun lain): terbang ke pose baru di ruang yang sama. */
  retarget(): void {
    if (!this.active) return;
    if (this.opts.reduced) { this.invalidate(); return; }
    const now = performance.now();
    this.flight = { from: { pos: this.camera.position.clone(), target: this.camTgt.clone() }, start: now, dur: flightDuration(this.camera.position.distanceTo(this.active.pose().pos)) * 1000, prev: null, last: now, wall0: now };
    this.opts.onFlight?.(true);
    this.invalidate();
  }

  resetView(): void {
    this.yaw = 0;
    this.pitch = 0;
    this.invalidate();
  }

  info() {
    const i = this.renderer.info;
    return { calls: i.render.calls, triangles: i.render.triangles, geometries: i.memory.geometries, textures: i.memory.textures };
  }

  /** Halaman tanpa scene: hentikan render sepenuhnya (tanpa frame, tanpa biaya GPU). */
  setPaused(p: boolean): void {
    this.paused = p;
    if (p && this.raf) { cancelAnimationFrame(this.raf); this.raf = 0; }
    if (!p) this.invalidate();
  }

  invalidate(): void {
    this.lastActivity = invalidateActivity(this.lastActivity, performance.now(), this.typing);
    if (!this.raf && !this.disposed && !this.paused) {
      this.lastT = performance.now();
      this.raf = requestAnimationFrame((t) => this.frame(t));
    }
  }

  /** Input pengguna di luar kolom teks: akhiri mode mengetik dan kembali aktif. */
  private wake(): void {
    this.typing = false;
    this.invalidate();
  }

  private viewRect: ViewRect | null = null;
  /**
   * Pusatkan gambar di zona tertentu (mis. kolom Visual di ruang level) tanpa mengecilkan canvas. null = tengah layar.
   * Dengan y dan h: isi scene DIPASKAN ke persegi itu (ruang yang terlihat di antara header dan panel kendali), dipakai
   * di layar sempit atau jendela pendek agar scene tidak tertutup.
   */
  setViewRect(r: ViewRect | null): void {
    const a = this.viewRect;
    if (a && r && a.x === r.x && a.w === r.w && a.y === r.y && a.h === r.h) return;
    this.viewRect = r;
    this.applyViewOffset();
    this.invalidate();
  }
  private fitRect(): Required<ViewRect> | null {
    const r = this.viewRect;
    return r && r.y !== undefined && r.h !== undefined && r.h >= 60 && r.w >= 60 ? (r as Required<ViewRect>) : null;
  }
  private applyViewOffset() {
    const W = this.canvas.clientWidth || innerWidth, H = this.canvas.clientHeight || innerHeight;
    const f = this.fitRect();
    if (f) {
      // Bingkai rancangan pose ruang (lanskap 16:10, fov 42): isi selebar ±33% bingkai dan tingginya ≤ 43%, berpusat di
      // 33% dari atas. Bingkai maya itu diskalakan supaya isinya mengisi persegi f, lalu jendela kanvas W×H digeser
      // (1 piksel maya = 1 piksel kanvas) sehingga pusat isi jatuh di pusat persegi.
      const A = 1.6;
      let VW = f.w / 0.37, VH = VW / A;
      if (VH * 0.46 > f.h) { VH = f.h / 0.46; VW = VH * A; }
      this.camera.aspect = A;
      this.camera.fov = 42;
      this.camera.setViewOffset(VW, VH, VW / 2 - (f.x + f.w / 2), 0.33 * VH - (f.y + f.h / 2), W, H);
    } else {
      this.camera.aspect = W / H;
      this.camera.fov = W < H ? 58 : 42;
      if (!this.viewRect) this.camera.clearViewOffset();
      else this.camera.setViewOffset(W, H, W / 2 - (this.viewRect.x + this.viewRect.w / 2), 0, W, H);
    }
    this.camera.updateProjectionMatrix();
  }

  private resize() {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight;
    this.renderer.setSize(w, h, false);
    this.composer?.setSize(w, h);
    this.applyViewOffset();
    this.invalidate();
  }

  private onMove(e: PointerEvent) {
    this.pointer.set((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1);
    if (this.dragging) {
      const LIM = (25 * Math.PI) / 180;
      this.yaw = Math.max(-LIM, Math.min(LIM, this.yaw - (e.clientX - this.dragFrom.x) * 0.004));
      this.pitch = Math.max(-LIM, Math.min(LIM, this.pitch - (e.clientY - this.dragFrom.y) * 0.004));
      this.dragFrom.set(e.clientX, e.clientY);
    }
    // Gerakan pointer = pengguna hadir: selalu bangunkan loop (tanpa paralaks pun animasi ambien kembali penuh).
    this.wake();
  }
  private onDown(e: PointerEvent) {
    this.downAt.set(e.clientX, e.clientY);
    this.wake();
    if (e.pointerType === "mouse" && e.button === 0) {
      this.dragging = true;
      this.dragFrom.set(e.clientX, e.clientY);
    }
  }
  private onUp(e: PointerEvent) {
    const wasClick = Math.hypot(e.clientX - this.downAt.x, e.clientY - this.downAt.y) < 5 && e.target === this.canvas;
    this.dragging = false;
    if (!wasClick || !this.active?.pick || !this.opts.onPick) return;
    const rect = this.canvas.getBoundingClientRect();
    const ray = new Raycaster();
    ray.setFromCamera(new Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1), this.camera);
    const key = this.active.pick(ray);
    if (key) this.opts.onPick(key);
  }

  private placeCamera(now: number) {
    if (!this.active) return;
    const to = this.active.pose();
    let pos = to.pos, tgt = to.target;
    if (this.flight) {
      const f = this.flight;
      // Frame yang tertahan (unggah ke GPU, kompilasi) tidak boleh membuat kamera melompat: jam penerbangan ditahan.
      const gap = now - f.last;
      if (gap > 100) f.start += gap - 16;
      f.last = now;
      const t = Math.min(1, (now - f.start) / f.dur);
      const e = easeInOut(t);
      const a = f.from.pos.toArray() as [number, number, number];
      const b = to.pos.toArray() as [number, number, number];
      pos = new Vector3(...quadBezier(a, flightControl(a, b), b, e));
      tgt = f.from.target.clone().lerp(to.target, e);
      if (t >= 1) {
        if (f.prev) f.prev.group.visible = false;
        this.canvas.dataset.flightMs = String(Math.round(f.dur)); // durasi animasi efektif
        this.canvas.dataset.flightWallMs = String(Math.round(now - f.wall0)); // termasuk frame yang tertahan
        this.flight = null;
        this.opts.onFlight?.(false);
      }
    }
    const offset = pos.clone().sub(tgt);
    const par = this.opts.parallax && !this.opts.reduced ? (2 * Math.PI) / 180 : 0;
    offset.applyAxisAngle(new Vector3(0, 1, 0), this.yaw + this.pointer.x * -par);
    const right = new Vector3().crossVectors(offset, new Vector3(0, 1, 0)).normalize();
    offset.applyAxisAngle(right, this.pitch + this.pointer.y * par);
    this.camera.position.copy(tgt).add(offset);
    this.camera.lookAt(tgt);
    this.camTgt.copy(tgt);
  }

  private warmUp(): void {
    this.warm = "proses";
    const t0 = performance.now();
    // Segitiga layar penuh dengan atribut yang SAMA seperti milik postprocessing (position + uv, tanpa normal): atribut
    // lain mengubah kunci program (mis. HAS_NORMAL) sehingga shader yang dikompilasi di sini tidak terpakai.
    const quad = new BufferGeometry();
    quad.setAttribute("position", new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    quad.setAttribute("uv", new BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2));
    const post = new Scene();
    for (const m of postMaterials(this.ensureComposer().passes)) {
      const mesh = new Mesh(quad, m);
      mesh.frustumCulled = false;
      post.add(mesh);
    }
    const done = () => {
      if (this.warm === "siap" || this.disposed) return;
      this.warm = "siap";
      this.canvas.dataset.warmMs = String(Math.round(performance.now() - t0));
      post.clear();
      quad.dispose();
      this.invalidate();
      this.scheduleCheck();
    };
    // Gambar awal ke target 1×1 di tugas-tugas pendek: unggah geometri ke GPU dan inisialisasi uniform material terjadi
    // di sini, bukan di frame pertama (terukur 70–90 ms di CPU 4× tanpa langkah ini, bagian 18 tahap 5). Anak ruang aktif
    // digambar bergiliran (yang lain disembunyikan sementara), sebanyak muat dalam PREDRAW_SLICE_MS per tugas.
    const rt = new WebGLRenderTarget(1, 1);
    let kid = 0;
    // Galat di langkah mana pun: gerbang langsung selesai dan frame menggambar seperti sebelum bagian 18.
    const guard = (f: () => void) => () => { try { f(); } catch { rt.dispose(); done(); } };
    const predraw = () => {
      if (this.warm === "siap" || this.disposed) { rt.dispose(); return; }
      const room = this.active;
      if (!room) { rt.dispose(); done(); return; }
      if (kid === 0 && !this.flight) this.placeCamera(performance.now()); // kamera di pose ruang: frustum culling sama
      const r = this.renderer, prev = r.getRenderTarget(), kids = room.group.children;
      const shown = kids.map((k) => k.visible);
      const end = performance.now() + PREDRAW_SLICE_MS;
      r.setRenderTarget(rt);
      try {
        while (kid < kids.length && performance.now() < end) {
          if (shown[kid]) {
            kids.forEach((k, j) => { k.visible = j === kid; });
            r.render(this.scene, this.camera);
          }
          kid++;
        }
      } finally {
        kids.forEach((k, j) => { k.visible = shown[j]; });
        r.setRenderTarget(prev);
      }
      if (kid < kids.length) { setTimeout(guard(predraw), 0); return; }
      rt.dispose();
      done();
    };
    // Shader siap: ambil lokasi uniform/atribut per program di tugas-tugas pendek, baru gambar pertama.
    let compiled = false;
    const prefetch = () => {
      if (compiled) return;
      compiled = true;
      const progs = [...(this.renderer.info.programs ?? [])];
      const slice = () => {
        if (this.warm === "siap" || this.disposed) return;
        const end = performance.now() + UNIFORM_SLICE_MS;
        while (progs.length && performance.now() < end) progs.pop()?.getUniforms();
        if (progs.length) setTimeout(guard(slice), 0);
        else setTimeout(guard(predraw), 0);
      };
      guard(slice)();
    };
    // Tiap langkah di tugas sendiri: composer (di frame ini), kirim shader scene, kirim shader pasca-proses. Digabung,
    // ketiganya terukur 55–60 ms dalam satu frame di CPU 4× (bagian 18 tahap 5).
    const r = this.renderer;
    const next = (f: () => void) => setTimeout(() => { if (this.warm === "proses" && !this.disposed) f(); }, 0);
    next(() => {
      const scene = r.compileAsync(this.scene, this.camera);
      scene.catch(() => undefined);
      next(() => void Promise.all([scene, r.compileAsync(post, this.camera)]).then(prefetch, prefetch));
    });
    // Batas waktu hanya untuk MENUNGGU kompilasi (bila compileAsync tak kunjung selesai). Setelah itu langkah pendek di atas
    // selalu maju; memotongnya membuat frame pertama mengerjakan sisanya sekaligus (terukur frame ±55 ms tepat 1,5 dtk
    // setelah gerbang dimulai, saat widget kripto bergantian memakai thread; bagian 19 tahap 5).
    setTimeout(() => { if (!compiled) done(); }, WARM_MAX_MS);
  }

  /**
   * Kompilasi shader ruang (ctx.compile) di tugas tersendiri, bukan di dalam pembangunan ruang: three menyusun sumber
   * shader di thread utama (terukur ±40 ms di CPU 4×, bagian 18 tahap 5). Sebelum gerbang berjalan tidak perlu:
   * gerbang mengompilasi seluruh scene. Frame menunggu tugas ini DAN selesainya compileAsync (paling lama WARM_MAX_MS),
   * agar program baru tidak ditautkan sinkron saat menggambar: tanpa penantian ini frame pertama sesudahnya menunggu
   * tautan shader 119–183 ms di CPU 4× (bagian 21 tahap 5).
   */
  private queueCompile(): void {
    if (this.warm === "belum" || this.compileTimer || this.disposed) return;
    this.compileTimer = window.setTimeout(() => {
      this.compileTimer = 0;
      if (this.disposed) return;
      const t0 = (this.compiling = performance.now());
      const end = () => { if (this.compiling !== t0 || this.disposed) return; this.compiling = 0; this.invalidate(); };
      void this.renderer.compileAsync(this.scene, this.camera).then(end, end);
      setTimeout(end, WARM_MAX_MS);
    }, 0);
  }

  /** Cek tautan dijadwalkan ulang: setelah gerbang kompilasi dan setelah pindah ruang (program ruang baru). */
  private scheduleCheck(): void {
    clearTimeout(this.checkTimer);
    this.checkTimer = window.setTimeout(() => this.checkPrograms(), PROGRAM_CHECK_MS);
  }

  /** Cek status tautan program shader SETELAH frame pertama (bukan di jalur render), tiap program sekali saja. */
  private checkPrograms(): void {
    if (this.disposed) return;
    const gl = this.renderer.getContext();
    const failed = failedPrograms(gl, this.renderer.info.programs ?? [], this.checkedPrograms);
    this.canvas.dataset.shaderCek = String(this.checkedPrograms.size);
    if (failed.length) this.canvas.dataset.shaderGalat = [this.canvas.dataset.shaderGalat, ...failed].filter(Boolean).join(",");
  }

  private frame(now: number) {
    this.raf = 0;
    if (this.disposed || this.paused || document.hidden) return;
    // Gerbang baru dimulai setelah ada ruang aktif. Sejak pembuatan renderer dan pembangunan ruang dipisah ke dua tugas
    // (bagian 16), frame pertama bisa jatuh di antaranya; gerbang lalu mengompilasi scene kosong dan program ruang
    // ditautkan di gambar pertama (terukur 4–6 program, bagian 18). go() memanggil invalidate().
    if (this.warm !== "siap") { if (this.warm === "belum" && this.active) this.warmUp(); return; } // done() memanggil invalidate()
    if (this.compileTimer || this.compiling) return; // queueCompile() memanggil invalidate() setelah kompilasi selesai
    const state = this.opts.reduced ? "aktif" : idleState(performance.now() - this.lastActivity, !!this.flight);
    if (state !== this.idle) { this.idle = state; this.canvas.dataset.idle = state; this.opts.onIdle?.(state); if (state === "diam") this.checkPrograms(); }
    if (state === "diam") return; // render berhenti; invalidate() berikutnya menjalankan loop lagi
    // Mode hemat: lewati frame vsync sampai ±33 ms sejak frame terakhir (30 FPS). Tanpa render, tanpa biaya GPU.
    if (state === "hemat" && now - this.lastT < SLOW_FRAME_MS - 4) { this.raf = requestAnimationFrame((x) => this.frame(x)); return; }
    const dt = now - this.lastT;
    this.lastT = now;
    const t = now / 1000;
    if (!this.opts.reduced) for (const r of this.rooms.values()) if (r.group.visible) r.update?.(t);
    this.placeCamera(now);
    this.renderer.info.reset();
    this.ensureComposer().render(dt / 1000);
    if (this.opts.onAnchors && this.active?.anchors) {
      const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
      const cam = this.camera;
      this.opts.onAnchors(this.active.anchors((v) => {
        const p = v.clone().project(cam);
        return { x: (p.x * 0.5 + 0.5) * w, y: (-p.y * 0.5 + 0.5) * h, visible: p.z < 1 && Math.abs(p.x) < 1.1 && Math.abs(p.y) < 1.1 };
      }));
    }
    this.opts.onFrame?.(dt, now, state === "hemat");
    // Jangan menjadwalkan frame kedua bila invalidate() sudah dipanggil selama frame ini (mis. animasi ruang):
    // tanpa pemeriksaan ini loop render berlipat ganda tiap frame (terukur 288 callback/2 s, FPS turun ke ±4).
    if (!this.raf && (!this.opts.reduced || this.flight)) this.raf = requestAnimationFrame((x) => this.frame(x));
  }

  dispose(): void {
    this.disposed = true;
    clearTimeout(this.checkTimer);
    clearTimeout(this.compileTimer);
    if (this.raf) cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    for (const [t, type, f] of this.listeners) t.removeEventListener(type, f);
    for (const r of this.rooms.values()) r.dispose();
    disposeTree(this.scene);
    this.composer?.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}

export const newGroup = (x = 0, y = 0, z = 0): Group => {
  const g = new Group();
  g.position.set(x, y, z);
  return g;
};
