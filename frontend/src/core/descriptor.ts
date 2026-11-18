// Output descriptor (BIP380–386), subset: pkh, wpkh, sh(wpkh), tr, wsh(multi/sortedmulti). Hanya kunci publik jaringan uji.
import { bytesToHex, hexToBytes } from "@noble/hashes/utils.js";
import { p2pkhAddress, p2shP2wpkhAddress, p2wpkhAddress, TESTNET } from "./addresses";
import { type ExtPubKey, HardenedFromPublicError, deriveChildPub, parseExtended } from "./extkeys";
import { encodeSegwitAddress } from "./encoding";
import { multisigScript, p2wshAddress, p2wshProgram } from "./multisig";
import { tapTweakPubkey } from "./schnorr";

// ---------- Checksum (BIP380) ----------
const INPUT_CHARSET = "0123456789()[],'/*abcdefgh@:$%{}IJKLMNOPQRSTUVWXYZ&+-.;<=>?!^_|~ijklmnopqrstuvwxyzABCDEFGH`#\"\\ ";
const CHECKSUM_CHARSET = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";
const GENERATOR = [0xf5dee51989n, 0xa9fdca3312n, 0x1bab10e32dn, 0x3706b1677an, 0x644d626ffdn];

function polymod(symbols: number[]): bigint {
  let chk = 1n;
  for (const v of symbols) {
    const top = chk >> 35n;
    chk = ((chk & 0x7ffffffffn) << 5n) ^ BigInt(v);
    for (let i = 0n; i < 5n; i++) if ((top >> i) & 1n) chk ^= GENERATOR[Number(i)];
  }
  return chk;
}

function expand(s: string): number[] | null {
  const groups: number[] = [];
  const symbols: number[] = [];
  for (const c of s) {
    const v = INPUT_CHARSET.indexOf(c);
    if (v < 0) return null;
    symbols.push(v & 31);
    groups.push(v >> 5);
    if (groups.length === 3) {
      symbols.push(groups[0] * 9 + groups[1] * 3 + groups[2]);
      groups.length = 0;
    }
  }
  if (groups.length === 1) symbols.push(groups[0]);
  else if (groups.length === 2) symbols.push(groups[0] * 3 + groups[1]);
  return symbols;
}

export function descriptorChecksum(body: string): string | null {
  const sym = expand(body);
  if (!sym) return null;
  const chk = polymod([...sym, 0, 0, 0, 0, 0, 0, 0, 0]) ^ 1n;
  return Array.from({ length: 8 }, (_, i) => CHECKSUM_CHARSET[Number((chk >> BigInt(5 * (7 - i))) & 31n)]).join("");
}

export const addChecksum = (body: string): string => {
  const c = descriptorChecksum(body);
  if (c === null) throw new Error("karakter tidak valid dalam deskriptor");
  return `${body}#${c}`;
};

export interface ChecksumCheck {
  body: string;
  status: "valid" | "tidak-ada" | "salah" | "format-salah" | "karakter-tidak-valid";
  expected?: string;
}
export function checkChecksum(text: string): ChecksumCheck {
  const t = text.trim();
  const hash = t.indexOf("#");
  if (hash < 0) return { body: t, status: "tidak-ada" };
  const body = t.slice(0, hash);
  const given = t.slice(hash + 1);
  const exp = descriptorChecksum(body);
  if (exp === null) return { body, status: "karakter-tidak-valid" };
  if (given.length !== 8 || ![...given].every((c) => CHECKSUM_CHARSET.includes(c))) return { body, status: "format-salah", expected: exp };
  return { body, status: given === exp ? "valid" : "salah", expected: exp };
}

// ---------- Ekspresi kunci ----------
export interface KeyExpr {
  origin?: { fingerprint: string; path: string };
  pubkey?: Uint8Array; // kunci tetap (33 byte)
  xpub?: ExtPubKey; // kunci extended
  version?: string;
  path: (number | "*")[];
  text: string;
}

