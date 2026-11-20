// Katalog komponen design system (#/katalog). Setiap komponen ditampilkan dengan varian, keadaan, dan aturan pakainya.
// Semua contoh berlabel DEMO bila bukan data sungguhan. Halaman ini tidak memanggil jaringan.
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import { ICON_NAMES, icon } from "../../components/icon";
import { broadcastConfirm, openModal } from "../../components/modal";
import { errorMessage, miningLoader, successMessage } from "../../components/feedback";
import { secretField } from "../../components/secretField";
import { button, dataCard, panel, statusBadge, tabs } from "../../components/ui";
import { contrast, over } from "../../design/contrast";
import { glyphDistance, glyphFromHash } from "../../design/glyph";
import { color, motion, typeScale } from "../../design/tokens";
import { fill, h } from "../../ui/dom";

const NS = "http://www.w3.org/2000/svg";
const PANEL = over(color["bg-panel"], color["bg-deep"]);

function glyphSvg(hash: string, size: number, label: string): SVGSVGElement {
  const svg = document.createElementNS(NS, "svg");
  for (const [k, v] of [["viewBox", "0 0 100 100"], ["width", String(size)], ["height", String(size)], ["class", "glyph"], ["role", "img"], ["aria-label", label]]) svg.setAttribute(k, v);
  const ring = document.createElementNS(NS, "circle");
  for (const [k, v] of [["cx", "50"], ["cy", "50"], ["r", "48"], ["class", "glyph-ring"]]) ring.setAttribute(k, v);
  const p = document.createElementNS(NS, "path");
  p.setAttribute("d", glyphFromHash(hash).path);
  p.setAttribute("class", "glyph-shape");
  svg.append(ring, p);
  return svg;
}

const rule = (...items: string[]) => h("ul", { class: "rules-list" }, ...items.map((t) => h("li", {}, t)));
const section = (id: string, title: string, desc: string, ...children: (Node | null)[]) =>
  h("section", { class: "cat-section", id, "aria-labelledby": `${id}-t` }, h("h2", { id: `${id}-t` }, title), h("p", { class: "lead" }, desc), ...children);

