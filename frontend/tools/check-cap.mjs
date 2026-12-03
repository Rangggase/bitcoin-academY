// Uji browser Capstone "Perjalanan Sebuah Koin" (pengembangan saja). SEMUA /api ditiru lewat page.route:
// faucet, explorer, dan /api/broadcast hanya TIRUAN (tidak ada yang sampai ke jaringan mana pun). Blok bukti dibuat SINTETIS di sini:
// pohon Merkle berisi txid transaksi yang disusun di browser, header ditambang sampai hash ≤ target (bits 0x207fffff, seperti regtest).
// Pakai: `npx.cmd vite preview` lalu `$env:PLAYWRIGHT_BROWSERS_PATH="0"; node tools/check-cap.mjs [folder]`
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";

const BASE = process.env.ACADEMY_URL ?? "http://127.0.0.1:4173/";
const ORIGIN = new URL(BASE).origin;
const URL_C = BASE + "#/capstone";
const shots = process.argv[2];
if (shots) mkdirSync(shots, { recursive: true });
const axeSrc = readFileSync(new URL("../node_modules/axe-core/axe.min.js", import.meta.url), "utf8");
const results = [];
const ok = (name, pass, detail = "") => { results.push(pass); console.log(`${pass ? "✔" : "✘"} ${name}${detail ? ` — ${detail}` : ""}`); };
const browser = await chromium.launch();
const axe = async (page) => { await page.evaluate(axeSrc); return page.evaluate(async () => (await window.axe.run(document, { resultTypes: ["violations"] })).violations.map((v) => `${v.id}(${v.impact})×${v.nodes.length}`)); };
const json = (body, status = 200) => ({ status, contentType: "application/json", body: JSON.stringify(body) });
const text = async (page, sel) => (await page.locator(sel).first().textContent()) ?? "";
const t = (a) => Object.fromEntries(a.map((x) => [x, true]));
const PREREQ = {
  "m2/menengah": { quizBest: 1, checklist: t(["c-hd", "c-hard", "c-path", "c-types", "c-xpub"]), exercises: t(["e-beda", "e-akun", "e-watch", "e-leak"]) },
  "m3/menengah": { quizBest: 1, checklist: t(["c-field", "c-txid", "c-fee", "c-change", "c-sighash", "c-siar"]), exercises: t(["e-decode", "e-susun", "e-salah", "e-vsize", "e-nyata"]) },
};
const init = ([progress, clearCap]) => {
  localStorage.setItem("bitcoin-academy:progress:v1", JSON.stringify(progress));
  localStorage.setItem("bitcoin-academy:visual:v1", JSON.stringify({ quality: "low", motion: "reduced", bloom: false, grain: false, parallax: false }));
  if (clearCap && !sessionStorage.getItem("cap-init")) { localStorage.removeItem("bitcoin-academy:capstone:v1"); sessionStorage.setItem("cap-init", "1"); }
};

// ---------- Blok SINTETIS untuk bukti ----------
const d = (b) => createHash("sha256").update(createHash("sha256").update(b).digest()).digest();
const rev = (b) => Buffer.from(b).reverse();
const hx = (s) => Buffer.from(s, "hex");
function makeBlock(txid) {
  const leaves = [d(Buffer.from("coinbase SINTETIS")), rev(hx(txid)), d(Buffer.from("a")), d(Buffer.from("b")), d(Buffer.from("c"))]; // urutan internal
  const levels = [leaves];
  while (levels.at(-1).length > 1) {
    const cur = levels.at(-1), nxt = [];
    for (let i = 0; i < cur.length; i += 2) nxt.push(d(Buffer.concat([cur[i], cur[i + 1] ?? cur[i]])));
    levels.push(nxt);
  }
  const merkle = [];
  let i = 1;
  for (let lv = 0; lv < levels.length - 1; lv++) { const cur = levels[lv]; const s = i % 2 ? i - 1 : Math.min(i + 1, cur.length - 1); merkle.push(rev(cur[s]).toString("hex")); i >>= 1; }
  const root = levels.at(-1)[0];
  const h = Buffer.alloc(80);
  h.writeInt32LE(0x20000000, 0); d(Buffer.from("prev")).copy(h, 4); root.copy(h, 36); h.writeUInt32LE(1796256000, 68); h.writeUInt32LE(0x207fffff, 72);
  const target = 0x7fffffn << (8n * (0x20n - 3n));
  for (let n = 0; ; n++) { h.writeUInt32LE(n, 76); const hash = rev(d(h)); if (BigInt("0x" + hash.toString("hex")) <= target) return { block_hash: hash.toString("hex"), header_hex: h.toString("hex"), merkle, pos: 1 }; }
}

