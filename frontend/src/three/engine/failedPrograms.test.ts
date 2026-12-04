import { describe, expect, it } from "vitest";
import { failedPrograms } from "./director";

const LINK_STATUS = 0x8b82;
const fakeGl = (bad: Set<string>, asked: string[]) => ({
  LINK_STATUS,
  getProgramParameter: (p: WebGLProgram, k: number) => {
    asked.push(String((p as unknown as { tag: string }).tag));
    return k === LINK_STATUS ? !bad.has((p as unknown as { tag: string }).tag) : null;
  },
}) as unknown as Pick<WebGL2RenderingContext, "getProgramParameter" | "LINK_STATUS">;

describe("failedPrograms", () => {
  it("melaporkan program yang gagal ditautkan dan tiap program hanya ditanya sekali", () => {
    const asked: string[] = [];
    const gl = fakeGl(new Set(["b"]), asked);
    const checked = new Set<number>();
    const progs = [{ id: 1, name: "A", program: { tag: "a" } }, { id: 2, name: "", program: { tag: "b" } }];
    expect(failedPrograms(gl, progs, checked)).toEqual(["#2"]);
    expect(failedPrograms(gl, [...progs, { id: 3, name: "C", program: { tag: "c" } }], checked)).toEqual([]);
    expect(asked).toEqual(["a", "b", "c"]);
    expect([...checked]).toEqual([1, 2, 3]);
  });
});
