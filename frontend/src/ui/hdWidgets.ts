// Widget Modul 2 Menengah: penjelajah derivasi HD dan dompet watch-only. Kunci/seed hanya di memori tab.
// Tidak ada jaringan, penyimpanan, log, atau URL.
import { bytesToHex } from "@noble/hashes/utils.js";
import { type AddressType, type DerivedAddress, PURPOSES, TESTNET, addressFor, deriveFromMaster, deriveFromXpub, purposeInfo } from "../core/addresses";
import { toWifTestnet } from "../core/address";
import { type ExtPrivKey, masterFromSeed } from "../core/bip32";
import { entropyToMnemonic, generateEntropy, mnemonicToSeed } from "../core/bip39";
import { type ExtPubKey, HardenedFromPublicError, deriveChildPub, neuter, parseExtended, recoverParentPrivate, serializePublic, VERSIONS } from "../core/extkeys";
import { sha256 } from "@noble/hashes/sha2.js";
import { secretField } from "../components/secretField";
import { statusBadge } from "../components/ui";
import { type HdView, assertPublicView } from "../three/data/levelViews";
import type { Stage } from "../three/stage";
import { behind, fill, h } from "./dom";

const EXAMPLE = "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about"; // vektor uji publik
const short = (s: string, n = 10) => (s.length > n * 2 ? `${s.slice(0, n)}…${s.slice(-6)}` : s);
const hex = (s: string) => h("code", { class: "hex" }, s);

/** Status bersama antar widget di halaman ini. Hanya memori; hilang saat tab ditutup/dimuat ulang. */
interface Session {
  master?: ExtPrivKey;
  account?: ExtPrivKey;
  accountXpub?: string;
  mnemonic?: string;
  purpose: number;
  accountNo: number;
  change: 0 | 1;
  count: number;
  selectedLeaf: number;
}
const session: Session = { purpose: 84, accountNo: 0, change: 0, count: 5, selectedLeaf: 0 };
// Pemberitahuan antar komponen halaman (penjelajah di Materi ↔ visual 3D ↔ zona Data). `origin` mencegah putaran ulang.
const listeners = new Set<(origin: string) => void>();
const notify = (origin: string) => { for (const f of listeners) f(origin); };
const subscribe = (f: (origin: string) => void) => { listeners.add(f); return () => listeners.delete(f); };
export function startSession(mn: string) {
  session.mnemonic = mn;
  session.master = masterFromSeed(mnemonicToSeed(mn).seed);
  notify("seed");
}

const select = (id: string, label: string, opts: [string, string][], value: string) => {
  const s = h("select", { id }, ...opts.map(([v, t]) => h("option", { value: v, ...(v === value ? { selected: true } : {}) }, t))) as HTMLSelectElement;
  return { el: h("label", { for: id }, label, s), s };
};
const numInput = (id: string, label: string, min: number, max: number, v: number) => {
  const i = h("input", { type: "number", id, min: String(min), max: String(max), value: String(v), inputmode: "numeric" }) as HTMLInputElement;
  return { el: h("label", { for: id }, label, i), i };
};
const clampInt = (v: string, min: number, max: number, d: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : d;
};