const cfg = (broadcast = true) => ({ network: "signet", checked_on: "2026-12-03", mainnet_allowed: false, broadcast_enabled: broadcast, broadcast_confirm_word: "SIARKAN",
  networks: { signet: { label: "Signet (BIP325)", address_hrp: "tb", explorer_web: "https://mempool.space/signet", has_explorer: true, note: "", faucets: [{ name: "Faucet uji (tautan saja)", url: "https://example.invalid/faucet", note: "TIRUAN" }] } } });
const addrData = (address, utxos) => ({ network: "signet", network_label: "Signet (BIP325)", address, kind: "P2WPKH", explorer_url: null, tip_height: 400000, balance: { confirmed: 0, unconfirmed: 0 }, stats: { tx_count: utxos.length, received_total: 0, spent_total: 0 }, utxos, history: [], history_truncated: false, fetched_at: "TIRUAN UJI" });
const FEES = { network: "signet", network_label: "Signet (BIP325)", recommended: { fastest: 5, half_hour: 4, hour: 3, economy: 2, minimum: 1 }, recommended_source: "TIRUAN", mempool_blocks: [], estimates_by_target: {}, fetched_at: "TIRUAN" };

async function mock(page, o = {}) {
  const net = { faucetPaid: false, confirmed: false, broadcasts: [], posts: [], urls: [], firstAddr: null, unknown: [], badProof: !!o.badProof };
  await page.route("**/api/**", async (r) => {
    const u = r.request().url();
    net.urls.push(u);
    if (r.request().method() === "POST") net.posts.push(r.request().postData() ?? "");
    if (u.includes("/api/config")) return r.fulfill(json(cfg(o.broadcast ?? true)));
    if (u.includes("/api/fees")) return r.fulfill(json(FEES));
    if (u.includes("/api/address/")) {
      const a = decodeURIComponent(u.split("/api/address/")[1].split("?")[0]);
      net.firstAddr ??= a;
      const coin = { txid: "fa".repeat(32), vout: 1, value: 50_000, confirmed: true, block_height: 399999, confirmations: 2 };
      return r.fulfill(json(addrData(a, net.faucetPaid && a === net.firstAddr ? [coin] : [])));
    }
    if (u.includes("/api/broadcast")) {
      const b = JSON.parse(r.request().postData() ?? "{}");
      net.broadcasts.push(b);
      return r.fulfill(json({ network: "signet", network_label: "Signet (BIP325)", txid: b.txid, explorer_url: null })); // DICEGAT
    }
    const m = /\/api\/tx\/([0-9a-f]{64})(\/proof)?/.exec(u);
    if (m && !m[2]) return r.fulfill(json({ network: "signet", network_label: "Signet", explorer_url: null, txid: m[1], confirmed: net.confirmed, block_height: net.confirmed ? 400000 : null, block_time: null, confirmations: net.confirmed ? 1 : 0, tip_height: 400000, size: 222, weight: 561, vsize: 141, fee: 423, fee_rate: 3, rbf_signaled: false, n_in: 1, n_out: 2, inputs: [], outputs: [], package: null }));
    if (m && m[2]) {
      if (!net.confirmed) return r.fulfill(json({ detail: "Transaksi belum terkonfirmasi." }, 409));
      const b = makeBlock(m[1]);
      return r.fulfill(json({ network: "signet", network_label: "Signet", explorer_url: null, txid: m[1], block_height: 400000, ...b, ...(net.badProof ? { pos: 0 } : {}) }));
    }
    net.unknown.push(u);
    return r.fulfill(json({ detail: "tidak dikenal" }, 404));
  });
  return net;
}

