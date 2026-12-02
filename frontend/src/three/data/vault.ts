// Tata letak ruang Modul 2 Expert ("brankas"), murni dan publik: di mana tiap kunci berada, slot mana yang terisi,
// dan apakah pintu terbuka. Dipisah dari ruang 3D supaya aturannya bisa diuji tanpa WebGL.
import type { VaultView, VaultWho } from "./levelViews";

export const DOOR = { x: 1.0, y: 0.1, r: 1.85 };
export const KEY_HOME_X = -4.1;
/** Posisi simpul di mode Schnorr & Taproot. */
export const TAP = {
  P: { x: -1.9, y: 1.05 },
  t: { x: 0.35, y: -0.1 },
  root: { x: 0.35, y: -1.25 },
  A: { x: -0.5, y: -2.3 },
  B: { x: 1.2, y: -2.3 },
  Q: { x: 2.75, y: 1.05 },
} as const;

export type KeyState = "diam" | "tanda-tangan" | "slot" | "cadangan";
export interface KeyPlace { who: VaultWho; x: number; y: number; state: KeyState; slot: number | null; bad: boolean }
export interface SlotPlace { x: number; y: number; filled: boolean; bad: boolean }
export type LockState = "terkunci" | "siap" | "terbuka" | "rusak";
export interface VaultLayout { keys: KeyPlace[]; slots: SlotPlace[]; open: boolean; lock: LockState }

export function slotPos(m: number, i: number): { x: number; y: number } {
  const gap = Math.min(1.05, 2.7 / Math.max(1, m));
  return { x: DOOR.x + (i - (m - 1) / 2) * gap, y: DOOR.y - 0.1 };
}
export const keyHome = (i: number) => ({ x: KEY_HOME_X, y: 1.7 - i * 1.7 });

/**
 * Siapa masuk slot: setelah digabung, tanda tangan di dokumen gabungan menurut urutan kunci di skrip (maksimal m,
 * seperti Finalizer); setelah final, tepat tanda tangan yang ada di witness. Tanda tangan sisanya "cadangan".
 */
export function vaultLayout(v: VaultView): VaultLayout {
  const slots: SlotPlace[] = Array.from({ length: v.m }, (_, i) => ({ ...slotPos(v.m, i), filled: false, bad: false }));
  const ordered = [...v.keys].sort((a, b) => a.scriptIndex - b.scriptIndex);
  const inSlot: VaultWho[] =
    v.stage === "final" ? ordered.filter((k) => k.used).map((k) => k.who)
    : v.stage === "digabung" ? ordered.filter((k) => k.inCombined).slice(0, v.m).map((k) => k.who)
    : [];
  const keys = v.keys.map((k, i): KeyPlace => {
    const bad = k.valid === false;
    const s = inSlot.indexOf(k.who);
    if (s >= 0 && s < slots.length) {
      slots[s].filled = true;
      slots[s].bad = bad;
      return { who: k.who, x: slots[s].x, y: slots[s].y, state: "slot", slot: s, bad };
    }
    const home = keyHome(i);
    if (k.signed) return { who: k.who, x: home.x + 0.85, y: home.y, state: v.stage === "digabung" || v.stage === "final" ? "cadangan" : "tanda-tangan", slot: null, bad };
    return { who: k.who, ...home, state: "diam", slot: null, bad: false };
  });
  const filled = slots.filter((s) => s.filled).length;
  const broken = slots.some((s) => s.bad) || (v.tampered && v.keys.some((k) => k.signed && k.valid === false));
  const open = v.stage === "final" && filled === v.m && !broken;
  const lock: LockState = broken ? "rusak" : open ? "terbuka" : filled === v.m ? "siap" : "terkunci";
  return { keys, slots, open, lock };
}