export function catalogPage(): HTMLElement {
  // ---------- Warna ----------
  const textTokens = ["text-high", "text-mid", "cyan-core", "cyan-mid", "btc-orange", "danger", "warning", "success", "teal-dim"] as const;
  const swatches = h("div", { class: "swatches" }, ...textTokens.map((k) => {
    const c1 = contrast(color[k], color["bg-deep"]);
    const c2 = contrast(color[k], PANEL);
    const pass = Math.min(c1, c2) >= 4.5;
    return h("figure", { class: "swatch" },
      h("span", { class: `swatch-chip sw-${k}`, "aria-hidden": "true" }),
      h("figcaption", {}, h("code", {}, `--${k}`), h("span", { class: "mono" }, color[k]),
        h("span", {}, `${c1.toFixed(2)} : 1 di latar · ${c2.toFixed(2)} : 1 di panel`),
        statusBadge(pass ? "ok" : "warn", pass ? "Lulus AA untuk teks" : "Bukan untuk teks")));
  }));
  const surfaces = h("div", { class: "swatches" }, ...(["bg-void", "bg-deep", "bg-panel", "bg-panel-solid", "grid-line", "line-panel"] as const).map((k) =>
    h("figure", { class: "swatch" }, h("span", { class: `swatch-chip sw-${k}`, "aria-hidden": "true" }), h("figcaption", {}, h("code", {}, `--${k}`), h("span", { class: "mono" }, color[k])))));

  // ---------- Tipografi ----------
  const type = h("div", { class: "type-scale" }, ...[...typeScale].reverse().map((px) =>
    h("p", { class: `ts ts-${px}` }, h("span", { class: "ts-meta mono" }, `${px}px`), px >= 24 ? "Pahami Bitcoin dari dalam" : "Setiap node memeriksa sendiri setiap blok.")),
    h("p", { class: "mono" }, "Data teknis: 000000000019d6689c085ae165831e934ff763ae46a2a6c172b3f1b60a8ce26f · 1.234.567 sat"),
    h("p", { class: "hud-label" }, "Label HUD · Space Grotesk kapital 12px, +0,12em"));

  // ---------- Gerak ----------
  const moveBox = h("div", { class: "motion-demo" }, h("span", { class: "motion-dot" }));
  const motionTable = h("table", { class: "kv" }, h("tbody", {}, ...Object.entries(motion).map(([k, v]) => h("tr", {}, h("th", { scope: "row" }, `--${k}`), h("td", { class: "mono" }, typeof v === "number" ? `${v} ms` : v)))));
  const moveBtn = button({ label: "Jalankan contoh gerak (komponen 320 ms)", variant: "ghost", onClick: () => moveBox.classList.toggle("moved") });

  // ---------- Tombol ----------
  const buttons = h("div", { class: "row" },
    button({ label: "Utama", variant: "primary" }), button({ label: "Sekunder", variant: "ghost" }),
    button({ label: "Bahaya", variant: "danger", icon: "warn" }), button({ label: "Momen penting", variant: "moment", icon: "cube" }),
    button({ label: "Nonaktif", variant: "primary", disabled: true }));

  // ---------- Badge & kartu data ----------
  const badges = h("div", { class: "row" },
    statusBadge("nyata", "DATA NYATA · SIGNET"), statusBadge("simulasi", "SIMULASI"), statusBadge("ilustrasi", "ILUSTRASI"),
    statusBadge("ok", "Lulus"), statusBadge("warn", "Peringatan"), statusBadge("danger", "Gagal"), statusBadge("locked", "Terkunci"));
  const cards = h("div", { class: "card-grid" },
    dataCard({ label: "Tinggi blok", value: "8", mono: true, status: { kind: "simulasi", text: "SIMULASI (DEMO)" }, source: "rantai simulasi di browser", updated: "saat halaman dimuat" }),
    dataCard({ label: "Fee rate", value: "2,00", unit: "sat/vB", mono: true, status: { kind: "ilustrasi", text: "DEMO" }, hint: "Contoh tata letak: nilai ini bukan data jaringan." }),
    dataCard({ label: "Verifikasi hash", value: "Cocok", status: { kind: "ok", text: "dihitung ulang di browser" } }));

  // ---------- Tab ----------
  const tabDemo = tabs({ label: "Contoh tab ruang modul", items: [
    { id: "materi", label: "Materi", content: () => h("p", {}, "Zona Materi: teks pelajaran. Di ponsel, tiga zona ruang modul menjadi tab seperti ini.") },
    { id: "visual", label: "Visual", content: () => h("p", {}, "Zona Visual: scene 3D. Canvas selalu disertai deskripsi teks.") },
    { id: "data", label: "Data", content: () => h("p", {}, "Zona Data: hex, hash, dan nilai antara (Lihat di balik layar).") },
  ] });

  // ---------- Modal ----------
  const modalBtn = button({ label: "Buka modal contoh", variant: "ghost", onClick: () => {
    const m = openModal({ title: "Contoh modal", body: [h("p", {}, "Fokus terkunci di dalam modal. Tekan Esc atau tombol Tutup untuk kembali; fokus kembali ke tombol pembuka.")], actions: [button({ label: "Mengerti", onClick: () => m.close() })] });
  } });
  const bcResult = h("div", { "aria-live": "polite" });
  const bcBtn = button({ label: "Buka konfirmasi siaran (DEMO)", variant: "danger", icon: "live", onClick: () => {
    broadcastConfirm({ network: "DEMO · tidak ada jaringan", recipient: "tb1qw508d6qejxtdg4y5r3zarvary0c5xw7kxpjzsx", amountSat: 10_000, feeSat: 282, feeRate: "2,00 sat/vB", word: "SIARKAN" },
      () => { fill(bcResult, successMessage("DEMO selesai: tidak ada transaksi yang dikirim ke mana pun.")); });
  } });

  // ---------- Kolom rahasia ----------
  const demoSeed = "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about";
  const secret = secretField({ label: "Contoh 12 kata (vektor uji publik BIP39)", kind: "seed", getSecret: () => demoSeed, autoHideMs: 30_000 });

  // ---------- Loader & umpan balik ----------
  const loaderBox = h("div");
  const loaderBtn = button({ label: "Jalankan loader (DEMO 3 langkah tiruan)", variant: "ghost", onClick: () => {
    const l = miningLoader({ label: "Memuat (DEMO)", steps: ["Langkah tiruan 1", "Langkah tiruan 2", "Langkah tiruan 3"] });
    fill(loaderBox, l.el);
    let d = 0;
    const t = window.setInterval(() => { l.step(++d); if (d >= 3) { clearInterval(t); l.stop(); } }, 800);
  } });
  const fbBox = h("div");
  const fbRow = h("div", { class: "row" },
    button({ label: "Contoh galat", variant: "ghost", onClick: () => fill(fbBox, errorMessage("Alamat ini untuk mainnet (bc1…).", "Gunakan alamat jaringan uji yang berawalan tb1 (signet/testnet4).")) }),
    button({ label: "Contoh sukses", variant: "ghost", onClick: () => fill(fbBox, successMessage("Level selesai. Level berikutnya terbuka.")) }));

  // ---------- Glif ----------
  const gIn = h("input", { type: "text", id: "cat-glyph", value: "Blok 1", autocomplete: "off" }) as HTMLInputElement;
  const gOut = h("div", { class: "glyph-demo", "aria-live": "polite" });
  const drawGlyph = () => {
    const a = bytesToHex(sha256(utf8ToBytes(gIn.value)));
    const b = bytesToHex(sha256(utf8ToBytes(`${gIn.value}.`)));
    fill(gOut,
      h("figure", {}, glyphSvg(a, 96, `Glif SHA-256 dari teks Anda`), h("figcaption", {}, h("code", {}, `${a.slice(0, 16)}…`))),
      h("figure", {}, glyphSvg(b, 96, `Glif setelah ditambah satu titik`), h("figcaption", {}, h("code", {}, `${b.slice(0, 16)}…`))),
      h("p", {}, `Menambah satu titik mengubah ${glyphDistance(a, b)} dari 32 jari-jari (efek avalanche).`));
  };
  gIn.addEventListener("input", drawGlyph);
  drawGlyph();

  // ---------- Ikon ----------
  const icons = h("ul", { class: "icon-grid" }, ...ICON_NAMES.map((n) => h("li", {}, icon(n, { size: 22 }), h("code", {}, n))));

  return h("div", { class: "catalog" },
    h("p", { class: "hud-label" }, "Design system"),
    h("h1", {}, "Katalog komponen"),
    h("p", { class: "lead" }, "Fondasi visual Bitcoin Academy: token, komponen, dan aturan pakainya. Contoh yang bukan data sungguhan diberi label DEMO."),
    h("nav", { "aria-label": "Isi katalog", class: "cat-toc" }, ...[["warna", "Warna"], ["tipografi", "Tipografi"], ["gerak", "Gerak"], ["tombol", "Tombol"], ["panel", "Panel HUD"], ["status", "Status & data"], ["tab", "Tab"], ["modal", "Modal"], ["rahasia", "Kolom rahasia"], ["umpan", "Loader & umpan balik"], ["glif", "Glif hash"], ["ikon", "Ikon"]].map(([id, t]) => h("a", { href: `#/katalog`, "data-jump": id }, t))),
    section("warna", "Warna", "Cyan adalah warna sistem. Oranye Bitcoin hanya untuk momen penting (≤ 5% layar). Rasio kontras dihitung langsung dari token di halaman ini.", swatches, h("h3", {}, "Permukaan dan garis"), surfaces,
      rule("Status tidak pernah dibedakan dengan warna saja: selalu ada ikon dan teks.", "--teal-dim hanya untuk titik peta dan garis, bukan teks.")),
    section("tipografi", "Tipografi", "Space Grotesk untuk judul dan label HUD, Inter untuk teks, JetBrains Mono (angka tabular) untuk hex, hash, alamat, dan txid. Semua di-host sendiri.", type),
    section("gerak", "Gerak", "Durasi dan easing dari token. Mode gerakan dikurangi membuat semua durasi menjadi 0.", motionTable, moveBtn, moveBox),
    section("tombol", "Tombol", "Tinggi minimum 44 px. Hover menaikkan glow satu tingkat. Fokus keyboard: garis cyan 2 px.", buttons,
      rule("Utama: satu per area. Bahaya: tindakan yang tidak bisa dibatalkan. Momen penting (oranye): hanya untuk penyiaran, blok baru, atau level selesai.")),
    section("panel", "Panel HUD", "Panel kaca dengan sudut potong (chamfer) dan indikator koordinat. Koordinat harus berasal dari data sungguhan atau label status.",
      h("div", { class: "card-grid" },
        panel({ label: "Panel kaca", title: "Rantai blok", coord: "SIMULASI · BLOK 8", headingLevel: 3 }, h("p", {}, "Latar semi-transparan dengan blur, untuk panel di atas scene.")),
        panel({ label: "Panel padat", title: "Mode baca", variant: "solid", headingLevel: 3 }, h("p", {}, "Tanpa blur dan glow: dipakai saat Mode baca aktif dan untuk panel besar di atas scene yang bergerak.")))),
    section("status", "Status & kartu data", "Label status data selalu terlihat: DATA NYATA, SIMULASI, atau ILUSTRASI.", badges, cards),
    section("tab", "Tab", "Pola ARIA tabs: panah kiri/kanan berpindah, Home/End ke ujung, satu tab dalam urutan Tab.", tabDemo),
    section("modal", "Modal", "Modal fokus penuh dengan latar diredupkan. Konfirmasi siaran butuh dua langkah dan tidak pernah menyiarkan sendiri.", h("div", { class: "row" }, modalBtn, bcBtn), bcResult),
    section("rahasia", "Kolom rahasia", "Seed dan kunci privat uji tertutup secara bawaan: isinya tidak ada di halaman sampai Anda menekan Tampilkan, lalu ditutup lagi otomatis.", secret,
      rule("Tidak ada tombol salin.", "Tertutup otomatis saat tab disembunyikan atau setelah batas waktu.", "Tidak pernah dirender ke canvas 3D, judul tab, atau URL.")),
    section("umpan", "Loader & umpan balik", "Loader adalah kubus yang sedang ditambang: nonce dan hash SHA-256 ganda dihitung sungguhan, progres mengikuti langkah nyata.", loaderBtn, loaderBox, fbRow, fbBox),
    section("glif", "Glif hash", "32 jari-jari dari 32 byte hash. Ketik teks dan lihat glifnya; menambah satu titik mengubah hampir semua jari-jari.", h("label", { for: "cat-glyph" }, "Teks"), gIn, gOut,
      rule("Hanya untuk hash publik. Tidak pernah untuk kunci atau seed.", "Glif bukan pengganti membaca hash atau alamat.")),
    section("ikon", "Ikon", "Set garis Lucide (lisensi ISC), stroke 1,5 px, diimpor per ikon.", icons),
  );
}

/** Lompatan daftar isi tanpa mengubah hash (hash dipakai router). */
export function wireCatalogToc(root: HTMLElement): void {
  root.querySelectorAll<HTMLAnchorElement>("[data-jump]").forEach((a) => a.addEventListener("click", (e) => {
    e.preventDefault();
    const t = document.getElementById(a.dataset.jump!);
    t?.scrollIntoView({ behavior: "auto" });
    t?.querySelector("h2")?.setAttribute("tabindex", "-1");
    (t?.querySelector("h2") as HTMLElement | null)?.focus();
  }));
}