function parseKey(text: string): KeyExpr {
  let rest = text.trim();
  let origin: KeyExpr["origin"];
  if (rest.startsWith("[")) {
    const close = rest.indexOf("]");
    if (close < 0) throw new Error("origin kunci tidak ditutup “]”");
    const inner = rest.slice(1, close);
    const m = /^([0-9a-fA-F]{8})((?:\/\d+['h]?)*)$/.exec(inner);
    if (!m) throw new Error(`origin kunci tidak valid: [${inner}]`);
    origin = { fingerprint: m[1].toLowerCase(), path: m[2] };
    rest = rest.slice(close + 1);
  }
  const slash = rest.indexOf("/");
  const body = slash < 0 ? rest : rest.slice(0, slash);
  const pathStr = slash < 0 ? "" : rest.slice(slash + 1);
  const path: (number | "*")[] = [];
  if (pathStr) {
    for (const seg of pathStr.split("/")) {
      if (seg === "*") path.push("*");
      else if (/^\d+$/.test(seg)) path.push(Number(seg));
      else if (/^\d+['h]$/.test(seg) || seg === "*'" || seg === "*h") throw new HardenedFromPublicError();
      else throw new Error(`segmen jalur tidak valid: “${seg}”`);
    }
    if (path.indexOf("*") >= 0 && path.indexOf("*") !== path.length - 1) throw new Error("“*” hanya boleh di akhir jalur");
  }
  if (/^(02|03)[0-9a-fA-F]{64}$/.test(body)) {
    if (path.length) throw new Error("kunci publik tetap tidak boleh punya jalur derivasi");
    return { origin, pubkey: hexToBytes(body), path, text };
  }
  if (/^[0-9a-fA-F]{64}$/.test(body)) {
    if (path.length) throw new Error("kunci x-only tidak boleh punya jalur derivasi");
    return { origin, pubkey: hexToBytes("02" + body), path, text }; // x-only: y genap
  }
  const p = parseExtended(body);
  if (p.kind === "private") throw new Error("Kunci PRIVAT di dalam deskriptor ditolak. Gunakan kunci publik (tpub/upub/vpub).");
  if (!p.testnet) throw new Error(`Ditolak: awalan “${p.version}” adalah jaringan utama. Hanya kunci jaringan uji.`);
  return { origin, xpub: p.key, version: p.version, path, text };
}

function keyAt(k: KeyExpr, index: number): Uint8Array {
  if (k.pubkey) return k.pubkey;
  let node = k.xpub!;
  for (const seg of k.path) node = deriveChildPub(node, seg === "*" ? index : seg);
  return node.pub;
}

// ---------- Deskriptor ----------
export type DescriptorKind = "pkh" | "wpkh" | "sh-wpkh" | "tr" | "wsh-multi" | "wsh-sortedmulti";

export interface Descriptor {
  kind: DescriptorKind;
  keys: KeyExpr[];
  threshold?: number;
  checksum: ChecksumCheck;
  body: string;
  ranged: boolean;
}

function splitArgs(s: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = "";
  for (const c of s) {
    if (c === "[") depth++;
    if (c === "]") depth--;
    if (c === "," && depth === 0) { out.push(cur); cur = ""; } else cur += c;
  }
  out.push(cur);
  return out;
}

export function parseDescriptor(text: string): Descriptor {
  const checksum = checkChecksum(text);
  if (checksum.status === "karakter-tidak-valid") throw new Error("Deskriptor memuat karakter yang tidak diizinkan (BIP380).");
  if (checksum.status === "salah") throw new Error(`Checksum deskriptor salah. Seharusnya #${checksum.expected}. Biasanya salah ketik di isi deskriptor.`);
  if (checksum.status === "format-salah") throw new Error(`Format checksum salah (harus 8 karakter). Seharusnya #${checksum.expected}.`);
  const body = checksum.body;
  const m = /^(pkh|wpkh|sh|tr|wsh)\((.*)\)$/.exec(body);
  if (!m) throw new Error("Bentuk tidak didukung. Didukung: pkh(K), wpkh(K), sh(wpkh(K)), tr(K), wsh(multi(k,K…)), wsh(sortedmulti(k,K…)).");
  const [, fn, inner] = m;
  let desc: Omit<Descriptor, "checksum" | "body" | "ranged">;
  if (fn === "pkh") desc = { kind: "pkh", keys: [parseKey(inner)] };
  else if (fn === "wpkh") desc = { kind: "wpkh", keys: [parseKey(inner)] };
  else if (fn === "tr") {
    if (inner.includes(",")) throw new Error("tr() dengan pohon skrip belum didukung di sini; gunakan tr(KEY).");
    desc = { kind: "tr", keys: [parseKey(inner)] };
  } else if (fn === "sh") {
    const w = /^wpkh\((.*)\)$/.exec(inner);
    if (!w) throw new Error("sh() hanya didukung dalam bentuk sh(wpkh(K)).");
    desc = { kind: "sh-wpkh", keys: [parseKey(w[1])] };
  } else {
    const w = /^(multi|sortedmulti)\((.*)\)$/.exec(inner);
    if (!w) throw new Error("wsh() hanya didukung dengan multi(...) atau sortedmulti(...).");
    const args = splitArgs(w[2]);
    const k = Number(args[0]);
    if (!Number.isInteger(k) || k < 1) throw new Error("ambang k harus bilangan bulat ≥ 1");
    const keys = args.slice(1).map(parseKey);
    if (keys.length < k || keys.length > 16) throw new Error("jumlah kunci harus antara k dan 16");
    desc = { kind: w[1] === "multi" ? "wsh-multi" : "wsh-sortedmulti", keys, threshold: k };
  }
  return { ...desc, checksum, body, ranged: desc.keys.some((x) => x.path.includes("*")) };
}

export interface DerivedOutput {
  index: number;
  address: string;
  scriptPubKey: string;
  pubkeys: string[];
  witnessScript?: string;
  note: string;
}

export function deriveOutput(d: Descriptor, index: number): DerivedOutput {
  const pubs = d.keys.map((k) => keyAt(k, index));
  const hex = (b: Uint8Array) => bytesToHex(b);
  switch (d.kind) {
    case "pkh": { const a = p2pkhAddress(pubs[0], TESTNET); return { index, address: a.address, scriptPubKey: a.scriptPubKey, pubkeys: pubs.map(hex), note: "P2PKH (legacy)" }; }
    case "wpkh": { const a = p2wpkhAddress(pubs[0], TESTNET); return { index, address: a.address, scriptPubKey: a.scriptPubKey, pubkeys: pubs.map(hex), note: "P2WPKH (SegWit v0)" }; }
    case "sh-wpkh": { const a = p2shP2wpkhAddress(pubs[0], TESTNET); return { index, address: a.address, scriptPubKey: a.scriptPubKey, pubkeys: pubs.map(hex), note: "P2SH-P2WPKH" }; }
    case "tr": {
      const t = tapTweakPubkey(pubs[0].slice(1));
      return { index, address: encodeSegwitAddress("tb", 1, t.outputKey), scriptPubKey: "5120" + hex(t.outputKey), pubkeys: pubs.map(hex), note: "P2TR (Taproot, hanya jalur kunci)" };
    }
    default: {
      const ws = multisigScript(d.threshold!, pubs, d.kind === "wsh-sortedmulti");
      return { index, address: p2wshAddress(ws, "tb"), scriptPubKey: "0020" + hex(p2wshProgram(ws)), pubkeys: pubs.map(hex), witnessScript: hex(ws), note: `P2WSH ${d.threshold}-of-${pubs.length}${d.kind === "wsh-sortedmulti" ? " (kunci diurutkan, BIP67)" : ""}` };
    }
  }
}

export const keyOriginText = (k: KeyExpr): string => (k.origin ? `[${k.origin.fingerprint}${k.origin.path}]` : "");
