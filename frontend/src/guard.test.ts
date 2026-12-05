// Penjaga aturan keras: kunci/seed tidak boleh keluar dari memori tab.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, sep } from "node:path";
import { describe, expect, it } from "vitest";

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}
const posix = (p: string) => p.split(sep).join("/");
const src = (p: string) => readFileSync(p, "utf8").replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");
const files = walk("src").filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts") && !f.includes("wordlist"));

describe("penjaga keamanan kunci", () => {
  it("kode kripto dan widget dompet tidak memakai jaringan, penyimpanan, atau log", () => {
    const guarded = files.filter((f) => posix(f).startsWith("src/core/") || /(wallet|hd|ec|enc|expert|capstone)Widgets|txBuilderWidgets|txLabWidgets|msStudioWidgets|sighashWidgets|components[\\/](secretField|modal)\.ts/.test(f));
    expect(guarded.length).toBeGreaterThan(3);
    const banned = ["fetch(", "XMLHttpRequest", "WebSocket", "sendBeacon", "localStorage", "sessionStorage", "indexedDB", "console.", "document.cookie", "location."];
    for (const f of guarded) {
      const s = src(f);
      for (const bad of banned) expect(s.includes(bad), `${f} memakai ${bad}`).toBe(false);
    }
  });

  it("localStorage hanya dipakai di penyimpanan progres dan pengaturan visual", () => {
    const pakai = /window.localStorage|globalThis.localStorage|\blocalStorage.(get|set|remove|clear)/;
    for (const f of files) if (pakai.test(src(f))) expect(["src/progress/store.ts", "src/settings/store.ts"]).toContain(posix(f));
  });

  it("pengaturan visual tidak berisi konsep kunci/seed", () => {
    const s = src("src/settings/store.ts").toLowerCase();
    for (const w of ["mnemonic", "seed", "privatekey", "wif", "xprv", "tprv"]) expect(s.includes(w), w).toBe(false);
  });

  it("lapisan visual 3D dan landing tidak mengimpor kode kunci, dan tidak menulis judul tab", () => {
    const larangan = ["bip32", "bip39", "wallet", "extkeys", "psbt", "schnorr", "core/ec", "addresses", "multisig", "msbuild", "Widgets", "crypto"];
    const visual = files.filter((f) => /^src\/(three|modules|design|settings|components)\//.test(posix(f)));
    expect(visual.length).toBeGreaterThan(5);
    for (const f of visual) {
      const imports = [...readFileSync(f, "utf8").matchAll(/from "([^"]+)"/g)].map((m) => m[1]);
      for (const m of larangan) expect(imports.some((i) => i.includes(m)), `${f} mengimpor ${m}`).toBe(false);
      expect(src(f).includes("document.title"), `${f} menulis document.title`).toBe(false);
    }
  });

  it("penyimpanan progres tidak berisi konsep kunci/seed", () => {
    const s = src("src/progress/store.ts").toLowerCase();
    for (const w of ["mnemonic", "seed", "privatekey", "wif"]) expect(s.includes(w)).toBe(false);
  });

  it("modul jaringan (net/ dan txWidgets) tidak mengimpor kode kunci atau seed", () => {
    const larangan = ["bip32", "bip39", "wallet", "extkeys", "psbt", "schnorr", "core/ec", "addresses", "hdWidgets", "walletWidgets", "ecWidgets", "expertWidgets", "descriptor", "multisig", "crypto"];
    const netFiles = files.filter((f) => posix(f).startsWith("src/net/") || f.includes("txWidgets") || f.includes("txview") || f.includes("feeWidgets"));
    expect(netFiles.length).toBeGreaterThanOrEqual(2);
    for (const f of netFiles) {
      const imports = [...readFileSync(f, "utf8").matchAll(/from "([^"]+)"/g)].map((m) => m[1]);
      for (const m of larangan) expect(imports.some((i) => i.includes(m)), `${f} mengimpor ${m}`).toBe(false);
    }
  });

  it("penyiaran: broadcastTx hanya dirujuk oleh klien API dan akar komposisi; widget memanggil ports.broadcast tepat sekali, di balik gerbang", () => {
    for (const f of files) {
      const p = posix(f);
      if (src(f).includes("broadcastTx")) expect(["src/net/api.ts", "src/ui/portsImpl.ts"], `${p} merujuk broadcastTx`).toContain(p);
    }
    for (const p of ["src/ui/txBuilderWidgets.ts", "src/ui/capstoneWidgets.ts"]) {
      const w = src(p);
      expect(w.split("ports.broadcast(").length - 1, p).toBe(1);
      expect(w, p).toContain("if (!currentGate().allowed) return;");
      expect(w.indexOf("if (!currentGate().allowed) return;"), p).toBeLessThan(w.indexOf("ports.broadcast("));
    }
  });

  it("penyiaran ke node regtest: nodeBroadcastTx hanya di klien API dan akar komposisi; studio memanggil node.broadcast tepat sekali, di balik gerbang", () => {
    for (const f of files) {
      const p = posix(f);
      if (src(f).includes("nodeBroadcastTx")) expect(["src/net/api.ts", "src/ui/portsImpl.ts"], `${p} merujuk nodeBroadcastTx`).toContain(p);
    }
    const w = src("src/ui/msStudioWidgets.ts");
    expect(w.split("node.broadcast(").length - 1).toBe(1);
    expect(w).toContain("if (!gate().allowed) return;");
    expect(w.indexOf("if (!gate().allowed) return;")).toBeLessThan(w.indexOf("node.broadcast("));
    expect(w.split("node.mine(").length - 1).toBe(1);
  });

  it("widget node tidak memegang kunci", () => {
    const imports = [...readFileSync("src/ui/nodeWidgets.ts", "utf8").matchAll(/from "([^"]+)"/g)].map((m) => m[1]);
    for (const m of ["bip32", "bip39", "wallet", "psbt", "schnorr", "core/ec", "multisig", "msbuild"]) expect(imports.some((i) => i.includes(m)), `nodeWidgets mengimpor ${m}`).toBe(false);
  });

  it("kode kunci tidak mengimpor modul jaringan", () => {
    const keyFiles = files.filter((f) => posix(f).startsWith("src/core/") || /(wallet|hd|ec|enc|expert|capstone)Widgets|txBuilderWidgets|txLabWidgets|msStudioWidgets|sighashWidgets|components[\\/](secretField|modal)\.ts/.test(f));
    for (const f of keyFiles) {
      const imports = [...readFileSync(f, "utf8").matchAll(/from "([^"]+)"/g)].map((m) => m[1]);
      expect(imports.some((i) => i.includes("net/api") || i.includes("txWidgets") || i.includes("feeWidgets")), `${f} mengimpor modul jaringan`).toBe(false);
    }
  });

  it("katalog dan komponen tidak memanggil jaringan; modal siaran hanya memanggil onConfirm milik pemanggil", () => {
    for (const f of ["src/modules/catalog/catalog.ts", "src/components/modal.ts", "src/components/ui.ts", "src/components/secretField.ts"]) {
      const imports = [...readFileSync(f, "utf8").matchAll(/from "([^"]+)"/g)].map((m) => m[1]);
      expect(imports.some((i) => i.includes("net/")), `${f} mengimpor net/`).toBe(false);
      expect(src(f).includes("fetch("), `${f} memakai fetch`).toBe(false);
    }
    const m = src("src/components/modal.ts");
    expect(m.indexOf("await onConfirm(")).toBeGreaterThan(0);
    expect(m.indexOf("if (!ready()) return;")).toBeLessThan(m.indexOf("await onConfirm("));
  });

  it("kolom rahasia tidak punya tombol salin dan tidak menulis rahasia ke atribut", () => {
    const s = src("src/components/secretField.ts");
    expect(s.includes("clipboard")).toBe(false);
    expect(/setAttribute\([^)]*getSecret/.test(s)).toBe(false);
  });

  it("three.js dan postprocessing hanya diimpor oleh kode 3D yang dimuat malas (bundle awal tetap ringan)", () => {
    for (const f of files) {
      const p = posix(f);
      const imports = [...readFileSync(f, "utf8").matchAll(/from "([^"]+)"/g)].map((m) => m[1]);
      if (imports.some((i) => i === "three" || i === "postprocessing")) expect(/^src\/three\/(engine|rooms|objects)\/|^src\/three\/sceneHost\.ts$/.test(p), `${p} mengimpor three.js`).toBe(true);
    }
    const stage = readFileSync("src/three/stage.ts", "utf8");
    expect(/import \{[^}]*\} from "\.\/sceneHost"/.test(stage)).toBe(false); // hanya import() dinamis / type
  });
});

describe("penjaga Capstone", () => {
  it("widget Capstone hanya menyimpan fakta lewat save() yang memeriksa rahasia, tanpa akses penyimpanan langsung", () => {
    const w = src("src/ui/capstoneWidgets.ts");
    expect(w.split("cap.mergeFacts(").length - 1).toBe(1);
    expect(w.indexOf("assertPublicFacts(")).toBeLessThan(w.indexOf("cap.mergeFacts("));
    expect(/mnemonic|seedHex|recvKey|chgKey/.test(w.slice(w.indexOf("cap.mergeFacts("), w.indexOf("cap.mergeFacts(") + 40))).toBe(false);
    expect(w.includes("localStorage") || w.includes("sessionStorage")).toBe(false);
  });
});