// ---------- Penjelajah derivasi ----------
export function hdExplorerWidget(): HTMLElement {
  const out = h("div", { "aria-live": "polite" });
  const err = h("p", { class: "result bad", role: "alert" });
  let showPriv = false;
  let mnemonicText = "";

  const purposeSel = select("hd-purpose", "Skema (purpose)", PURPOSES.map((p) => [String(p.purpose), `${p.bip} · ${p.label} · ${p.prefix}`]), String(session.purpose));
  const acct = numInput("hd-acct", "Akun (0–4)", 0, 4, 0);
  const chainSel = select("hd-chain", "Rantai (change)", [["0", "0 · alamat penerimaan"], ["1", "1 · alamat kembalian"]], "0");
  const count = numInput("hd-count", "Jumlah alamat (1–10)", 1, 10, 5);

  const draw = () => {
    err.textContent = "";
    if (!session.master) { fill(out, ); return; }
    try {
      const purpose = Number(purposeSel.s.value);
      const account = clampInt(acct.i.value, 0, 4, 0);
      const change = Number(chainSel.s.value) as 0 | 1;
      const n = clampInt(count.i.value, 1, 10, 5);
      const changed = session.purpose !== purpose || session.accountNo !== account || session.change !== change || session.count !== n;
      session.purpose = purpose;
      session.accountNo = account;
      session.change = change;
      session.count = n;
      session.selectedLeaf = Math.min(session.selectedLeaf, n - 1);
      if (changed && !syncing) notify("explorer");
      const info = purposeInfo(purpose);
      const { account: acctKey, list } = deriveFromMaster(session.master, purpose, account, change, 0, n, TESTNET);
      session.account = acctKey;
      session.accountXpub = serializePublic(neuter(acctKey), "tpub");

      const privToggle = h("button", { type: "button", class: "ghost", "aria-pressed": String(showPriv) }, showPriv ? "Sembunyikan kunci privat" : "Tampilkan kunci privat (WIF)");
      privToggle.addEventListener("click", () => { showPriv = !showPriv; draw(); });

      const rows = list.map((d: DerivedAddress) =>
        h("tr", {}, h("td", {}, h("code", {}, d.path)), h("td", {}, h("code", { class: "hex" }, d.addr.address)), h("td", {}, h("code", { title: d.pubHex }, short(d.pubHex, 8))), showPriv ? h("td", {}, hex(toWifTestnet(d.priv!))) : null));

      const anatomy = h("table", { class: "grid" }, h("thead", {}, h("tr", {}, ...["Lapisan", "Nilai", "Arti"].map((x) => h("th", {}, x)))), h("tbody", {},
        h("tr", {}, h("td", {}, "purpose'"), h("td", {}, `${purpose}'`), h("td", {}, `${info.bip}: ${info.label}`)),
        h("tr", {}, h("td", {}, "coin type'"), h("td", {}, "1'"), h("td", {}, "SLIP-44: 1 = semua jaringan uji (mainnet = 0')")),
        h("tr", {}, h("td", {}, "account'"), h("td", {}, `${account}'`), h("td", {}, "pemisah dompet/akun (hardened)")),
        h("tr", {}, h("td", {}, "change"), h("td", {}, String(change)), h("td", {}, change === 0 ? "penerimaan (dibagikan ke pengirim)" : "kembalian (internal)")),
        h("tr", {}, h("td", {}, "index"), h("td", {}, "0, 1, 2, …"), h("td", {}, "alamat ke-n; tidak hardened"))));

      const first = list[0];
      const sameKey = PURPOSES.map((p) => h("tr", {}, h("td", {}, p.bip), h("td", {}, h("code", { class: "hex" }, addressFor(p.type, hexToPub(first.pubHex), TESTNET).address))));

      fill(out, 
        h("p", { class: "result" }, `Jalur: m / ${purpose}' / 1' / ${account}' / ${change} / index`),
        anatomy,
        h("h3", {}, "xpub tingkat akun (tpub)"),
        h("p", { class: "note" }, "Kunci publik extended untuk m/…/akun'. Ini cukup untuk melihat semua alamat akun ini, tetapi tidak untuk membelanjakan (lihat widget watch-only di bawah)."),
        hex(session.accountXpub),
        h("h3", {}, `${n} alamat pertama`),
        h("div", { class: "row" }, privToggle),
        h("div", { class: "table-scroll" }, h("table", { class: "grid" }, h("thead", {}, h("tr", {}, ...["Jalur", "Alamat testnet", "Kunci publik", showPriv ? "WIF (rahasia)" : null].map((x) => (x ? h("th", {}, x) : null)))), h("tbody", {}, ...rows))),
        showPriv ? h("p", { class: "warn" }, "⚠️ Kunci TESTNET saja. Jangan dipakai di tempat lain.") : null,
        behind("alamat pertama, langkah demi langkah", h("p", { class: "note" }, `Jenis ${info.label}:`), ...first.addr.steps.flatMap((s) => [h("p", { class: "note" }, s.label), hex(s.hex)]), h("p", { class: "note" }, "scriptPubKey:"), hex(first.addr.scriptPubKey)),
        behind("kunci publik yang sama dibungkus empat jenis alamat", h("p", { class: "note" }, "Kunci publik yang sama dapat dikodekan menjadi jenis alamat berbeda. Tiap skema (purpose) memakai kunci berbeda agar dompet tidak bercampur; ini hanya ilustrasi bahwa jenis alamat = cara membungkus."), h("table", { class: "grid" }, h("tbody", {}, ...sameKey))),
        secretField({ label: mnemonicText === EXAMPLE ? "Mnemonic contoh PUBLIK (diketahui semua orang; hanya untuk uji)" : "Mnemonic acak (testnet)", kind: "seed", getSecret: () => mnemonicText }),
      );
    } catch (e) { err.textContent = (e as Error).message; }
  };

  let syncing = false;
  const start = (mn: string) => {
    showPriv = false;
    startSession(mn); // memberi tahu visual; penjelajah ikut menggambar lewat langganan di bawah
  };
  // Ikuti perubahan dari visual 3D (purpose/akun/rantai/jumlah) dan seed baru.
  let root: HTMLElement | null = null;
  const unsubExplorer = subscribe((origin) => {
    if (root && !root.isConnected) { unsubExplorer(); return; } // widget lama (halaman digambar ulang): lepas langganan
    if (origin === "explorer") return;
    mnemonicText = session.mnemonic ?? "";
    syncing = true;
    purposeSel.s.value = String(session.purpose);
    acct.i.value = String(session.accountNo);
    chainSel.s.value = String(session.change);
    count.i.value = String(session.count);
    if (session.master) draw();
    syncing = false;
  });
  if (session.master) { mnemonicText = session.mnemonic ?? ""; requestAnimationFrame(() => { syncing = true; purposeSel.s.value = String(session.purpose); acct.i.value = String(session.accountNo); chainSel.s.value = String(session.change); count.i.value = String(session.count); draw(); syncing = false; }); }
  const gen = h("button", { type: "button" }, "Buat seed acak baru");
  gen.addEventListener("click", () => start(entropyToMnemonic(generateEntropy(16)).mnemonic));
  const ex = h("button", { type: "button", class: "ghost" }, "Pakai mnemonic contoh publik");
  ex.addEventListener("click", () => start(EXAMPLE));
  const clear = h("button", { type: "button", class: "ghost" }, "Hapus dari layar");
  clear.addEventListener("click", () => { session.master = undefined; session.account = undefined; session.accountXpub = undefined; session.mnemonic = undefined; mnemonicText = ""; fill(out, ); err.textContent = ""; notify("seed"); });
  for (const c of [purposeSel.s, acct.i, chainSel.s, count.i]) c.addEventListener("input", draw);

  return root = h("div", { class: "widget", role: "group", "aria-label": "Penjelajah derivasi HD" },
    h("p", { class: "banner-inline" }, "⚠️ HANYA JARINGAN UJI. Seed dan kunci hanya ada di memori tab ini: tidak dikirim, tidak disimpan, tidak masuk URL. Jangan memakai seed dompet sungguhan."),
    h("div", { class: "row" }, gen, ex, clear),
    h("div", { class: "grid2" }, purposeSel.el, chainSel.el, acct.el, count.el),
    err, out);
}

