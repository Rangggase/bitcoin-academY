// Widget Modul 2 Menengah: penjelajah derivasi HD dan dompet watch-only. Kunci/seed hanya di memori tab.
// Tidak ada jaringan, penyimpanan, log, atau URL.
import { bytesToHex } from "@noble/hashes/utils.js";
import { type AddressType, type DerivedAddress, PURPOSES, TESTNET, addressFor, deriveFromMaster, deriveFromXpub, purposeInfo } from "../core/addresses";
import { toWifTestnet } from "../core/address";
import { type ExtPrivKey, masterFromSeed } from "../core/bip32";
import { entropyToMnemonic, generateEntropy, mnemonicToSeed } from "../core/bip39";
import { type ExtPubKey, HardenedFromPublicError, deriveChildPub, neuter, parseExtended, recoverParentPrivate, serializePublic, VERSIONS } from "../core/extkeys";
import { behind, fill, h } from "./dom";

const EXAMPLE = "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about"; // vektor uji publik
const short = (s: string, n = 10) => (s.length > n * 2 ? `${s.slice(0, n)}…${s.slice(-6)}` : s);
const hex = (s: string) => h("code", { class: "hex" }, s);

/** Status bersama antar widget di halaman ini. Hanya memori; hilang saat tab ditutup/dimuat ulang. */
interface Session {
  master?: ExtPrivKey;
  account?: ExtPrivKey;
  accountXpub?: string;
  purpose: number;
  accountNo: number;
}
const session: Session = { purpose: 84, accountNo: 0 };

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
      session.purpose = purpose;
      session.accountNo = account;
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
        h("h4", {}, "xpub tingkat akun (tpub)"),
        h("p", { class: "note" }, "Kunci publik extended untuk m/…/akun'. Ini cukup untuk melihat semua alamat akun ini, tetapi tidak untuk membelanjakan (lihat widget watch-only di bawah)."),
        hex(session.accountXpub),
        h("h4", {}, `${n} alamat pertama`),
        h("div", { class: "row" }, privToggle),
        h("div", { class: "table-scroll" }, h("table", { class: "grid" }, h("thead", {}, h("tr", {}, ...["Jalur", "Alamat testnet", "Kunci publik", showPriv ? "WIF (rahasia)" : null].map((x) => (x ? h("th", {}, x) : null)))), h("tbody", {}, ...rows))),
        showPriv ? h("p", { class: "warn" }, "⚠️ Kunci TESTNET saja. Jangan dipakai di tempat lain.") : null,
        behind("alamat pertama, langkah demi langkah", h("p", { class: "note" }, `Jenis ${info.label}:`), ...first.addr.steps.flatMap((s) => [h("p", { class: "note" }, s.label), hex(s.hex)]), h("p", { class: "note" }, "scriptPubKey:"), hex(first.addr.scriptPubKey)),
        behind("kunci publik yang sama dibungkus empat jenis alamat", h("p", { class: "note" }, "Kunci publik yang sama dapat dikodekan menjadi jenis alamat berbeda. Tiap skema (purpose) memakai kunci berbeda agar dompet tidak bercampur; ini hanya ilustrasi bahwa jenis alamat = cara membungkus."), h("table", { class: "grid" }, h("tbody", {}, ...sameKey))),
        behind("seed untuk dompet ini", h("p", { class: "note" }, mnemonicText === EXAMPLE ? "Mnemonic contoh PUBLIK (diketahui semua orang; hanya untuk uji):" : "Mnemonic acak (testnet):"), h("p", { class: "mnemonic" }, mnemonicText)),
      );
    } catch (e) { err.textContent = (e as Error).message; }
  };

  const start = (mn: string) => {
    mnemonicText = mn;
    session.master = masterFromSeed(mnemonicToSeed(mn).seed);
    showPriv = false;
    draw();
  };
  const gen = h("button", { type: "button" }, "Buat seed acak baru");
  gen.addEventListener("click", () => start(entropyToMnemonic(generateEntropy(16)).mnemonic));
  const ex = h("button", { type: "button", class: "ghost" }, "Pakai mnemonic contoh publik");
  ex.addEventListener("click", () => start(EXAMPLE));
  const clear = h("button", { type: "button", class: "ghost" }, "Hapus dari layar");
  clear.addEventListener("click", () => { session.master = undefined; session.account = undefined; session.accountXpub = undefined; mnemonicText = ""; fill(out, ); err.textContent = ""; });
  for (const c of [purposeSel.s, acct.i, chainSel.s, count.i]) c.addEventListener("input", draw);

  return h("div", { class: "widget", role: "group", "aria-label": "Penjelajah derivasi HD" },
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
