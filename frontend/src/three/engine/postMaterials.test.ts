import { describe, expect, it } from "vitest";
import { PerspectiveCamera, Scene } from "three";
import { BloomEffect, EffectPass, RenderPass, VignetteEffect } from "postprocessing";
import { postMaterials } from "./director";

describe("postMaterials (gerbang kompilasi shader)", () => {
  it("mengumpulkan materi layar penuh termasuk pass di dalam bloom, tanpa duplikat", () => {
    const cam = new PerspectiveCamera();
    const passes = [new RenderPass(new Scene(), cam), new EffectPass(cam, new BloomEffect({ mipmapBlur: true }), new VignetteEffect())];
    const mats = postMaterials(passes);
    const names = mats.map((m) => m.constructor.name);
    for (const n of ["EffectMaterial", "LuminanceMaterial", "DownsamplingMaterial", "UpsamplingMaterial"]) expect(names, n).toContain(n);
    expect(new Set(mats).size).toBe(mats.length);
  });
});