const hexToPub = (s: string): Uint8Array => Uint8Array.from(s.match(/../g)!, (b) => parseInt(b, 16));

// ---------- Watch-only ----------
export function watchOnlyWidget(): HTMLElement {
  const ta = h("textarea", { id: "wo-xpub", rows: "3", autocomplete: "off", spellcheck: false, placeholder: "tpub… / upub… / vpub… (kunci PUBLIK extended)" }) as HTMLTextAreaElement;
  const typeSel = select("wo-type", "Jenis alamat", PURPOSES.map((p) => [p.type, `${p.bip} · ${p.label}`]), "p2wpkh");
  const chainSel = select("wo-chain", "Rantai", [["0", "penerimaan (0)"], ["1", "kembalian (1)"]], "0");
  const cnt = numInput("wo-count", "Jumlah (1–10)", 1, 10, 5);
  const out = h("div", { "aria-live": "polite" });

  const fromExplorer = h("button", { type: "button", class: "ghost" }, "Ambil xpub dari penjelajah di atas");
  fromExplorer.addEventListener("click", () => {
    if (!session.accountXpub) { fill(out, h("p", { class: "result bad" }, "Belum ada dompet di penjelajah. Buat seed dulu di widget sebelumnya.")); return; }
    ta.value = session.accountXpub;
    typeSel.s.value = purposeInfo(session.purpose).type;
    derive();
  });

  function parseSafe(): { key: ExtPubKey; version: string } | null {
    try {
      const p = parseExtended(ta.value);
      if (p.kind === "private") {
        fill(out, h("p", { class: "result bad" }, `Itu kunci PRIVAT (${p.version}). Jangan menempelkan kunci privat di sini. Untuk watch-only cukup kunci PUBLIK (tpub/upub/vpub).`));
        ta.value = "";
        return null;
      }
      if (!p.testnet) { fill(out, h("p", { class: "result bad" }, `Ditolak: awalan “${p.version}” adalah jaringan utama. Aplikasi ini hanya menerima kunci jaringan uji (tpub/upub/vpub).`)); return null; }
      return { key: p.key, version: p.version };
    } catch (e) { fill(out, h("p", { class: "result bad" }, (e as Error).message)); return null; }
  }

  function derive() {
    const p = parseSafe();
    if (!p) return;
    if (p.version === "upub") typeSel.s.value = "p2sh-p2wpkh";
    if (p.version === "vpub") typeSel.s.value = "p2wpkh";
    const change = Number(chainSel.s.value) as 0 | 1;
    const n = clampInt(cnt.i.value, 1, 10, 5);
    const type = typeSel.s.value as AddressType;
    let list: DerivedAddress[];
    try { list = deriveFromXpub(p.key, type, change, 0, n, TESTNET); } catch (e) { fill(out, h("p", { class: "result bad" }, (e as Error).message)); return; }

    const match = session.master && session.accountXpub === ta.value.trim() && session.account
      ? deriveFromMaster(session.master, session.purpose, session.accountNo, change, 0, n, TESTNET).list.map((x) => x.addr.address).join() === list.map((x) => x.addr.address).join() && purposeInfo(session.purpose).type === type
      : null;

    const hardBtn = h("button", { type: "button", class: "ghost" }, "Eksperimen: minta anak hardened");
    const hardOut = h("p", { class: "note", "aria-live": "polite" });
    hardBtn.addEventListener("click", () => {
      try { deriveChildPub(p.key, 0x80000000); } catch (e) { hardOut.textContent = e instanceof HardenedFromPublicError ? `Ditolak (seperti seharusnya): ${e.message}` : (e as Error).message; hardOut.className = "result bad"; }
    });
    const leakBtn = h("button", { type: "button", class: "ghost", ...(session.account ? {} : { disabled: true }) }, "Eksperimen: kebocoran xpub + satu kunci anak");
    const leakOut = h("div", { "aria-live": "polite" });
    leakBtn.addEventListener("click", () => {
      if (!session.account || !session.master) return;
      const { list: l2 } = deriveFromMaster(session.master, session.purpose, session.accountNo, 0, 0, 1, TESTNET);
      // Naik dua tingkat: kunci anak (…/0/0) -> kunci rantai (…/0) -> kunci akun. Keduanya memakai xpub yang bisa dihitung siapa pun.
      const accountPub = neuter(session.account);
      const chainPriv = recoverParentPrivate(deriveChildPub(accountPub, 0), l2[0].priv!, 0);
      const rec = recoverParentPrivate(accountPub, chainPriv, 0);
      const ok = bytesToHex(rec) === bytesToHex(session.account.key);
      fill(leakOut, 
        h("p", { class: ok ? "result bad" : "result" }, ok ? "Terbukti: dari xpub akun + SATU kunci privat anak (m/…/0/0), kunci privat AKUN berhasil dihitung ulang (naik dua tingkat: alamat → rantai → akun), dan dengan itu semua kunci anak lain." : "Tidak cocok."),
        h("p", { class: "note" }, "Rumus: kunci_induk = kunci_anak − IL (mod n), dengan IL = HMAC-SHA512(chain code, kunci publik induk ‖ indeks) bagian kiri. IL bisa dihitung siapa pun yang punya xpub. Karena itu: jangan bagikan xpub bersama satu kunci privat anak, dan itulah alasan jalur akun (account') memakai derivasi hardened."),
      );
    });

    fill(out, 
      h("p", { class: "result ok" }, `xpub valid (${p.version}, kedalaman ${p.key.depth}). ${n} alamat diturunkan TANPA kunci privat apa pun.`),
      match === null ? null : h("p", { class: match ? "result ok" : "result bad" }, match ? "✔ Identik dengan alamat yang diturunkan dari seed di penjelajah." : "✘ Berbeda dari penjelajah (periksa jenis alamat atau rantai)."),
      h("table", { class: "grid" }, h("thead", {}, h("tr", {}, ...["Jalur relatif", "Alamat testnet"].map((x) => h("th", {}, x)))), h("tbody", {}, ...list.map((d) => h("tr", {}, h("td", {}, h("code", {}, d.path)), h("td", {}, hex(d.addr.address)))))),
      h("p", { class: "note" }, "Dompet watch-only ini bisa MELIHAT dan MENERIMA, tidak bisa MEMBELANJAKAN. Namun siapa pun yang memegang xpub dapat melihat semua alamat dan saldo akun (risiko privasi)."),
      h("div", { class: "row" }, hardBtn, leakBtn), hardOut, leakOut,
      behind("keterangan versi extended key", h("p", { class: "note" }, `${p.version}: ${Object.values(VERSIONS).find((v) => v.name === p.version)?.note ?? ""}`), h("p", { class: "note" }, "Awalan tpub/upub/vpub hanya label (SLIP-132) untuk menandai jenis alamat; isi kuncinya sama. Banyak dompet modern cukup memakai tpub + output descriptor (dibahas di level Expert).")),
    );
  }

  const go = h("button", { type: "button" }, "Turunkan alamat");
  go.addEventListener("click", derive);
  const clear = h("button", { type: "button", class: "ghost" }, "Bersihkan");
  clear.addEventListener("click", () => { ta.value = ""; fill(out, ); });
  return h("div", { class: "widget", role: "group", "aria-label": "Dompet watch-only dari xpub" },
    h("p", { class: "banner-inline" }, "Tempel hanya kunci PUBLIK jaringan uji (tpub/upub/vpub). Kunci privat dan kunci mainnet akan ditolak."),
    h("label", { for: "wo-xpub" }, "Kunci publik extended (xpub)", ta),
    h("div", { class: "grid2" }, typeSel.el, chainSel.el, cnt.el),
    h("div", { class: "row" }, go, fromExplorer, clear), out);
}

