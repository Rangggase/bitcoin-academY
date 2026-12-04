// Halaman ringan yang ikut bundle awal (landing, peta, glosarium, keamanan). Halaman level dan capstone beserta widget,
// visual, dan kriptografinya ada di levelPages.ts yang dimuat malas (bagian 15 tahap 5: muat awal ponsel).
import { GLOSSARY, MODULES, levelMeta, requirementsOf } from "../content/registry";
import { EDU_BANNER } from "../content/eduNote";
import { type CapstoneStore, LEVEL_LABEL, LEVELS, type LevelId, type ModuleId, type ProgressStore } from "../progress/store";
import { h, trusted } from "./dom";

export const pct = (f: number) => `${Math.round(f * 100)}%`;
export const bar = (f: number) =>
  h("div", { class: "bar", role: "progressbar", "aria-label": "Progres level selesai", "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": String(Math.round(f * 100)) }, h("span", { style: `width:${pct(f)}` }));

/** Kartu empat modul dengan progres level (dipakai di landing dan beranda). */
export function moduleCards(store: ProgressStore): HTMLElement {
  return h(
    "div",
    { class: "cards" },
    ...MODULES.map((m) => {
      const done = LEVELS.filter((l) => store.isComplete(m.id, l, requirementsOf(m.id, l))).length;
      return h(
        "a",
        { class: "card", href: `#/modul/${m.id}` },
        h("h2", {}, m.title),
        h("p", {}, m.goal),
        bar(done / LEVELS.length),
        h("small", {}, `${done} dari ${LEVELS.length} level selesai`),
      );
    }),
  );
}

export function homePage(store: ProgressStore): HTMLElement {
  return h(
    "div",
    {},
    h("h1", {}, "Bitcoin Academy"),
    h("p", { class: "lead" }, "Belajar Bitcoin dari dasar sampai expert, dengan melihat proses di balik layar. Hanya jaringan uji; bukan dompet dana nyata dan bukan alat investasi."),
    moduleCards(store),
    h("p", { class: "note" }, "Progres belajar tersimpan hanya di browser ini (localStorage). Tanpa akun, tanpa server."),
  );
}

export function modulePage(store: ProgressStore, id: ModuleId): HTMLElement {
  const meta = MODULES.find((m) => m.id === id);
  if (!meta) return notFound();
  const reqOf = (l: LevelId) => requirementsOf(id, l);
  return h(
    "div",
    {},
    h("nav", { "aria-label": "Jejak halaman", class: "crumb" }, h("a", { href: "#/" }, "Beranda"), " / ", meta.title),
    h("h1", {}, meta.title),
    id === "m4" ? eduBanner() : null,
    h("p", { class: "lead" }, meta.goal),
    h(
      "ol",
      { class: "levels" },
      ...LEVELS.map((l) => {
        const content = levelMeta(id, l);
        const unlocked = store.isUnlocked(id, l, reqOf);
        const frac = store.fraction(id, l, reqOf(l));
        const done = store.isComplete(id, l, reqOf(l));
        const status = !content ? "Belum tersedia" : !unlocked ? "🔒 Terkunci: selesaikan level sebelumnya" : done ? "✅ Selesai" : "Terbuka";
        const inner = [h("strong", {}, LEVEL_LABEL[l]), h("span", { class: "status" }, status), content && unlocked ? bar(frac) : null];
        return h("li", { class: unlocked && content ? "lv open" : "lv locked" }, content && unlocked ? h("a", { href: `#/modul/${id}/${l}` }, ...inner) : h("div", {}, ...inner));
      }),
    ),
  );
}

/** Level yang sudah punya visual 3D sendiri (ruang level tiga zona). Level lain memakai tata letak teks biasa. */
export function levelSceneId(m: ModuleId, l: LevelId): string | null {
  const id = `lv-${m}-${l}`;
  return ["lv-m1-pemula", "lv-m2-pemula", "lv-m1-menengah", "lv-m2-menengah", "lv-m3-pemula", "lv-m3-menengah", "lv-m2-mahir", "lv-m2-expert", "lv-m3-mahir", "lv-m3-expert", "lv-m1-mahir", "lv-m1-expert", "lv-m4-pemula", "lv-m4-menengah", "lv-m4-mahir", "lv-m4-expert"].includes(id) ? id : null;
}

export function glossaryPage(prefill = ""): HTMLElement {
  const input = h("input", { type: "search", id: "cari", placeholder: "Cari istilah…", autocomplete: "off", value: prefill }) as HTMLInputElement;
  const list = h("dl", { class: "gloss" });
  const draw = () => {
    const q = input.value.trim().toLowerCase();
    list.replaceChildren(
      ...GLOSSARY.filter((g) => !q || g.term.toLowerCase().includes(q) || g.definition.toLowerCase().includes(q)).flatMap((g) => [h("dt", {}, g.term), h("dd", {}, g.definition)]),
    );
  };
  input.addEventListener("input", draw);
  draw();
  return h("div", {}, h("h1", {}, "Glosarium"), h("label", { for: "cari" }, "Cari", input), list);
}

export function securityPage(store: ProgressStore, cap?: CapstoneStore): HTMLElement {
  return h(
    "div",
    {},
    h("h1", {}, "Keamanan dan batasan"),
    trusted(`
      <ul>
        <li><b>Hanya jaringan uji</b> (testnet4/signet/regtest). Tidak ada mainnet dan tidak ada dana nyata.</li>
        <li><b>Kunci dan seed hanya ada di memori tab Anda.</b> Tidak dikirim ke server, tidak ditulis ke log, tidak ditaruh di URL.</li>
        <li><b>Progres belajar</b> disimpan di localStorage browser ini. Menghapus data situs menghapus progres.</li>
        <li><b>Bukan saran investasi.</b> Semua simulasi harga bersifat edukatif.</li>
        <li><b>Kode kripto di sini untuk belajar</b> dan belum diaudit sebagai produk dompet.</li>
      </ul>`),
    h("h2", {}, "Data progres"),
    h("button", { type: "button", class: "ghost", onclick: () => { if (confirm("Hapus semua progres belajar di browser ini?")) { store.reset(); cap?.reset(); location.hash = "#/"; location.reload(); } } }, "Hapus semua progres"),
  );
}

/** Wajib di setiap halaman Modul 4: hasilnya simulasi edukatif, bukan saran investasi. */
export function eduBanner(): HTMLElement {
  return h("p", { class: "banner-inline", role: "note", id: "m4-edu" }, h("b", {}, "Simulasi edukatif. "), EDU_BANNER);
}

export function notFound(msg = "Halaman tidak ditemukan."): HTMLElement {
  return h("div", {}, h("h1", {}, msg), h("a", { href: "#/" }, "Kembali ke beranda"));
}