{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.addInitScript(init, [{}, true]);
  await mock(page);
  await page.goto(URL_C);
  await page.waitForSelector("h1", { timeout: 15000 });
  ok("Capstone terkunci sebelum M2 Menengah dan M3 Menengah selesai, dengan tautan ke keduanya",
    (await page.getByRole("heading", { name: "Capstone terkunci" }).count()) === 1 && (await page.locator('.capstone-locked a[href="#/modul/m2/menengah"]').count()) === 1 && (await page.locator('.capstone-locked a[href="#/modul/m3/menengah"]').count()) === 1);
  ok("Tautan Capstone ada di menu utama", (await page.locator('nav[aria-label="Menu utama"] a[href="#/capstone"]').count()) === 1);
  await ctx.close();
}

let carried = null;
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [], foreign = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("request", (r) => { if (!r.url().startsWith(ORIGIN) && !r.url().startsWith("data:")) foreign.push(r.url()); });
  await page.addInitScript(init, [PREREQ, true]);
  const net = await mock(page);
  await page.goto(URL_C);
  await page.waitForSelector("#cap-new", { timeout: 15000 });
  ok("Terbuka setelah prasyarat: 7 langkah", (await page.locator("section.cap-step").count()) === 7);

  // 1. Dompet
  await page.locator("#cap-new").click();
  const s1 = await text(page, "#cap-s1");
  const entropy = (/\(128 bit, CSPRNG browser\)([0-9a-f]{32})/.exec(s1) ?? [])[1];
  const addr = await text(page, "#cap-addr");
  const secrets = await page.evaluate(() => ({ mn: document.querySelector("#cap-s1 .mnemonic")?.textContent ?? "", seed: [...document.querySelectorAll("#cap-s1 code.hex")].map((x) => x.textContent).find((x) => x.length === 128) ?? "" }));
  ok("Langkah 1: entropi 128 bit, 12 indeks kata, HASH160, alamat tb1q", !!entropy && /indeks kata(\d+ ){11}\d+/.test(s1) && /^tb1q[02-9ac-hj-np-z]{38}$/.test(addr) && secrets.mn.split(" ").length === 12 && secrets.seed.length === 128, addr);
  ok("Kunci privat tidak ditampilkan", !/Kunci privat \(|WIF/.test(s1));

  // 2. Faucet
  ok("Langkah 2: tautan faucet + pernyataan bahwa Anda sendiri yang meminta koin", /Anda sendiri yang meminta koin/.test(await text(page, "#cap-s2")) && (await page.locator('#cap-s2 a[href="https://example.invalid/faucet"]').count()) === 1);
  await page.locator("#cap-check").click();
  await page.waitForSelector("#cap-nocoin", { timeout: 10000 });
  ok("Sebelum faucet: belum ada koin", true);
  net.faucetPaid = true;
  await page.locator("#cap-check").click();
  await page.waitForSelector("#cap-coins", { timeout: 10000 });
  const coinsText = (await text(page, "#cap-coins tbody")).replace(/\s/g, "");
  ok("Sesudah faucet: UTXO 50.000 sat, 2 konfirmasi", coinsText === "fafafafafa…fafafafa:150.000sat2konfirmasi", coinsText);
  ok("Fee rate awal dari estimasi jaringan (1 jam = 3 sat/vB)", (await page.locator("#cap-fee").inputValue()) === "3");
  ok("Alamat yang dikirim ke explorer = alamat langkah 1", net.firstAddr === addr);

  // 3. Susun
  ok("Jumlah awal = setengah saldo, tujuan = alamat latihan sendiri", (await page.locator("#cap-amt").inputValue()) === "25000" && (await page.locator("#cap-dest").inputValue()).startsWith("tb1q") && (await page.locator("#cap-dest").inputValue()) !== addr);
  await page.locator("#cap-build").click();
  await page.waitForSelector("#cap-balance", { timeout: 10000 });
  const s3 = (await text(page, "#cap-s3")).replace(/\s/g, "");
  ok("Langkah 3 (dihitung tangan): 1-in 2-out P2WPKH = 141 vB, fee 3 × 141 = 423, 50.000 − 49.577 = 423", s3.includes("423sat=3,00sat/vB×141vB") && s3.includes("50.000−49.577=423sat✔") && s3.includes("Semuatandatanganlolos"), s3.slice(0, 80));
  const txid = (/txid([0-9a-f]{64})/.exec(s3) ?? [])[1];
  ok("Hex beranotasi ditampilkan", (await page.locator("#cap-s3 .txview .seg").count()) > 5);

  // 4. Siaran: hanya setelah centang + kata
  ok("Belum ada siaran sebelum konfirmasi", net.broadcasts.length === 0);
  await page.locator("#cap-review").click();
  await page.locator("#bc-chk").check();
  await page.locator("#bc-word").fill("SIARKAN");
  await page.getByRole("button", { name: "Siarkan sekarang" }).click();
  await page.waitForSelector("#cap-sent", { timeout: 10000 });
  ok("Langkah 4: tepat satu siaran (DICEGAT), kata SIARKAN, txid sama dengan yang ditampilkan", net.broadcasts.length === 1 && net.broadcasts[0].confirm === "SIARKAN" && net.broadcasts[0].txid === txid && net.broadcasts[0].network === "signet");
  ok("Tombol siar terkunci setelah tersiar (tidak bisa ganda)", await page.locator("#cap-review").isDisabled());

  // 5. Status
  await page.locator("#cap-status-btn").click();
  await page.waitForFunction(() => /mempool/.test(document.querySelector("#cap-status")?.textContent ?? ""), null, { timeout: 10000 });
  ok("Langkah 5: mula-mula di mempool; bukti blok belum tersedia", await page.locator("#cap-proof-btn").isDisabled());
  net.confirmed = true;
  await page.locator("#cap-status-btn").click();
  await page.waitForFunction(() => /terkonfirmasi, 1 konfirmasi \(blok 400\.000\)/.test(document.querySelector("#cap-status")?.textContent ?? ""), null, { timeout: 10000 });
  ok("Lalu terkonfirmasi: 1 konfirmasi di blok 400.000", true);

  // 6. Bukti blok
  await page.locator("#cap-proof-btn").click();
  await page.waitForSelector("#cap-proof-verdict", { timeout: 10000 });
  const pv = await text(page, "#cap-proof");
  ok("Langkah 6: header SINTETIS yang ditambang + cabang Merkle lolos verifikasi di browser", /^✔ Transaksi Anda terbukti ada di blok 400\.000/.test(await text(page, "#cap-proof-verdict")) && (pv.match(/✔/g) ?? []).length >= 4, pv.slice(0, 80));
  ok("Catatan reorg ditampilkan", /reorg/.test(await text(page, "#cap-reorg")));
  ok("Cabang 5 daun = 3 langkah, saudara pertama di kiri (posisi 1)", (await page.locator("#cap-branch tbody tr").count()) === 3 && /kiri/.test(await text(page, "#cap-branch tbody tr")));

  // 7. Penjelasan
  ok("Ringkasan terkunci sebelum menulis 200 karakter", await page.locator("#cap-show").isDisabled());
  await page.locator("#cap-explain").fill("Entropi acak menjadi dua belas kata, kata menjadi benih lewat PBKDF2, benih menurunkan kunci, kunci publik di-hash menjadi alamat. Faucet membuat UTXO untuk alamat itu. Saya menyusun transaksi yang membelanjakan UTXO, menandatanganinya, menyiarkannya, lalu transaksi masuk blok yang memenuhi proof of work.");
  await page.locator("#cap-show").click();
  const sum = await text(page, "#cap-summary");
  ok("Ringkasan aplikasi memakai angka perjalanan sendiri (alamat, fee 423, blok 400.000)", sum.includes(addr) && sum.includes("fee 423 sat") && sum.includes("blok 400.000") && (sum.match(/✔/g) ?? []).length === 8);
  ok("Belum selesai sebelum semua konsep dicentang", /Centang konsep/.test(await text(page, "#cap-done")));
  for (const id of ["entropi", "mnemonic-ke-benih", "kunci", "alamat", "utxo", "transaksi", "mempool", "konfirmasi"]) await page.locator(`#cap-c-${id}`).check();
  ok("Capstone selesai", (await page.locator("#cap-complete").count()) === 1);

  // Rahasia tidak pernah keluar
  const stored = await page.evaluate(() => JSON.stringify(Object.fromEntries(Object.keys(localStorage).map((k) => [k, localStorage.getItem(k)]))));
  const leaks = [secrets.mn, secrets.seed, entropy].filter((s) => s && (stored.includes(s) || net.urls.some((u) => u.includes(s)) || net.posts.some((p) => p.includes(s))));
  const words = secrets.mn.split(" ");
  ok("Kata, benih, dan entropi tidak ada di localStorage, URL, atau badan permintaan", leaks.length === 0 && !stored.includes(words.slice(0, 3).join(" ")));
  ok("Yang disimpan: txid dan penjelasan (publik)", stored.includes(txid) && stored.includes("Faucet membuat UTXO"));
  const v = await axe(page);
  ok("Desktop: axe tanpa pelanggaran", v.length === 0, v.join(", "));
  if (shots) { await page.locator("#cap-h6").scrollIntoViewIfNeeded(); await page.screenshot({ path: `${shots}/1440-capstone.jpg`, type: "jpeg", quality: 70 }); }
  ok("Tanpa galat konsol/CSP", errors.length === 0, errors.join(" | ").slice(0, 200));
  ok("Tanpa permintaan ke luar origin; tanpa /api tak dikenal", foreign.length === 0 && net.unknown.length === 0, [...foreign, ...net.unknown].slice(0, 3).join(" | "));

  // Muat ulang: kunci hilang, perjalanan publik tetap
  await page.reload();
  await page.waitForSelector("#cap-new", { timeout: 15000 });
  ok("Setelah muat ulang: kunci hilang (dompet harus dipulihkan), txid dan penjelasan tetap", /Perjalanan tersimpan/.test(await text(page, "#cap-s1")) && (await text(page, "#cap-s5")).includes(txid) && (await page.locator("#cap-explain").inputValue()).startsWith("Entropi acak") && (await page.locator("#cap-complete").count()) === 1);
  carried = secrets.mn;
  await ctx.close();
}