// ---------- Visual Modul 2 Menengah: pohon derivasi BIP32 ----------
/** Tampilan untuk canvas: struktur jalur + SHA-256 kunci PUBLIK tiap daun. Diperiksa assertPublicView. */
export function publicHdView(): HdView {
  const sel = { purpose: session.purpose, account: session.accountNo, change: session.change, leaves: session.count, selectedLeaf: Math.min(session.selectedLeaf, session.count - 1) };
  let leafGlyphs: (string | null)[] = [];
  const forbidden: string[] = [];
  if (session.master) {
    const { account, list } = deriveFromMaster(session.master, sel.purpose, sel.account, sel.change, 0, sel.leaves, TESTNET);
    leafGlyphs = list.map((d) => bytesToHex(sha256(hexToPub(d.pubHex))));
    forbidden.push(bytesToHex(session.master.key), bytesToHex(session.master.chain), bytesToHex(account.key), bytesToHex(account.chain), ...list.map((d) => bytesToHex(d.priv!)), session.mnemonic ?? "");
  }
  const v: HdView = { kind: "hd", sel, hasWallet: !!session.master, leafGlyphs };
  assertPublicView(v, forbidden);
  return v;
}

export interface HdVisualParts { controls: HTMLElement; fallback: HTMLElement; data: HTMLElement; labels: HTMLElement; description: string; dispose: () => void }

