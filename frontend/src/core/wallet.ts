// Alur lengkap Modul 2 Pemula: entropi -> checksum -> mnemonic -> seed -> kunci -> alamat (jaringan uji).
import { bytesToHex } from "@noble/hashes/utils.js";
import { type AddressTrace, p2wpkh, toWifTestnet } from "./address";
import { derivePath, masterFromSeed, pubKey } from "./bip32";
import { entropyToMnemonic, mnemonicToSeed, type MnemonicTrace, type SeedTrace } from "./bip39";

/** Jalur BIP84 untuk jaringan uji: m / 84' / 1' / akun' / change / indeks (coin type 1 = semua jaringan uji). */
export const bip84TestPath = (account = 0, change = 0, index = 0) => `m/84'/1'/${account}'/${change}/${index}`;

export interface WalletTrace {
  mnemonic: MnemonicTrace;
  seed: SeedTrace;
  master: { keyHex: string; chainHex: string; iHex: string };
  path: string;
  privateKeyHex: string;
  wif: string;
  address: AddressTrace;
}

export function walletFromEntropy(entropy: Uint8Array, passphrase = "", hrp = "tb", path = bip84TestPath()): WalletTrace {
  const mnemonic = entropyToMnemonic(entropy);
  return walletFromMnemonic(mnemonic, passphrase, hrp, path);
}

export function walletFromMnemonic(mnemonic: MnemonicTrace, passphrase = "", hrp = "tb", path = bip84TestPath()): WalletTrace {
  const { seed, seedHex, salt, iterations } = mnemonicToSeed(mnemonic.mnemonic, passphrase);
  const master = masterFromSeed(seed);
  const child = derivePath(master, path);
  return {
    mnemonic,
    seed: { seedHex, salt, iterations },
    master: { keyHex: bytesToHex(master.key), chainHex: bytesToHex(master.chain), iHex: master.iHex },
    path,
    privateKeyHex: bytesToHex(child.key),
    wif: toWifTestnet(child.key),
    address: p2wpkh(pubKey(child.key), hrp),
  };
}
