import { describe, expect, it } from "vitest";
import { IDLE_FULL_MS, IDLE_STOP_MS, idleState, keyWakesScene } from "./idle";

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
  it("mengetik di kolom teks tidak membangunkan scene; tombol di kontrol lain dan di halaman tetap membangunkan", () => {
    for (const t of [{ tagName: "INPUT", type: "text" }, { tagName: "input", type: "number" }, { tagName: "INPUT", type: "search" }, { tagName: "TEXTAREA" }, { tagName: "DIV", isContentEditable: true }])
      expect(keyWakesScene(t), JSON.stringify(t)).toBe(false);
    for (const t of [null, { tagName: "BODY" }, { tagName: "BUTTON" }, { tagName: "INPUT", type: "range" }, { tagName: "INPUT", type: "checkbox" }, { tagName: "SELECT" }, { tagName: "CANVAS" }])
      expect(keyWakesScene(t), JSON.stringify(t)).toBe(true);
  });
});
