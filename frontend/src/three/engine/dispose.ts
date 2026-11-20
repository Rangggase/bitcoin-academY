// Membersihkan geometry, material, dan texture dari pohon objek three.js (mencegah kebocoran memori GPU).
import type { Material, Object3D, Texture } from "three";

export function disposeTree(root: Object3D): void {
  root.traverse((o) => {
    const m = o as Object3D & { geometry?: { dispose(): void }; material?: Material | Material[] };
    m.geometry?.dispose();
    const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
    for (const mat of mats) {
      for (const v of Object.values(mat)) if (v && typeof v === "object" && (v as Texture).isTexture) (v as Texture).dispose();
      const u = (mat as Material & { uniforms?: Record<string, { value: unknown }> }).uniforms;
      if (u) for (const x of Object.values(u)) if (x.value && (x.value as Texture).isTexture) (x.value as Texture).dispose();
      mat.dispose();
    }
  });
}
