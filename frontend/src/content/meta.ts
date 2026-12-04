// DIHASILKAN oleh tools/gen-content-meta.mjs dari src/content/levels.ts. Jangan diedit langsung.
import type { LevelMeta } from "./types";

export const LEVEL_META: readonly LevelMeta[] = [
  {
    "module": "m1",
    "level": "pemula",
    "title": "Modul 1 · Pemula: konsep dasar Bitcoin",
    "checklistIds": [
      "c-chain",
      "c-hash",
      "c-keys",
      "c-sign",
      "c-tx"
    ],
    "exerciseIds": [
      "e-hash",
      "e-blok",
      "e-tulis"
    ]
  },
  {
    "module": "m1",
    "level": "menengah",
    "title": "Modul 1 · Menengah: proof of work, Merkle tree, dan rantai blok",
    "checklistIds": [
      "c-pow",
      "c-eks",
      "c-bits",
      "c-merkle",
      "c-rantai"
    ],
    "exerciseIds": [
      "e-pow",
      "e-stat",
      "e-merkle",
      "e-rantai"
    ]
  },
  {
    "module": "m1",
    "level": "mahir",
    "title": "Modul 1 · Mahir: konsensus dan jaringan",
    "checklistIds": [
      "c-mempool",
      "c-reorg",
      "c-stale",
      "c-51",
      "c-retarget",
      "c-halving"
    ],
    "exerciseIds": [
      "e-stale",
      "e-reorg",
      "e-51",
      "e-retarget",
      "e-halving"
    ]
  },
  {
    "module": "m1",
    "level": "expert",
    "title": "Modul 1 · Expert: model keamanan dan batas desain Bitcoin",
    "checklistIds": [
      "c-ds",
      "c-selfish",
      "c-dust",
      "c-cacat",
      "c-skala",
      "c-sf",
      "c-ln"
    ],
    "exerciseIds": [
      "e-0conf",
      "e-selfish",
      "e-dust",
      "e-skala",
      "e-kanal"
    ]
  },
  {
    "module": "m2",
    "level": "pemula",
    "title": "Modul 2 · Pemula: seed phrase, kunci, dan alamat",
    "checklistIds": [
      "c-alur",
      "c-cs",
      "c-rand",
      "c-pass",
      "c-tb"
    ],
    "exerciseIds": [
      "e-buat",
      "e-nol",
      "e-salah",
      "e-pass"
    ]
  },
  {
    "module": "m2",
    "level": "menengah",
    "title": "Modul 2 · Menengah: dompet hierarkis (BIP32/44/49/84/86), xpub, dan watch-only",
    "checklistIds": [
      "c-hd",
      "c-hard",
      "c-path",
      "c-types",
      "c-xpub"
    ],
    "exerciseIds": [
      "e-beda",
      "e-akun",
      "e-watch",
      "e-leak"
    ]
  },
  {
    "module": "m2",
    "level": "mahir",
    "title": "Modul 2 · Mahir: kurva secp256k1, ECDSA, nonce, dan encoding alamat",
    "checklistIds": [
      "c-grup",
      "c-sign",
      "c-lows",
      "c-nonce",
      "c-enc",
      "c-pass"
    ],
    "exerciseIds": [
      "e-toy",
      "e-kg",
      "e-sign",
      "e-nonce",
      "e-enc"
    ]
  },
  {
    "module": "m2",
    "level": "expert",
    "title": "Modul 2 · Expert: multisig, PSBT, Schnorr, Taproot, dan output descriptor",
    "checklistIds": [
      "c-ms",
      "c-psbt",
      "c-sch",
      "c-tap",
      "c-musig",
      "c-desc"
    ],
    "exerciseIds": [
      "e-ms",
      "e-psbt",
      "e-sch",
      "e-tap",
      "e-desc"
    ]
  },
  {
    "module": "m3",
    "level": "pemula",
    "title": "Modul 3 · Pemula: UTXO, saldo, dan memeriksa alamat di jaringan uji",
    "checklistIds": [
      "c-utxo",
      "c-saldo",
      "c-fee",
      "c-conf",
      "c-net",
      "c-faucet"
    ],
    "exerciseIds": [
      "e-utxo",
      "e-bandingkan",
      "e-salah",
      "e-faucet"
    ]
  },
  {
    "module": "m3",
    "level": "menengah",
    "title": "Modul 3 · Menengah: membuat, menandatangani, dan menyiarkan transaksi",
    "checklistIds": [
      "c-field",
      "c-txid",
      "c-fee",
      "c-change",
      "c-sighash",
      "c-siar"
    ],
    "exerciseIds": [
      "e-decode",
      "e-susun",
      "e-salah",
      "e-vsize",
      "e-nyata"
    ]
  },
  {
    "module": "m3",
    "level": "mahir",
    "title": "Modul 3 · Mahir: ukuran, fee, coin selection, RBF/CPFP, dan status transaksi",
    "checklistIds": [
      "c-vsize",
      "c-pasar",
      "c-dust",
      "c-select",
      "c-rbf",
      "c-cpfp",
      "c-status"
    ],
    "exerciseIds": [
      "e-size",
      "e-fee",
      "e-koin",
      "e-rbf",
      "e-cpfp",
      "e-lacak"
    ]
  },
  {
    "module": "m3",
    "level": "expert",
    "title": "Modul 3 · Expert: PSBT, sighash BIP143, multisig, dan node regtest sendiri",
    "checklistIds": [
      "c-roles",
      "c-nokey",
      "c-sighash",
      "c-multisig",
      "c-node",
      "c-verif"
    ],
    "exerciseIds": [
      "e-psbt",
      "e-skema",
      "e-sighash",
      "e-bip143",
      "e-regtest",
      "e-node"
    ]
  },
  {
    "module": "m4",
    "level": "pemula",
    "title": "Modul 4 · Pemula: membaca harga dan menghitung DCA",
    "checklistIds": [
      "c-sumber",
      "c-pipeline",
      "c-persen",
      "c-dca",
      "c-batas"
    ],
    "exerciseIds": [
      "e-log",
      "e-baca",
      "e-dca",
      "e-geser",
      "e-tangan"
    ]
  },
  {
    "module": "m4",
    "level": "menengah",
    "title": "Modul 4 · Menengah: pipeline data, Rupiah, dan DCA vs lump sum",
    "checklistIds": [
      "c-pipeline",
      "c-ratelimit",
      "c-sqlite",
      "c-refresh",
      "c-rupiah",
      "c-lumpsum"
    ],
    "exerciseIds": [
      "e-jejak",
      "e-ttl",
      "e-sqlite",
      "e-kurs",
      "e-banding",
      "e-rupiah"
    ]
  },
  {
    "module": "m4",
    "level": "mahir",
    "title": "Modul 4 · Mahir: metrik risiko, korelasi, dan backtest yang jujur",
    "checklistIds": [
      "c-log",
      "c-vol",
      "c-mdd",
      "c-sharpe",
      "c-korelasi",
      "c-backtest"
    ],
    "exerciseIds": [
      "e-log",
      "e-mdd",
      "e-ekor",
      "e-sharpe",
      "e-lookahead",
      "e-fee"
    ]
  },
  {
    "module": "m4",
    "level": "expert",
    "title": "Modul 4 · Expert: Monte Carlo, sensitivitas, overfitting, dan data on-chain",
    "checklistIds": [
      "c-mc",
      "c-tren",
      "c-kipas",
      "c-sens",
      "c-snoop",
      "c-onchain"
    ],
    "exerciseIds": [
      "e-mc-tangan",
      "e-mc-tren",
      "e-mc-benih",
      "e-sens",
      "e-overfit",
      "e-onchain"
    ]
  }
];
