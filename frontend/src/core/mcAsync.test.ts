import { describe, expect, it } from "vitest";
import { simulateAsync } from "./mcAsync";
import { simulate } from "./montecarlo";

const returns = Array.from({ length: 120 }, (_, i) => Math.sin(i * 1.7) * 0.05 + 0.002);

describe("simulateAsync", () => {
  it("hasil identik dengan simulate() untuk benih yang sama (tanpa Worker: jatuh ke perhitungan sinkron)", async () => {
    const inp = { returns, horizon: 52, paths: 500, seed: 7, method: "bootstrap" as const, block: 8, drift: "nol" as const, keep: 10 };
    const a = await simulateAsync(inp);
    const b = simulate(inp);
    expect(Array.from(a.dca)).toEqual(Array.from(b.dca));
    expect(a.bands).toEqual(b.bands);
    expect(Array.from(a.kept)).toEqual(Array.from(b.kept));
  });
  it("galat validasi menjadi penolakan Promise", async () => {
    await expect(simulateAsync({ returns: [0.01], horizon: 52, paths: 500, seed: 1, method: "bootstrap", drift: "nol" })).rejects.toThrow(/minimal 20/);
  });
});
