// BIP39: entropi -> mnemonic -> seed. Semua dihitung di browser. Menyediakan "jejak" untuk panel balik layar.
import { pbkdf2, pbkdf2Async } from "@noble/hashes/pbkdf2.js";
import { sha256, sha512 } from "@noble/hashes/sha2.js";
import { bytesToHex, randomBytes, utf8ToBytes } from "@noble/hashes/utils.js";
import { WORDLIST_EN } from "./wordlist-en";


export const VALID_ENTROPY_BYTES = [16, 20, 24, 28, 32] as const; // 12/15/18/21/24 kata

export interface MnemonicTrace {
  entropyHex: string;
  entropyBits: string; // string "0101…"
  checksumBits: string;
  allBits: string; // entropi + checksum
  groups: string[]; // tiap 11 bit
  indices: number[];
  words: string[];
  mnemonic: string;
}

const toBits = (b: Uint8Array) => Array.from(b, (x) => x.toString(2).padStart(8, "0")).join("");

export function entropyToMnemonic(entropy: Uint8Array): MnemonicTrace {
  if (!(VALID_ENTROPY_BYTES as readonly number[]).includes(entropy.length)) {
    throw new Error(`Panjang entropi ${entropy.length} byte tidak valid. Harus 16, 20, 24, 28, atau 32 byte.`);
  }
  const entropyBits = toBits(entropy);
  const csLen = entropy.length / 4; // = bit entropi / 32
  const checksumBits = toBits(sha256(entropy)).slice(0, csLen);
  const allBits = entropyBits + checksumBits;
  const groups = allBits.match(/.{11}/g)!;
  const indices = groups.map((g) => parseInt(g, 2));
  const words = indices.map((i) => WORDLIST_EN[i]);
  return { entropyHex: bytesToHex(entropy), entropyBits, checksumBits, allBits, groups, indices, words, mnemonic: words.join(" ") };
}

export function generateEntropy(bytes: 16 | 20 | 24 | 28 | 32 = 16): Uint8Array {
  return randomBytes(bytes); // crypto.getRandomValues milik browser (CSPRNG)
}

export type MnemonicCheck =
  | { ok: true; trace: MnemonicTrace }
  | { ok: false; reason: "jumlah-kata" | "kata-tak-dikenal" | "checksum"; message: string; detail?: { expected: string; got: string } };

/** Validasi mnemonic dan jelaskan kegagalannya (untuk mode eksperimen). */
export function checkMnemonic(input: string): MnemonicCheck {
  const words = normalizeMnemonic(input).split(" ").filter(Boolean);
  if (![12, 15, 18, 21, 24].includes(words.length)) {
    return { ok: false, reason: "jumlah-kata", message: `Jumlah kata ${words.length}. BIP39 hanya mengizinkan 12, 15, 18, 21, atau 24 kata.` };
  }
  const unknown = words.filter((w) => !WORDLIST_EN.includes(w));
  if (unknown.length) {
    return { ok: false, reason: "kata-tak-dikenal", message: `Kata tidak ada di daftar BIP39: ${unknown.join(", ")}.` };
  }
  const allBits = words.map((w) => WORDLIST_EN.indexOf(w).toString(2).padStart(11, "0")).join("");
  const csLen = allBits.length / 33;
  const entBits = allBits.slice(0, allBits.length - csLen);
  const got = allBits.slice(allBits.length - csLen);
  const entropy = Uint8Array.from(entBits.match(/.{8}/g)!, (b) => parseInt(b, 2));
  const expected = toBits(sha256(entropy)).slice(0, csLen);
  if (expected !== got) {
    return {
      ok: false,
      reason: "checksum",
      message: `Checksum salah: bit checksum di kata terakhir adalah ${got}, tetapi dari entropinya seharusnya ${expected}. Biasanya akibat salah ketik, salah urutan, atau kata tertukar.`,
      detail: { expected, got },
    };
  }
  return { ok: true, trace: entropyToMnemonic(entropy) };
}

export function normalizeMnemonic(s: string): string {
  return s.normalize("NFKD").trim().toLowerCase().replace(/\s+/g, " ");
}

export interface SeedTrace {
  seedHex: string; // 64 byte
  salt: string;
  iterations: number;
}

/** seed = PBKDF2-HMAC-SHA512(mnemonic, "mnemonic" + passphrase, 2048 iterasi, 64 byte). */
export function mnemonicToSeed(mnemonic: string, passphrase = ""): SeedTrace & { seed: Uint8Array } {
  const salt = "mnemonic" + passphrase.normalize("NFKD");
  const seed = pbkdf2(sha512, utf8ToBytes(mnemonic.normalize("NFKD")), utf8ToBytes(salt), { c: 2048, dkLen: 64 });
  return { seed, seedHex: bytesToHex(seed), salt, iterations: 2048 };
}

/**
 * Sama dengan mnemonicToSeed, tetapi 2048 putaran PBKDF2 dipecah menjadi potongan ±10 ms (pbkdf2Async @noble/hashes)
 * sehingga thread utama tidak terblokir ±50 ms per seed di ponsel (bagian 16 tahap 5). Hasilnya identik (tes bip39).
 */
export async function mnemonicToSeedAsync(mnemonic: string, passphrase = ""): Promise<SeedTrace & { seed: Uint8Array }> {
  const salt = "mnemonic" + passphrase.normalize("NFKD");
  const seed = await pbkdf2Async(sha512, utf8ToBytes(mnemonic.normalize("NFKD")), utf8ToBytes(salt), { c: 2048, dkLen: 64 });
  return { seed, seedHex: bytesToHex(seed), salt, iterations: 2048 };
}

/**
 * Seed vektor uji PUBLIK BIP39: mnemonic "abandon ×11 about" tanpa passphrase (entropi 16 byte nol). Dipakai widget yang
 * hanya butuh pohon kunci contoh, agar tidak menghitung PBKDF2 setiap kali level dibuka. Bukan rahasia: tercantum di
 * vektor uji resmi; tes bip39 memastikan sama dengan mnemonicToSeed.
 */
export const PUBLIC_TEST_SEED_HEX = "5eb00bbddcf069084889a8ab9155568165f5c453ccb85e70811aaed6f6da5fc19a5ac40b389cd370d086206dec8aa6c43daea6690f20ad3d8d48b2d2ce9e38e4";
