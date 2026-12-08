// Lencana FPS mode pengembang (Pengaturan → "Tampilkan FPS") untuk halaman ber-scene selain landing, yang sudah punya
// HUD sendiri (#hud-fps). Menampilkan juga keadaan loop render (aktif / hemat / diam, bagian 14 dan 21–21b tahap 5),
// sehingga pemilik proyek bisa memeriksa mode hemat langsung di ponsel tanpa DevTools (bagian 22 tahap 5).
import type { SettingsStore } from "../settings/store";
import type { Stage, StageStatus } from "../three/stage";
import { h } from "../ui/dom";

/** Teks lencana, atau null bila lencana disembunyikan. Murni, untuk diuji. */
export function devFpsText(s: Pick<StageStatus, "room" | "level" | "fps" | "idle">, on: boolean): string | null {
  if (!on || !s.room || s.room === "core" || s.level === "off") return null;
  if (s.idle === "diam") return "diam · render berhenti";
  const fps = s.fps || "mengukur FPS…";
  if (s.idle === "hemat") return `${fps} · hemat (maks. 30 FPS)`;
  if (s.idle === "aktif") return `${fps} · aktif`;
  return fps;
}

/** Pasang lencana sekali untuk seluruh aplikasi. Hanya teks; tidak menerima input (pointer-events: none). */
export function installDevFps(stage: Stage, settings: SettingsStore): void {
  const el = h("div", { class: "dev-fps", id: "dev-fps", "aria-hidden": "true", hidden: true });
  document.body.append(el);
  const update = () => {
    const t = devFpsText(stage.status(), settings.get().devFps);
    el.hidden = t === null;
    if (t !== null && el.textContent !== t) el.textContent = t;
  };
  stage.subscribe(update);
  settings.subscribe(update);
}
