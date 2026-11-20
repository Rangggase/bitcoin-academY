// Landing: scene Network Core + cerita gulir (angkasa → jaringan → rantai blok → peta modul).
// Ciri visual: bidang pindai (B1), callout DOM (B2), rel waktu (B3), glif hash (C1). Semua teks di DOM.
// Scene 3D milik stage tingkat aplikasi (satu canvas bersama); tanpa WebGL atau kualitas "Mati" → ilustrasi 2D.
import { glyphFromHash } from "../../design/glyph";
import { ApiError, fetchConfig, fetchRecentBlocks } from "../../net/api";
import type { ProgressStore } from "../../progress/store";
import { type ChainBlock, type DataStatus, checkChain, headerLayers, simulatedChain } from "../../three/data/blocks";
import { SECTIONS, revealedLayers, scanFromScroll } from "../../three/data/story";
import { type Stage, qualityName } from "../../three/stage";
import { fill, h } from "../../ui/dom";
import { onLeave } from "../../ui/lifecycle";
import { moduleCards } from "../../ui/pages";

const NS = "http://www.w3.org/2000/svg";
const short = (s: string) => `${s.slice(0, 10)}…${s.slice(-8)}`;

function glyphSvg(hash: string, size: number, label: string): SVGSVGElement {
  const g = glyphFromHash(hash);
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 100 100");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("class", "glyph");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", label);
  const ring = document.createElementNS(NS, "circle");
  for (const [k, v] of [["cx", "50"], ["cy", "50"], ["r", "48"], ["class", "glyph-ring"]]) ring.setAttribute(k, v);
  const p = document.createElementNS(NS, "path");
  p.setAttribute("d", g.path);
  p.setAttribute("class", "glyph-shape");
  svg.append(ring, p);
  return svg;
}