{
  // Pulihkan dari 12 kata: alamat sama (deterministik)
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.addInitScript(init, [PREREQ, true]);
  await mock(page);
  await page.goto(URL_C);
  await page.waitForSelector("#cap-new", { timeout: 15000 });
  await page.locator("#cap-new").click();
  const a1 = await text(page, "#cap-addr");
  const mn = await text(page, "#cap-s1 .mnemonic");
  await page.reload();
  await page.waitForSelector("#cap-mn", { timeout: 15000 });
  await page.locator("#cap-mn").fill(mn);
  await page.locator("#cap-restore").click();
  ok("Pulihkan dari 12 kata uji → alamat yang sama", (await text(page, "#cap-addr")) === a1 && !!carried);
  await page.locator("#cap-mn").count();
  await ctx.close();
}

{
  // Penyiaran mati di backend: gerbang menjelaskan alasannya; bukti palsu ditolak
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.addInitScript(init, [PREREQ, true]);
  const net = await mock(page, { broadcast: false, badProof: true });
  await page.goto(URL_C);
  await page.waitForSelector("#cap-new", { timeout: 15000 });
  await page.locator("#cap-new").click();
  net.faucetPaid = true;
  await page.locator("#cap-check").click();
  await page.waitForSelector("#cap-coins", { timeout: 10000 });
  await page.locator("#cap-build").click();
  await page.waitForSelector("#cap-reasons", { timeout: 10000 });
  ok("Penyiaran mati: tombol terkunci dengan alasan ACADEMY_ALLOW_BROADCAST", (await page.locator("#cap-review").isDisabled()) && /ACADEMY_ALLOW_BROADCAST=1/.test(await text(page, "#cap-reasons")) && net.broadcasts.length === 0);
  await page.locator("#cap-amt").fill("100");
  await page.locator("#cap-build").click();
  ok("Output debu ditolak saat menyusun", /batas debu/.test(await text(page, "#cap-build-err")));
  // Lanjut dengan txid yang dimasukkan, bukti dengan posisi salah
  await page.locator("#cap-s5 summary").click();
  await page.locator("#cap-txid").fill("ab".repeat(32));
  await page.locator("#cap-use-txid").click();
  net.confirmed = true;
  await page.locator("#cap-status-btn").click();
  await page.waitForFunction(() => /terkonfirmasi/.test(document.querySelector("#cap-status")?.textContent ?? ""), null, { timeout: 10000 });
  await page.locator("#cap-proof-btn").click();
  await page.waitForSelector("#cap-proof-verdict", { timeout: 10000 });
  ok("Bukti dengan posisi salah: ✘ dan Capstone tidak dianggap selesai", /^✘/.test(await text(page, "#cap-proof-verdict")) && /Verifikasi bukti blok/.test(await text(page, "#cap-done")));
  await ctx.close();
}

