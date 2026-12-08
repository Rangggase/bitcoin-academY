// Stage tingkat aplikasi: satu canvas yang bertahan lintas halaman, dipakai bergantian oleh ruang-ruang 3D.
// TIDAK mengimpor three.js: kode 3D (sceneHost) dimuat malas saat pertama dibutuhkan. Mengurus kualitas adaptif,
// gerakan dikurangi (transisi menjadi fade), fallback 2D, loader, dan meneruskan anchor/klik ke halaman.
import landUrl from "./data/land.bin?url";
import { miningLoader } from "../components/feedback";
import { deviceInfo } from "../settings/device";
import { type QualityLevel, QualityGovernor, initialQuality } from "../settings/quality";
import type { SettingsStore, VisualSettings } from "../settings/store";
import { h } from "../ui/dom";
import type { ChainBlock } from "./data/blocks";
import type { StationData } from "./data/orbit";
import type { IdleState } from "./engine/idle";
import { networkSvg } from "./fallback/networkSvg";
import { orbitSvg } from "./fallback/orbitSvg";
import type { Host, LevelView } from "./sceneHost";

export type SceneSpec = { room: "core" } | { room: "orbit"; focus: string | null } | { room: "level"; id: string };
const roomId = (s: SceneSpec) => (s.room === "level" ? s.id : s.room);
export type Anchors = Map<string, { x: number; y: number; visible: boolean }>;
/** `idle`: keadaan loop render (aktif 60 FPS / hemat 30 FPS / diam); null bila scene 3D belum atau tidak berjalan. */
export interface StageStatus { level: QualityLevel; note: string; fps: string; flying: boolean; room: string | null; idle: IdleState | null }

export interface Stage {
  show(spec: SceneSpec | null): void;
  setScroll(p: number): void;
  setBlocks(b: ChainBlock[]): void;
  setStations(s: StationData[]): void;
  highlight(id: string | null, level?: number | null): void;
  /** Kirim data tampilan ke ruang level (hanya struktur/nilai publik, lihat data/levelViews.ts). */
  levelView(id: string, v: LevelView): void;
  /** Pusatkan gambar 3D di zona Visual (koordinat layar), atau null untuk tengah layar. */
  setViewRect(r: { x: number; w: number; y?: number; h?: number } | null): void;
  onAnchors(cb: ((a: Anchors) => void) | null): void;
  onPick(cb: ((key: string) => void) | null): void;
  subscribe(cb: (s: StageStatus) => void): () => void;
  status(): StageStatus;
  resetView(): void;
  dim(on: boolean): void;
}

const NAME: Record<QualityLevel, string> = { high: "Tinggi", medium: "Sedang", low: "Rendah", off: "Mati (2D)" };
export const qualityName = (l: QualityLevel) => NAME[l];