export function landingPage(store: ProgressStore, stage: Stage): HTMLElement {
  const reducedNow = () => document.documentElement.hasAttribute("data-reduced") || matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Rantai simulasi berlabel tampil seketika; diganti data nyata begitu backend/explorer menjawab.
  let blocks: ChainBlock[] = simulatedChain(8);
  let status: DataStatus = "simulasi";
  let statusNote = "SIMULASI sementara: sedang meminta blok nyata dari jaringan uji…";
  let netLabel = "";
  let scroll = 0;
  let left = false;

  // ---------- Kerangka DOM ----------
  const lines = document.createElementNS(NS, "svg");
  lines.setAttribute("class", "callout-lines");
  lines.setAttribute("aria-hidden", "true");
  const labels = h("div", { class: "callout-labels", "aria-hidden": "true" });
  const overlay = h("div", { class: "callouts" }, lines, labels);

  const railMarker = h("span", { class: "rail-marker" });
  const railTicks = h("div", { class: "rail-ticks", "aria-hidden": "true" });
  const rail = h("nav", { class: "rail", "aria-label": "Rel waktu cerita" },
    h("ol", {}, ...[...SECTIONS, { id: "peta-modul", label: "Peta modul", at: 1 }].map((s) => {
      const b = h("button", { type: "button", class: "rail-item", "data-target": s.id }, s.label);
      b.addEventListener("click", () => document.getElementById(s.id)?.scrollIntoView({ behavior: reducedNow() ? "auto" : "smooth" }));
      return h("li", {}, b);
    })),
    h("div", { class: "rail-track", "aria-hidden": "true" }, railTicks, railMarker));

  const hudData = h("ul", { class: "hud-legend" });
  const hudFps = h("span", { class: "hud-fps", id: "hud-fps" });
  const resetBtn = h("button", { type: "button", class: "ghost hud-btn" }, "Reset tampilan");
  resetBtn.addEventListener("click", () => stage.resetView());
  const hud = h("aside", { class: "hud hud-frame", "aria-label": "Status scene" }, hudData, h("div", { class: "hud-row" }, resetBtn, hudFps));

  const blockCard = h("div", { class: "block-card", "aria-live": "polite" });
  const blockTable = h("div", { class: "table-scroll" });
  const layerList = h("ol", { class: "layer-list" });

  const hero = h("section", { id: "angkasa", class: "story hero" },
    h("div", { class: "hero-copy" },
      h("p", { class: "hud-label" }, "Bitcoin Academy · jaringan uji"),
      h("h1", {}, "Pahami Bitcoin dari dalam jaringannya."),
      h("p", { class: "lead" }, "Belajar dari Pemula sampai Expert dengan melihat sendiri blok, transaksi, dan kunci bekerja. Setiap visual dibangun dari data atau hitungan yang bisa Anda periksa, hanya di jaringan uji."),
      h("div", { class: "row" },
        h("a", { class: "btn primary", href: "#/modul/m1" }, "Mulai Belajar"),
        h("a", { class: "btn ghost", href: "#/peta" }, "Lihat Peta Modul")),
      h("p", { class: "note scroll-hint" }, "Gulir untuk masuk lebih dalam ↓")));

  const network = h("section", { id: "jaringan", class: "story" },
    h("div", { class: "panel hud-frame" },
      h("p", { class: "hud-label" }, "Jaringan tanpa pusat"),
      h("h2", {}, "Ribuan node, satu aturan yang sama"),
      h("p", {}, "Setiap node menyimpan salinan rantai dan memeriksa sendiri setiap blok dan transaksi. Tidak ada server pusat: data menyebar dari node ke node melalui koneksi peer-to-peer."),
      h("p", { class: "note" }, h("b", {}, "Cara membaca visual: "), "titik teal adalah daratan (data Natural Earth). Kubus kecil adalah node dan busur adalah koneksi; ", h("b", {}, "posisinya ilustratif"), ", bukan lokasi node sungguhan. Partikel yang meluncur adalah paket transaksi ", h("b", {}, "simulasi"), ": ukurannya mengikuti nilai simulasi.")));

  const chainSec = h("section", { id: "rantai", class: "story tall" },
    h("div", { class: "panel hud-frame sticky-panel" },
      h("p", { class: "hud-label" }, "Rantai blok · bidang pindai"),
      h("h2", {}, "Lihat ke dalam blok terbaru"),
      h("p", {}, "Teruskan menggulir: bidang pindai menyapu kubus blok terbaru dan memperlihatkan 6 field header 80 byte di dalamnya. Tebal tiap lapisan sebanding jumlah byte-nya. Hash blok dihitung ulang dari field itu di browser Anda."),
      blockCard,
      h("details", { class: "behind" }, h("summary", {}, "Lihat di balik layar: field header blok terbaru"), layerList),
      h("details", { class: "behind" }, h("summary", {}, "Tabel data rantai (padanan teks visual)"), blockTable)));

  const mapSec = h("section", { id: "peta-modul", class: "story map" },
    h("div", { class: "panel solid" },
      h("p", { class: "hud-label" }, "Peta modul"),
      h("h2", {}, "Empat modul, empat level"),
      h("p", { class: "note" }, "Level berikutnya terbuka setelah latihan, checklist, dan kuis (≥ 70%) level sebelumnya selesai."),
      moduleCards(store),
      h("p", {}, h("a", { class: "btn ghost", href: "#/peta" }, "Buka peta modul 3D"))));

  const page = h("div", { class: "landing" }, overlay, rail, hud, hero, network, chainSec, mapSec);

  // ---------- Data ----------
  const drawData = () => {
    const checks = checkChain(blocks);
    const newest = blocks.at(-1);
    const newestCheck = checks.at(-1);
    const chip = (text: string, kind: string) => h("li", { class: `chip-status ${kind}` }, text);
    fill(hudData,
      chip(status === "nyata" ? `● DATA NYATA · ${netLabel.toUpperCase()}` : "◐ SIMULASI", status === "nyata" ? "live" : "sim"),
      h("li", {}, `Rantai: ${status === "nyata" ? "dari explorer jaringan uji" : "simulasi berlabel"}`),
      h("li", {}, "Node & posisi: ILUSTRASI"),
      h("li", {}, "Paket transaksi: SIMULASI"),
      newest ? h("li", { class: "mono" }, `Tinggi blok: ${newest.height.toLocaleString("id-ID")}`) : null,
      h("li", {}, `Kualitas: ${qualityName(stage.status().level)}${stage.status().note ? ` · ${stage.status().note}` : ""}`));
    if (!newest || !newestCheck) { fill(blockCard, h("p", { class: "note" }, statusNote)); return; }
    const mark = (ok: boolean | null, yes: string, no: string) => h("li", { class: ok === false ? "bad" : "ok" }, ok === false ? `✘ ${no}` : `✔ ${yes}`);
    fill(blockCard,
      h("div", { class: "block-head" },
        glyphSvg(newest.hash, 72, `Glif hash blok ${newest.height}`),
        h("div", {},
          h("p", { class: "hud-label" }, status === "nyata" ? `Data nyata · ${netLabel}` : "SIMULASI"),
          h("p", { class: "block-title" }, `Blok #${newest.height.toLocaleString("id-ID")}`),
          h("code", { class: "hex" }, newest.hash))),
      h("ul", { class: "checks" },
        mark(newestCheck.hashOk, "Hash dihitung ulang dari header di browser Anda: cocok", "Hash hitungan ulang TIDAK cocok"),
        mark(newestCheck.powOk, "Proof of work: hash ≤ target dari bits", "Hash di atas target"),
        mark(newestCheck.linkOk, "Terhubung ke blok sebelumnya (hash sebelumnya cocok)", "Tautan ke blok sebelumnya putus")),
      h("p", { class: "note" }, `${newest.tx_count.toLocaleString("id-ID")} transaksi · weight ${newest.weight.toLocaleString("id-ID")} dari 4.000.000 · ${statusNote}`),
      h("p", { class: "note" }, "Glif: 32 jari-jari dari 32 byte hash. Ubah satu bit header, hash dan glifnya berubah total. Glif bukan pengganti membaca hash."));
    fill(layerList, ...headerLayers(newest).map((l) => h("li", {}, h("b", {}, `${l.label} (${l.bytes} byte): `), h("code", {}, l.value))));
    fill(blockTable, h("table", { class: "grid" },
      h("thead", {}, h("tr", {}, ...["Tinggi", "Glif", "Hash", "Transaksi", "Weight", "Waktu (UTC)", "Pemeriksaan"].map((t) => h("th", { scope: "col" }, t)))),
      h("tbody", {}, ...blocks.map((b, i) => h("tr", {},
        h("td", { class: "mono" }, b.height.toLocaleString("id-ID")),
        h("td", {}, glyphSvg(b.hash, 28, `Glif blok ${b.height}`)),
        h("td", {}, h("code", {}, short(b.hash))),
        h("td", {}, String(b.tx_count)),
        h("td", {}, b.weight.toLocaleString("id-ID")),
        h("td", {}, new Date(b.time * 1000).toISOString().slice(0, 16).replace("T", " ")),
        h("td", {}, checks[i].hashOk && checks[i].powOk && checks[i].linkOk !== false ? "✔ lulus" : "✘ gagal"))))));
    fill(railTicks, ...blocks.map((b, i) => h("span", { class: "rail-tick", "data-top": String(i) , title: `Blok ${b.height}` })));
    railTicks.querySelectorAll<HTMLElement>(".rail-tick").forEach((t, i) => { t.style.top = `${66.7 + (i / Math.max(1, blocks.length - 1)) * 33.3}%`; });
  };

  async function loadBlocks() {
    try {
      const cfg = await fetchConfig();
      const r = await fetchRecentBlocks(cfg.network);
      if (!r.blocks.length) throw new ApiError(502, "Explorer tidak mengembalikan blok.");
      const prevTip = blocks.at(-1)?.height;
      blocks = r.blocks;
      status = "nyata";
      netLabel = r.network_label;
      statusNote = `Diperbarui ${new Date().toLocaleTimeString("id-ID")}`;
      if (prevTip !== undefined && blocks.at(-1)!.height > prevTip) page.classList.add("new-block"), setTimeout(() => page.classList.remove("new-block"), 900);
    } catch (e) {
      if (status !== "nyata") {
        status = "simulasi";
        statusNote = `Backend/explorer tidak terjangkau (${e instanceof Error ? e.message : "galat"}). Menampilkan rantai SIMULASI yang ditambang di browser.`;
      }
    }
    if (left) return;
    stage.setBlocks(blocks);
    drawData();
  }

  // ---------- Callout (garis tunjuk + label DOM) ----------
  // Callout hanya dibangun ulang bila posisi (dibulatkan) atau lapisan yang terbuka berubah. Membangun DOM tiap frame
  // memicu layout ulang setiap frame dan terukur menurunkan FPS (±60 → ±42 di GPU terintegrasi).
  let calloutSig = "";
  function drawCallouts(a: Map<string, { x: number; y: number; visible: boolean }>) {
    const newest = blocks.at(-1);
    const scan = scanFromScroll(scroll);
    const narrow = window.innerWidth < 768;
    const layersNow = newest ? headerLayers(newest) : [];
    const shownNow = revealedLayers(scan, layersNow.map((l) => l.bytes));
    let sig = `${newest?.hash ?? ""}|${scan > 0}|${narrow}|${window.innerWidth}|${shownNow.join("")}`;
    for (const l of layersNow) { const p = a.get(`layer:${l.key}`); sig += p ? `|${Math.round(p.x)},${Math.round(p.y)},${p.visible}` : "|-"; }
    if (sig === calloutSig) return;
    calloutSig = sig;
    lines.replaceChildren();
    if (!newest || scan <= 0) { labels.replaceChildren(); return; }
    const layers = layersNow;
    const shown = shownNow;
    const items: HTMLElement[] = [];
    let lastY = -Infinity;
    layers.forEach((l, i) => {
      const p = a.get(`layer:${l.key}`);
      if (!p || !p.visible || !shown[i]) return;
      if (narrow) {
        const my = Math.max(p.y, lastY + 24); // penanda tidak saling menumpuk
        lastY = my;
        const m = h("span", { class: "callout-num" }, String(i + 1));
        m.style.left = `${p.x}px`;
        m.style.top = `${my}px`;
        items.push(m);
        return;
      }
      const lx = Math.min(p.x + 70, window.innerWidth - rail.offsetWidth - 350); // jangan menabrak rel waktu
      const ly = Math.max(p.y, lastY + 34);
      lastY = ly;
      const pl = document.createElementNS(NS, "polyline");
      pl.setAttribute("points", `${p.x},${p.y} ${lx - 24},${ly} ${lx - 6},${ly}`);
      const dot = document.createElementNS(NS, "circle");
      for (const [k, v] of [["cx", p.x], ["cy", p.y], ["r", 3]] as const) dot.setAttribute(k, String(v));
      lines.append(pl, dot);
      const lab = h("span", { class: "callout" }, h("b", {}, `${i + 1}. ${l.label}`), " ", h("code", {}, l.value.length > 24 ? short(l.value) : l.value));
      lab.style.left = `${lx}px`;
      lab.style.top = `${ly}px`;
      items.push(lab);
    });
    labels.replaceChildren(...items);
  }

  // ---------- Scroll → waktu cerita ----------
  const onScroll = () => {
    // Waktu cerita sepotong-sepotong: awal tiap bagian = keyframe kamera (0, 1/3, 2/3), akhir bagian rantai = 1.
    const y = window.scrollY;
    const stops = [hero.offsetTop, network.offsetTop, chainSec.offsetTop, chainSec.offsetTop + chainSec.offsetHeight - window.innerHeight];
    const keys = [0, 1 / 3, 2 / 3, 1];
    scroll = 0;
    for (let i = 0; i < stops.length - 1; i++) {
      if (y >= stops[i]) scroll = keys[i] + (keys[i + 1] - keys[i]) * Math.min(1, (y - stops[i]) / Math.max(1, stops[i + 1] - stops[i]));
    }
    const end = stops[3];
    railMarker.style.top = `${scroll * 100}%`;
    const mapVisible = y > end + window.innerHeight * 0.25;
    page.classList.toggle("past-story", mapVisible);
    stage.dim(mapVisible);
    const mid = y + window.innerHeight / 2;
    const current = mapVisible ? "peta-modul" : [hero, network, chainSec].filter((sec) => sec.offsetTop <= mid).at(-1)?.id ?? "angkasa";
    rail.querySelectorAll<HTMLElement>(".rail-item").forEach((b) => {
      if (b.dataset.target === current) b.setAttribute("aria-current", "step"); else b.removeAttribute("aria-current");
    });
    stage.setScroll(scroll);
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll, { passive: true });

  // ---------- Status stage (kualitas, FPS) ----------
  let lastLevel = "";
  const unsub = stage.subscribe((st) => {
    hudFps.textContent = st.fps;
    const sig = `${st.level}|${st.note}`;
    if (sig !== lastLevel) { lastLevel = sig; drawData(); }
  });
  stage.onAnchors(drawCallouts);

  const timer = window.setInterval(() => { if (!document.hidden) void loadBlocks(); }, 60_000);

  onLeave(() => {
    left = true;
    clearInterval(timer);
    unsub();
    stage.onAnchors(null);
    stage.dim(false);
    window.removeEventListener("scroll", onScroll);
    window.removeEventListener("resize", onScroll);
    document.body.classList.remove("on-landing");
  });

  document.body.classList.add("on-landing");
  drawData();
  stage.setBlocks(blocks);
  void loadBlocks();
  requestAnimationFrame(onScroll);
  return page;
}
