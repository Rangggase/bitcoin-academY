// Tata letak pohon derivasi BIP32 untuk visual Modul 2 Menengah. Murni, tanpa kunci: hanya struktur jalur
// m / purpose' / coin' / account' / change / index. Hanya cabang terpilih yang "tumbuh" penuh; cabang lain tampil
// sebagai tunas redup agar pohon tetap terbaca.

export const HD_PURPOSES = [44, 49, 84, 86] as const;
export const PURPOSE_NAME: Record<number, string> = { 44: "BIP44 · P2PKH", 49: "BIP49 · P2SH-P2WPKH", 84: "BIP84 · P2WPKH", 86: "BIP86 · P2TR" };

export interface HdSelection { purpose: number; account: number; change: 0 | 1; leaves: number; selectedLeaf: number }

export type HdLevel = "master" | "purpose" | "coin" | "account" | "change" | "index";
export interface HdNode {
  id: string; // mis. "m/84'/1'/0'/0/3"
  level: HdLevel;
  segment: string; // "84'", "0", "m"
  hardened: boolean;
  x: number;
  y: number;
  parent: string | null;
  onPath: boolean; // bagian jalur terpilih (menyala)
  stub: boolean; // cabang tidak terpilih (tunas redup)
  leafIndex: number | null;
}

const LEVEL_Y: Record<HdLevel, number> = { master: 5, purpose: 3.6, coin: 2.3, account: 1, change: -0.3, index: -1.9 };

/** Node pohon untuk pilihan saat ini. Leaf = alamat (index) pada rantai change terpilih. */
export function hdLayout(sel: HdSelection, accounts = 2): HdNode[] {
  if (!HD_PURPOSES.includes(sel.purpose as (typeof HD_PURPOSES)[number])) throw new Error("purpose tidak didukung");
  if (sel.leaves < 1 || sel.leaves > 10) throw new Error("jumlah alamat 1–10");
  const out: HdNode[] = [];
  const add = (n: Omit<HdNode, "leafIndex"> & { leafIndex?: number | null }) => { out.push({ leafIndex: null, ...n }); return n.id; };
  const root = add({ id: "m", level: "master", segment: "m", hardened: false, x: 0, y: LEVEL_Y.master, parent: null, onPath: true, stub: false });
  const pSpacing = 2.6;
  HD_PURPOSES.forEach((p, i) => {
    const x = (i - (HD_PURPOSES.length - 1) / 2) * pSpacing;
    const chosen = p === sel.purpose;
    const pid = add({ id: `m/${p}'`, level: "purpose", segment: `${p}'`, hardened: true, x, y: LEVEL_Y.purpose, parent: root, onPath: chosen, stub: !chosen });
    if (!chosen) return;
    const cid = add({ id: `${pid}/1'`, level: "coin", segment: "1'", hardened: true, x, y: LEVEL_Y.coin, parent: pid, onPath: true, stub: false });
    for (let a = 0; a < accounts; a++) {
      const ax = x + (a - (accounts - 1) / 2) * 2.2;
      const aChosen = a === sel.account;
      const aid = add({ id: `${cid}/${a}'`, level: "account", segment: `${a}'`, hardened: true, x: ax, y: LEVEL_Y.account, parent: cid, onPath: aChosen, stub: !aChosen });
      if (!aChosen) continue;
      for (const ch of [0, 1] as const) {
        const chx = ax + (ch - 0.5) * 2.4;
        const cChosen = ch === sel.change;
        const chid = add({ id: `${aid}/${ch}`, level: "change", segment: String(ch), hardened: false, x: chx, y: LEVEL_Y.change, parent: aid, onPath: cChosen, stub: !cChosen });
        if (!cChosen) continue;
        for (let k = 0; k < sel.leaves; k++) {
          const lx = chx + (k - (sel.leaves - 1) / 2) * 0.75;
          add({ id: `${chid}/${k}`, level: "index", segment: String(k), hardened: false, x: lx, y: LEVEL_Y.index - (k % 2) * 0.35, parent: chid, onPath: k === sel.selectedLeaf, stub: false, leafIndex: k });
        }
      }
    }
  });
  return out;
}

/** Jalur teks node terpilih, dan batas xpub: di bawah tingkat akun semua kunci bisa diturunkan dari kunci PUBLIK. */
export function selectedPath(sel: HdSelection): string {
  return `m/${sel.purpose}'/1'/${sel.account}'/${sel.change}/${sel.selectedLeaf}`;
}
export const XPUB_LEVEL: HdLevel = "account";