export function createStage(settings: SettingsStore): Stage {
  const device = deviceInfo();
  const media = matchMedia("(prefers-reduced-motion: reduce)");
  const reduced = () => settings.get().motion === "reduced" || media.matches;
  let canvas = h("canvas", { class: "scene", "aria-hidden": "true", hidden: true }) as HTMLCanvasElement;
  const fallback = h("div", { class: "scene-fallback", "aria-hidden": "true" });
  document.body.prepend(canvas, fallback);

  let level: QualityLevel = initialQuality(settings.get().quality, device);
  let governor = new QualityGovernor(level);
  let note = "";
  let host: Host | null = null;
  let hostReady: Promise<Host> | null = null;
  let spec: SceneSpec | null = null;
  let shownSpec: SceneSpec | null = null; // spec terakhir yang benar-benar diterapkan ke director
  let scroll = 0;
  let blocks: ChainBlock[] = [];
  let stations: StationData[] = [];
  let anchorsCb: ((a: Anchors) => void) | null = null;
  let pickCb: ((k: string) => void) | null = null;
  const subs = new Set<(s: StageStatus) => void>();
  let fps = "";
  let flying = false;
  let idleNow: IdleState | null = null;
  let gen = 0;
  const fpsAcc = { n: 0, since: performance.now() };

  const status = (): StageStatus => ({ level, note, fps, flying, room: spec?.room ?? null, idle: host ? idleNow : null });
  const levelViews = new Map<string, LevelView>();
  let viewRect: { x: number; w: number; y?: number; h?: number } | null = null;
  const emit = () => { const s = status(); for (const f of subs) f(s); canvas.dataset.room = spec ? roomId(spec) : ""; canvas.dataset.flying = String(flying); };

  function drawFallback() {
    if (!spec) { fallback.replaceChildren(); return; }
    // Ruang level menggambar ilustrasi 2D-nya sendiri di zona Visual halaman.
    if (spec.room === "level") { fallback.replaceChildren(); return; }
    fallback.replaceChildren(spec.room === "core" ? networkSvg(blocks.length || 6) : orbitSvg(stations, spec.focus));
  }

  function freshCanvas() {
    const c = h("canvas", { class: "scene", "aria-hidden": "true" }) as HTMLCanvasElement;
    canvas.replaceWith(c);
    canvas = c;
  }

  function destroyHost() {
    gen++;
    host?.dispose();
    host = null;
    hostReady = null;
    shownSpec = null;
    idleNow = null;
    fps = "";
    freshCanvas(); // konteks WebGL lama sudah dilepas; canvas lama tidak bisa dipakai lagi
  }

  function ensureHost(): Promise<Host> {
    if (hostReady) return hostReady;
    const my = gen;
    const s = settings.get();
    const loader = miningLoader({ label: "Menyiapkan scene 3D", steps: ["Memuat modul 3D", "Menyiapkan ruang", "Menyusun scene"] });
    loader.el.classList.add("stage-loader");
    document.body.append(loader.el);
    const done = () => { loader.stop(); loader.el.remove(); };
    // Evaluasi modul three (±15–20 ms di CPU 4×) dan pembuatan renderer dipisah ke dua tugas (bagian 18 tahap 5).
    hostReady = import("./sceneHost").then((m) => new Promise<typeof m>((r) => setTimeout(() => r(m), 0))).then(({ createHost }) => {
      loader.step(1);
      if (my !== gen) throw new Error("dibatalkan");
      const hst = createHost(canvas, landUrl, {
        quality: level as Exclude<QualityLevel, "off">, reduced: reduced(), bloom: s.bloom, grain: s.grain, parallax: s.parallax,
        onFrame: (dt, now, throttled) => {
          fpsAcc.n++;
          if (now - fpsAcc.since > 1000) {
            const inf = host?.director.info();
            fps = settings.get().devFps ? `${Math.round((fpsAcc.n * 1000) / (now - fpsAcc.since))} FPS${inf ? ` · ${inf.calls} draw call · ${inf.geometries} geometri` : ""}` : "";
            if (inf) { canvas.dataset.geometries = String(inf.geometries); canvas.dataset.textures = String(inf.textures); canvas.dataset.calls = String(inf.calls); }
            fpsAcc.n = 0;
            fpsAcc.since = now;
            emit();
          }
          if (settings.get().quality !== "auto") return;
          // Frame mode hemat (30 FPS saat diam) bukan tanda perangkat lambat: jangan turunkan kualitas karenanya.
          if (throttled) { governor.reset(); return; }
          const lower = governor.frame(dt, now);
          if (lower) {
            level = lower;
            note = "diturunkan otomatis (FPS rendah)";
            rebuild();
          }
        },
        onAnchors: (a) => anchorsCb?.(a),
        onPick: (k) => pickCb?.(k),
        onFlight: (f) => { flying = f; emit(); },
        onIdle: (st) => { idleNow = st; emit(); },
      });
      host = hst;
      idleNow = "aktif"; // Director mulai aktif
      loader.step(2);
      return hst;
    });
    hostReady.then(() => { loader.step(3); setTimeout(done, 150); }, () => done());
    return hostReady;
  }

  async function apply() {
    const target = spec;
    if (!target) return;
    const my = gen;
    const fresh = !host;
    let hst: Host;
    try {
      hst = await ensureHost();
      // Host baru: pembuatan renderer (±100 ms di ponsel) dan pembangunan ruang (±100 ms) dipisah ke dua tugas agar thread
      // utama tidak terblokir ±200 ms sekaligus (bagian 16 tahap 5). Tanpa jeda ini lanjutan `await` berjalan sebagai
      // microtask di tugas yang sama.
      if (fresh) await new Promise((r) => setTimeout(r, 0));
    } catch (e) {
      if (my !== gen) return;
      level = "off";
      note = `scene 3D gagal dimuat (${e instanceof Error ? e.message.slice(0, 100) : "galat"}); mode 2D`;
      document.body.dataset.scene = "2d";
      drawFallback();
      emit();
      return;
    }
    if (my !== gen || spec !== target) return;
    const prev = shownSpec;
    if (target.room === "core") {
      const core = await hst.ensureCore(() => undefined);
      if (my !== gen || spec !== target) return;
      core.setScroll(scroll);
      if (blocks.length) core.setBlocks(blocks);
    } else if (target.room === "orbit") {
      const orb = hst.orbit();
      if (stations.length) orb.setStations(stations);
      orb.setFocus(target.focus);
    } else {
      const lr = hst.levelRoom(target.id);
      const v = levelViews.get(target.id);
      if (lr && v) (lr.apply as (x: LevelView) => void)(v);
    }
    hst.director.setViewRect(viewRect);
    hst.director.setPaused(false);
    canvas.hidden = false;
    prewarm(hst);
    fallback.replaceChildren();
    const instant = !prev;
    const same = !!prev && roomId(prev) === roomId(target);
    if (reduced() && !instant) {
      // Gerakan dikurangi: transisi ruang menjadi fade singkat, kamera melompat tanpa terbang.
      canvas.classList.add("scene-fade");
      await new Promise((r) => setTimeout(r, 180));
      if (my !== gen || spec !== target) return;
      hst.go(roomId(target), true);
      canvas.classList.remove("scene-fade");
    } else if (same) hst.director.retarget();
    else hst.go(roomId(target), instant);
    shownSpec = target;
    emit();
  }

  /** Siapkan ruang lain di latar (bangun + kompilasi shader) agar penerbangan pertama ke sana tidak tersendat. */
  let warmed = false;
  function prewarm(hst: Host) {
    // Di perangkat sentuh/kualitas Rendah CPU terbatas: jangan bangun ruang lain di latar (terukur menaikkan TBT mobile).
    if (warmed || device.coarsePointer || level === "low") return;
    warmed = true;
    const idle = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback ?? ((cb: () => void) => setTimeout(cb, 300));
    idle(() => {
      if (host !== hst) return;
      const orb = hst.orbit();
      if (stations.length) orb.setStations(stations);
      hst.director.ctx.compile();
    }, { timeout: 2500 });
  }

  function rebuild() {
    warmed = false;
    destroyHost();
    governor = new QualityGovernor(level);
    show(spec);
  }

  function show(next: SceneSpec | null) {
    spec = next;
    if (!next) {
      canvas.hidden = true;
      fallback.replaceChildren();
      host?.director.setPaused(true);
      shownSpec = null;
      document.body.dataset.scene = "none";
      emit();
      return;
    }
    document.body.dataset.scene = level === "off" ? "2d" : "3d";
    if (level === "off") { canvas.hidden = true; drawFallback(); emit(); return; }
    if (!host) drawFallback(); // ilustrasi tampil sampai scene siap (teks tidak menunggu WebGL)
    // Pembangunan pertama menunggu browser senggang agar teks dan interaksi didahulukan.
    const idle = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    if (!host && !hostReady && idle) idle(() => void apply(), { timeout: 1200 });
    else void apply();
    emit();
  }

  let prevSettings: VisualSettings = settings.get();
  settings.subscribe((s) => {
    const changed = s.quality !== prevSettings.quality || s.motion !== prevSettings.motion || s.bloom !== prevSettings.bloom || s.grain !== prevSettings.grain || s.parallax !== prevSettings.parallax;
    prevSettings = s;
    if (!changed) { emit(); return; }
    level = initialQuality(s.quality, device);
    note = "";
    rebuild();
  });
  media.addEventListener("change", () => rebuild());

  return {
    show,
    setScroll(p) {
      scroll = p;
      if (spec?.room === "core" && host) void host.ensureCore(() => undefined).then((c) => c.setScroll(p));
    },
    setBlocks(b) {
      blocks = b;
      host?.setBlocks(b);
      if (level === "off" && spec?.room === "core") drawFallback();
    },
    setStations(s) {
      stations = s;
      if (host) host.setStations(s);
      if (level === "off" || !host) drawFallback();
    },
    highlight(id, lvl = null) {
      if (host && spec?.room === "orbit") host.orbit().highlight(id, lvl);
    },
    levelView(id, v) {
      levelViews.set(id, v);
      if (host && spec?.room === "level" && spec.id === id) {
        const lr = host.levelRoom(id);
        if (lr) (lr.apply as (x: LevelView) => void)(v);
      }
    },
    setViewRect(r) {
      viewRect = r;
      host?.director.setViewRect(r);
    },
    onAnchors(cb) { anchorsCb = cb; },
    onPick(cb) { pickCb = cb; },
    subscribe(cb) { subs.add(cb); cb(status()); return () => subs.delete(cb); },
    status,
    resetView() { host?.director.resetView(); },
    dim(on) { canvas.classList.toggle("scene-dim", on); fallback.classList.toggle("scene-dim", on); },
  };
}
