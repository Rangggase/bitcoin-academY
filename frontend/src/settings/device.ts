// Deteksi sifat perangkat untuk memilih kualitas awal (lihat quality.ts). Konteks WebGL uji langsung dilepas.
import type { DeviceInfo } from "./quality";

export function deviceInfo(): DeviceInfo {
  let webgl = false;
  let rendererName = "";
  try {
    const c = document.createElement("canvas");
    const gl = (c.getContext("webgl2") ?? c.getContext("webgl")) as WebGLRenderingContext | null;
    if (gl) {
      webgl = true;
      const ext = gl.getExtension("WEBGL_debug_renderer_info");
      rendererName = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER) ?? "");
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    }
  } catch {
    webgl = false;
  }
  return { webgl, rendererName, width: window.innerWidth, cores: navigator.hardwareConcurrency ?? 0, coarsePointer: matchMedia("(pointer: coarse)").matches };
}
