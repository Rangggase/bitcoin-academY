import { describe, expect, it } from "vitest";
import { IDLE_FULL_MS, IDLE_STOP_MS, idleState, invalidateActivity, keyWakesScene, typingActivity } from "./idle";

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
  it("mengetik: scene aktif langsung hemat; scene hemat/diam tetap menua (mengetik bukan aktivitas)", () => {
    const now = 100_000;
    const baruKlik = now - 500; // aktif karena klik 0,5 dtk lalu
    expect(idleState(now - typingActivity(baruKlik, now), false)).toBe("hemat");
    const hemat = now - 9_000;
    expect(typingActivity(hemat, now)).toBe(hemat);
    const diam = now - IDLE_STOP_MS - 1;
    expect(idleState(now - typingActivity(diam, now), false)).toBe("diam");
    expect(idleState(now - typingActivity(baruKlik, now), true)).toBe("aktif"); // penerbangan kamera tetap penuh
  });
  it("invalidate selama mengetik: scene paling tinggi hemat (diam → hemat agar perubahan tergambar); di luar mengetik → aktif", () => {
    const now = 200_000;
    expect(invalidateActivity(now - 20_000, now, false)).toBe(now);
    const t = invalidateActivity(now - 20_000, now, true); // diam: perubahan dari ruang tetap tergambar
    expect(idleState(now - t, false)).toBe("hemat");
    expect(idleState(now - invalidateActivity(now - IDLE_FULL_MS - 1, now, true), false)).toBe("hemat");
    // animasi 60 frame beruntun saat mengetik tidak pernah mengembalikan aktif
    let last = typingActivity(now - 100, now);
    for (let i = 0; i < 60; i++) { last = invalidateActivity(last, now + i * 16, true); expect(idleState(now + i * 16 - last, false)).toBe("hemat"); }
  });
});
