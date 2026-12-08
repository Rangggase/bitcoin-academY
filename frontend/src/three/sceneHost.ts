// Titik masuk tunggal kode three.js (dimuat malas oleh stage.ts): membuat Director dan ruang-ruangnya.
import type { QualityLevel } from "../settings/quality";
import type { ChainBlock } from "./data/blocks";
import type { StationData } from "./data/orbit";
import { type Anchor, Director } from "./engine/director";
import type { IdleState } from "./engine/idle";
import { type CoreRoom, createCoreRoom } from "./rooms/coreRoom";
import { type OrbitRoom, createOrbitRoom } from "./rooms/orbitRoom";
import type { AttackView, ChainView, DcaView, RaceView, CoinView, CurveView, HdView, MachineView, MempoolView, MineView, NetView, PipeView, StudioView, VaultView } from "./data/levelViews";
import { type ChainRoom, createChainRoom } from "./rooms/chainRoom";
import { type PipeRoom, createPipeRoom } from "./rooms/pipeRoom";
import { type MineRoom, createMineRoom } from "./rooms/mineRoom";
import { type HdRoom, createHdRoom } from "./rooms/hdRoom";
import { type CoinRoom, createCoinRoom } from "./rooms/coinRoom";
import { type MachineRoom, createMachineRoom } from "./rooms/machineRoom";
import { type CurveRoom, createCurveRoom } from "./rooms/curveRoom";
import { type VaultRoom, createVaultRoom } from "./rooms/vaultRoom";
import { type MempoolRoom, createMempoolRoom } from "./rooms/mempoolRoom";
import { type StudioRoom, createStudioRoom } from "./rooms/studioRoom";
import { type NetworkRoom, createNetworkRoom } from "./rooms/networkRoom";
import { type AttackRoom, createAttackRoom } from "./rooms/attackRoom";
import { type DcaRoom, createDcaRoom } from "./rooms/dcaRoom";
import { type RaceRoom, createRaceRoom } from "./rooms/raceRoom";
import { type VolRoom, createVolRoom } from "./rooms/volRoom";
import { type FanRoom, createFanRoom } from "./rooms/fanRoom";
import type { FanView } from "./data/fanView";
import type { VolView } from "./data/volView";

export type LevelView = ChainView | PipeView | MineView | HdView | CoinView | MachineView | CurveView | VaultView | MempoolView | StudioView | NetView | AttackView | DcaView | RaceView | VolView | FanView;
export const LEVEL_ROOMS = ["lv-m1-pemula", "lv-m2-pemula", "lv-m1-menengah", "lv-m2-menengah", "lv-m3-pemula", "lv-m3-menengah", "lv-m2-mahir", "lv-m2-expert", "lv-m3-mahir", "lv-m3-expert", "lv-m1-mahir", "lv-m1-expert", "lv-m4-pemula", "lv-m4-menengah", "lv-m4-mahir", "lv-m4-expert"] as const;

export interface HostOptions {
  quality: Exclude<QualityLevel, "off">;
  reduced: boolean;
  bloom: boolean;
  grain: boolean;
  parallax: boolean;
  onFrame: (dtMs: number, now: number, throttled: boolean) => void;
  onAnchors: (a: Map<string, Anchor>) => void;
  onPick: (key: string) => void;
  onFlight: (flying: boolean) => void;
  onIdle: (state: IdleState) => void;
}

export interface Host {
  director: Director;
  ensureCore(onLoaded: () => void): Promise<CoreRoom>;
  orbit(): OrbitRoom;
  go(room: string, instant: boolean): void;
  levelRoom(id: string): ChainRoom | PipeRoom | MineRoom | HdRoom | CoinRoom | MachineRoom | CurveRoom | VaultRoom | MempoolRoom | StudioRoom | NetworkRoom | AttackRoom | DcaRoom | RaceRoom | VolRoom | FanRoom | null;
  setBlocks(b: ChainBlock[]): void;
  setStations(s: StationData[]): void;
  dispose(): void;
}

export function createHost(canvas: HTMLCanvasElement, landUrl: string, o: HostOptions): Host {
  const director = new Director(canvas, o);
  let corePromise: Promise<CoreRoom> | null = null;
  let orbit: OrbitRoom | null = null;
  return {
    director,
    ensureCore(onLoaded) {
      corePromise ??= createCoreRoom(director.ctx, landUrl, onLoaded).then((r) => { director.addRoom(r); return r; });
      return corePromise;
    },
    orbit() {
      if (!orbit) { orbit = createOrbitRoom(director.ctx); director.addRoom(orbit); }
      return orbit;
    },
    levelRoom(id) {
      const existing = director.room<ChainRoom | PipeRoom | MineRoom | HdRoom | CoinRoom | MachineRoom | CurveRoom | VaultRoom | MempoolRoom | StudioRoom | NetworkRoom | AttackRoom | DcaRoom | RaceRoom | VolRoom | FanRoom>(id);
      if (existing) return existing;
      const r = id === "lv-m1-pemula" ? createChainRoom(director.ctx) : id === "lv-m2-pemula" ? createPipeRoom(director.ctx) : id === "lv-m1-menengah" ? createMineRoom(director.ctx) : id === "lv-m2-menengah" ? createHdRoom(director.ctx) : id === "lv-m3-pemula" ? createCoinRoom(director.ctx) : id === "lv-m3-menengah" ? createMachineRoom(director.ctx) : id === "lv-m2-mahir" ? createCurveRoom(director.ctx) : id === "lv-m2-expert" ? createVaultRoom(director.ctx) : id === "lv-m3-mahir" ? createMempoolRoom(director.ctx) : id === "lv-m3-expert" ? createStudioRoom(director.ctx) : id === "lv-m1-mahir" ? createNetworkRoom(director.ctx) : id === "lv-m1-expert" ? createAttackRoom(director.ctx) : id === "lv-m4-pemula" ? createDcaRoom(director.ctx) : id === "lv-m4-menengah" ? createRaceRoom(director.ctx) : id === "lv-m4-mahir" ? createVolRoom(director.ctx) : id === "lv-m4-expert" ? createFanRoom(director.ctx) : null;
      if (r) director.addRoom(r);
      return r;
    },
    go(room, instant) {
      director.go(room, instant);
    },
    setBlocks(b) {
      void corePromise?.then((r) => r.setBlocks(b));
    },
    setStations(s) {
      this.orbit().setStations(s);
    },
    dispose() {
      director.dispose();
    },
  };
}