{
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.addInitScript(init, [PREREQ, true]);
  const net = await mock(page);
  await page.goto(URL_C);
  await page.waitForSelector("#cap-new", { timeout: 15000 });
  await page.locator("#cap-new").click();
  net.faucetPaid = true;
  await page.locator("#cap-check").click();
  await page.waitForSelector("#cap-coins", { timeout: 10000 });
  await page.locator("#cap-build").click();
  await page.waitForSelector("#cap-balance", { timeout: 10000 });
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (over) console.log(await page.evaluate(() => [...document.querySelectorAll("body *")].filter((e) => e.getBoundingClientRect().right > document.documentElement.clientWidth + 1).slice(0, 6).map((e) => `${e.tagName}#${e.id}.${e.className} ${Math.round(e.getBoundingClientRect().right)}`).join(" | ")));
  ok("Ponsel 375 px: tanpa luapan horizontal", over === 0, `${over}px`);
  for (const w of [375, 320]) {
    await page.setViewportSize({ width: w, height: 812 });
    const hd = await page.evaluate(() => { const n = document.querySelector(".site-header nav"); const r = [...n.children].filter((c) => getComputedStyle(c).display !== "none").map((c) => { const b = c.getBoundingClientRect(); return Math.round((b.top + b.bottom) / 2 / 8); }); return { rows: new Set(r).size, over: document.documentElement.scrollWidth - document.documentElement.clientWidth, home: !!document.querySelector('.site-header a.brand[href="#/"]') }; });
    ok(`Header ${w} px: tanpa luapan${w === 375 ? ", menu satu baris" : ""}, logo tetap menuju beranda`, hd.over === 0 && hd.home && (w !== 375 || hd.rows === 1), JSON.stringify(hd));
  }
  await page.setViewportSize({ width: 375, height: 812 });
  await page.evaluate(() => window.scrollTo(0, 0));
  if (shots) await page.screenshot({ path: `${shots}/375-capstone.jpg`, type: "jpeg", quality: 75, fullPage: false });
  const v = await axe(page);
  ok("Ponsel: axe tanpa pelanggaran", v.length === 0, v.join(", "));
  await ctx.close();
}
await browser.close();
const fail = results.filter((x) => !x).length;
console.log(`\n${results.length - fail}/${results.length} lulus`);
process.exit(fail ? 1 : 0);
