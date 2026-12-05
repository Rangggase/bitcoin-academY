// Pembantu DOM kecil. Teks pengguna selalu lewat textContent (bukan innerHTML) agar aman dari XSS.
type Child = Node | string | null | undefined | false;
type Attrs = Record<string, string | boolean | number | EventListener | undefined>;

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Attrs = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === false) continue;
    if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2).toLowerCase(), v as EventListener);
    else if (k === "class") el.className = String(v);
    else if (k === "style") {
      // Lewat CSSOM, bukan atribut style: CSP `style-src 'self'` memblokir atribut style tetapi mengizinkan CSSOM.
      for (const decl of String(v).split(";")) {
        const i = decl.indexOf(":");
        if (i > 0) el.style.setProperty(decl.slice(0, i).trim(), decl.slice(i + 1).trim());
      }
    }
    else if (v === true) el.setAttribute(k, "");
    else el.setAttribute(k, String(v));
  }
  for (const c of children) if (c) el.append(c);
  return el;
}

/** Sisipkan HTML statis tepercaya dari konten repo (bukan dari input pengguna). */
export function trusted(html: string): HTMLElement {
  const d = document.createElement("div");
  d.className = "prose";
  d.innerHTML = html;
  // Tabel lebar dibungkus agar bisa digulir horizontal di ponsel, tanpa membuat halaman melebar.
  d.querySelectorAll("table").forEach((t) => {
    const wrap = document.createElement("div");
    wrap.className = "table-scroll";
    // Bisa difokus keyboard agar tabel yang meluap tetap bisa digulir tanpa tetikus (axe: scrollable-region-focusable).
    wrap.tabIndex = 0;
    wrap.setAttribute("role", "group");
    wrap.setAttribute("aria-label", t.querySelector("caption")?.textContent?.trim() || "Tabel (bisa digulir ke samping)");
    t.replaceWith(wrap);
    wrap.append(t);
  });
  return d;
}

export function behind(title: string, ...content: Child[]): HTMLElement {
  return h("details", { class: "behind" }, h("summary", {}, `🔍 Lihat di balik layar: ${title}`), ...content);
}

/**
 * Baris judul kolom untuk tabel yang digambar ulang SANGAT sering (tiap langkah simulasi yang berjalan otomatis).
 * Sengaja <tbody> pertama, bukan <thead>: Chromium (diuji Chromium 159, Chrome 158, Edge 158) membuat satu objek
 * MediaQuerySet (±160 B) setiap kali <thead>/<tfoot> dimasukkan ke dokumen dan tidak pernah melepasnya sampai halaman
 * dimuat ulang (bagian 17 tahap 5). Judul tetap terbaca sebagai judul kolom lewat th scope="col". Tabel yang hanya
 * digambar ulang karena klik pengguna tetap memakai <thead>.
 */
export function headRow(...cols: string[]): HTMLTableSectionElement {
  return h("tbody", { class: "head-row" }, h("tr", {}, ...cols.map((x) => h("th", { scope: "col" }, x))));
}

/** Ganti isi elemen; nilai kosong (null/false) dilewati. */
export function fill(el: HTMLElement, ...children: Child[]): void {
  el.replaceChildren(...(children.filter(Boolean) as (Node | string)[]));
}
