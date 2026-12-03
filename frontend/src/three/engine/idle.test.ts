import { describe, expect, it } from "vitest";
import { IDLE_FULL_MS, IDLE_STOP_MS, idleState } from "./idle";

describe("idleState (hemat daya saat diam)", () => {
  it("aktif → hemat → diam menurut waktu sejak aktivitas", () => {
    expect(idleState(0, false)).toBe("aktif");
    expect(idleState(IDLE_FULL_MS - 1, false)).toBe("aktif");
    expect(idleState(IDLE_FULL_MS, false)).toBe("hemat");
    expect(idleState(IDLE_STOP_MS - 1, false)).toBe("hemat");
    expect(idleState(IDLE_STOP_MS, false)).toBe("diam");
  });
  it("penerbangan kamera selalu aktif", () => {
    expect(idleState(IDLE_STOP_MS * 10, true)).toBe("aktif");
  });
});