export function m2mVisual(stage: Stage): HdVisualParts {
  const btn = (label: string, on: boolean, f: () => void) => {
    const b = h("button", { type: "button", class: `ghost hud-btn${on ? " on" : ""}`, "aria-pressed": String(on) }, label);
    b.addEventListener("click", f);
    return b;
  };
  const ex = h("button", { type: "button", class: "btn primary" }, "Pakai mnemonic contoh publik");
  ex.addEventListener("click", () => startSession(EXAMPLE));
  const gen = h("button", { type: "button", class: "btn ghost" }, "Seed acak baru");
  gen.addEventListener("click", () => startSession(entropyToMnemonic(generateEntropy(16)).mnemonic));
  const purposeRow = h("div", { class: "row", role: "group", "aria-label": "Skema (purpose)" });
  const acctRow = h("div", { class: "row", role: "group", "aria-label": "Akun dan rantai" });
  const leafRow = h("div", { class: "row", role: "group", "aria-label": "Alamat" });
  const countSel = h("select", { id: "m2m-count", "aria-label": "Jumlah alamat" }, ...[3, 5, 8, 10].map((n) => h("option", { value: String(n), selected: n === session.count }, `${n} alamat`))) as HTMLSelectElement;
  countSel.addEventListener("change", () => { session.count = Number(countSel.value); session.selectedLeaf = Math.min(session.selectedLeaf, session.count - 1); notify("visual"); });
  const status = h("p", { class: "note lr-status", "aria-live": "polite" });
  const controls = h("div", { class: "lr-controls panel" },
    h("p", { class: "secret-warn" }, "⚠ HANYA UNTUK TESTNET · kunci hanya di memori tab ini"),
    h("div", { class: "row" }, ex, gen), purposeRow, acctRow, h("div", { class: "row" }, countSel), leafRow, status);
  const data = h("div");
  const fallback = h("div", { class: "lr-fallback" });
  const labels = h("div", { class: "lr-labels", "aria-hidden": "true" });

  function render() {
    stage.levelView("lv-m2-menengah", publicHdView());
    const sel = { purpose: session.purpose, account: session.accountNo, change: session.change };
    fill(purposeRow, ...PURPOSES.map((p) => btn(`${p.purpose}'`, p.purpose === sel.purpose, () => { session.purpose = p.purpose; notify("visual"); })));
    fill(acctRow,
      ...[0, 1].map((a) => btn(`Akun ${a}'`, a === sel.account, () => { session.accountNo = a; notify("visual"); })),
      ...([0, 1] as const).map((c) => btn(c === 0 ? "Penerimaan (0)" : "Kembalian (1)", c === sel.change, () => { session.change = c; notify("visual"); })));
    fill(leafRow, ...Array.from({ length: session.count }, (_, i) => btn(`/${i}`, i === session.selectedLeaf, () => { session.selectedLeaf = i; notify("visual"); })));
    const path = `m/${sel.purpose}'/1'/${sel.account}'/${sel.change}/${session.selectedLeaf}`;
    const info = purposeInfo(sel.purpose);
    status.textContent = session.master ? `Jalur terpilih: ${path} (${info.bip} · ${info.label})` : "Belum ada seed. Pakai mnemonic contoh publik atau buat seed acak.";
    const segs: [string, string, boolean, string][] = [
      ["m", "kunci master", false, "dari seed (HMAC-SHA512 “Bitcoin seed”)"],
      [`${sel.purpose}'`, "purpose", true, `${info.bip}: ${info.label}`],
      ["1'", "coin type", true, "1 = semua jaringan uji (SLIP-44)"],
      [`${sel.account}'`, "account", true, "pemisah akun; xpub dibuat di sini"],
      [String(sel.change), "change", false, sel.change === 0 ? "penerimaan" : "kembalian"],
      [String(session.selectedLeaf), "index", false, "alamat ke-n"],
    ];
    let leafInfo: (Node | null)[] = [h("p", { class: "note" }, "Belum ada dompet.")];
    if (session.master) {
      const { account, list } = deriveFromMaster(session.master, sel.purpose, sel.account, sel.change, 0, session.count, TESTNET);
      const d = list[Math.min(session.selectedLeaf, list.length - 1)];
      const xpub = serializePublic(neuter(account), info.slip132Pub);
      leafInfo = [
        h("p", { class: "hud-label" }, "Alamat (publik)"), h("code", { class: "hex" }, d.addr.address),
        h("p", { class: "hud-label" }, "Kunci publik (publik)"), h("code", { class: "hex" }, d.pubHex),
        h("p", { class: "hud-label" }, `xpub akun (${info.slip132Pub}, publik)`), h("code", { class: "hex" }, xpub),
        h("p", { class: "note" }, "Dari xpub ini semua alamat di bawah garis hijau putus-putus bisa diturunkan TANPA kunci privat (watch-only)."),
        secretField({ label: "Kunci privat alamat ini (WIF testnet)", kind: "key", getSecret: () => toWifTestnet(d.priv!) }),
        secretField({ label: session.mnemonic === EXAMPLE ? "Mnemonic (contoh PUBLIK, jangan dipakai)" : "Mnemonic (seed acak testnet)", kind: "seed", getSecret: () => session.mnemonic ?? "" }),
      ];
    }
    fill(data,
      h("h2", { class: "lr-sub" }, "Jalur terpilih"),
      h("table", { class: "grid lr-table" }, h("thead", {}, h("tr", {}, ...["Segmen", "Lapisan", "Hardened", "Arti"].map((t) => h("th", { scope: "col" }, t)))),
        h("tbody", {}, ...segs.map(([s, l, hd, m]) => h("tr", {}, h("td", { class: "mono" }, s), h("td", {}, l), h("td", {}, hd ? statusBadge("warn", "ya") : statusBadge("info", "tidak")), h("td", {}, m))))),
      h("p", { class: "note" }, "Hardened (tanda ’): anak hanya bisa dihitung dengan kunci PRIVAT induk; digambar dengan cincin kuning dan garis ganda. Tanpa tanda: bisa dihitung dari kunci PUBLIK induk."),
      h("h2", { class: "lr-sub" }, "Alamat terpilih"), ...leafInfo);
    // Ilustrasi 2D: jalur dari m ke alamat
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 360 80");
    svg.setAttribute("class", "fallback-svg");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", `Ilustrasi jalur ${path}; tiga segmen pertama hardened.`);
    segs.forEach(([, , hd], i) => {
      const r = document.createElementNS(NS, "rect");
      for (const [k, val] of [["x", 10 + i * 58], ["y", 28], ["width", 26], ["height", 26], ["class", `fb-block fb-path${hd ? " fb-secret" : ""}`]] as const) r.setAttribute(k, String(val));
      svg.append(r);
    });
    fill(fallback, svg);
  }

  // Label 3D: nama skema pada tunas purpose, segmen jalur, dan alamat daun.
  const tags = new Map<string, HTMLElement>();
  const tag = (k: string) => { let el = tags.get(k); if (!el) { el = h("span", { class: "lr-tag" }); tags.set(k, el); labels.append(el); } return el; };
  let sig = "";
  stage.onAnchors((a) => {
    let nx = `${session.purpose}|${session.accountNo}|${session.change}|${session.count}|${session.selectedLeaf}|${!!session.master}|`;
    for (const [k, p] of a) nx += `${k}:${Math.round(p.x)},${Math.round(p.y)},${p.visible}|`;
    if (nx === sig) return;
    sig = nx;
    const items: { el: HTMLElement; x: number; y: number; visible: boolean }[] = [];
    const list = session.master ? deriveFromMaster(session.master, session.purpose, session.accountNo, session.change, 0, session.count, TESTNET).list : [];
    const used = new Set<string>();
    for (const [k, p] of a) {
      if (!k.startsWith("node:") && k !== "xpub") continue;
      const el = tag(k);
      used.add(k);
      const id = k.slice(5);
      const seg = id.split("/").at(-1) ?? id;
      const depth = id.split("/").length - 1;
      if (k === "xpub") el.textContent = "batas xpub ↓";
      else if (depth === 1) el.textContent = `${seg} ${purposeInfo(Number(seg.replace("'", ""))).bip}`;
      else if (depth === 5) { const i = Number(seg); el.textContent = list[i] ? `/${i} ${list[i].addr.address.slice(0, 10)}…` : `/${i}`; }
      else el.textContent = seg;
      el.classList.toggle("on", depth === 5 && Number(seg) === session.selectedLeaf);
      el.classList.toggle("secret", k === "xpub");
      // Daun: hanya yang terpilih + tetangganya diberi label agar tidak bertumpuk
      const leafOk = depth !== 5 || Number(seg) === session.selectedLeaf; // daun berdekatan: hanya yang terpilih diberi label
      items.push({ el, x: p.x, y: p.y, visible: p.visible && leafOk });
    }
    for (const [k, el] of tags) if (!used.has(k)) el.hidden = true;
    placeLabelsLocal(items);
  });
  stage.onPick((key) => {
    if (!key.startsWith("node:")) return;
    const parts = key.slice(5).split("/");
    if (parts.length >= 2) session.purpose = Number(parts[1].replace("'", ""));
    if (parts.length >= 4) session.accountNo = Number(parts[3].replace("'", ""));
    if (parts.length >= 5) session.change = Number(parts[4]) as 0 | 1;
    if (parts.length >= 6) session.selectedLeaf = Number(parts[5]);
    notify("visual");
  });
  const unsub = subscribe(() => render());
  render();
  return {
    controls, fallback, data, labels,
    description: "Visual 3D: pohon derivasi BIP32 dari kunci master m di atas ke alamat di bawah. Empat cabang purpose (44, 49, 84, 86); cabang terpilih tumbuh penuh dan menyala, cabang lain tampil sebagai tunas redup. Segmen hardened (purpose, coin type, akun) bercincin kuning dengan garis ganda. Garis hijau putus-putus di bawah tingkat akun menandai bagian yang bisa diturunkan dari xpub. Daun adalah alamat, masing-masing dengan glif dari SHA-256 kunci publiknya. Nilai lengkap di zona Data; kunci privat dan mnemonic tertutup sampai Anda menekan Tampilkan.",
    dispose: () => unsub(),
  };
}

/** (Salinan placeLabels dari modules/level/levelRoom.ts; berkas kunci ini tidak mengimpor modul tata letak.) */
function placeLabelsLocal(items: { el: HTMLElement; x: number; y: number; visible: boolean }[]): void {
  const zone = document.getElementById("lr-visual")?.getBoundingClientRect();
  const widths = items.map((it) => it.el.offsetWidth || 140);
  items.forEach((it, i) => {
    const inside = !!zone && it.visible && it.x > zone.left - 4 && it.x < zone.right + 4;
    if (it.el.hidden !== !inside) it.el.hidden = !inside;
    if (!inside || !zone) return;
    const w = widths[i];
    const cx = Math.max(zone.left + 6 + w / 2, Math.min(zone.right - 6 - w / 2, it.x));
    it.el.style.transform = `translate(${Math.round(cx)}px, ${Math.round(it.y)}px) translate(-50%, -100%)`;
  });
}
