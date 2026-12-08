import { describe, expect, it } from "vitest";
import { devFpsText } from "./devFps";

describe("devFpsText (lencana FPS mode pengembang)", () => {
  const base = { room: "level", level: "medium" as const, fps: "60 FPS · 40 draw call · 30 geometri", idle: "aktif" as const };
  it("tersembunyi bila mode pengembang mati, tanpa scene, di landing (punya HUD sendiri), atau mode 2D", () => {
    expect(devFpsText(base, false)).toBeNull();
    expect(devFpsText({ ...base, room: null }, true)).toBeNull();
    expect(devFpsText({ ...base, room: "core" }, true)).toBeNull();
    expect(devFpsText({ ...base, level: "off" }, true)).toBeNull();
  });
  it("menampilkan FPS dan keadaan loop: aktif, hemat, diam (FPS lama tidak ditampilkan saat render berhenti)", () => {
    expect(devFpsText(base, true)).toBe("60 FPS · 40 draw call · 30 geometri · aktif");
    expect(devFpsText({ ...base, room: "orbit", fps: "30 FPS", idle: "hemat" }, true)).toBe("30 FPS · hemat (maks. 30 FPS)");
    expect(devFpsText({ ...base, idle: "diam" }, true)).toBe("diam · render berhenti");
    expect(devFpsText({ ...base, fps: "", idle: null }, true)).toBe("mengukur FPS…");
  });
});
