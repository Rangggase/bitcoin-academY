// SIMULASI kanal pembayaran dua pihak (gagasan dasar Lightning, BOLT #2/#3/#5), sangat disederhanakan:
// tanpa fee, tanpa HTLC, satu kanal. Setiap pembayaran membuat “commitment” baru dan mencabut yang lama.
// Menyiarkan commitment yang sudah dicabut bisa dihukum: pihak lawan mengambil seluruh dana kanal.

export type Party = "alice" | "bob";
export const other = (p: Party): Party => (p === "alice" ? "bob" : "alice");

export interface Commitment {
  n: number; // nomor keadaan
  alice: number; // sat
  bob: number;
}

export interface ChannelClose {
  kind: "kooperatif" | "paksa" | "curang-dihukum" | "curang-lolos";
  by: Party;
  broadcastState: number;
  payout: Record<Party, number>;
  /** Blok tunggu sebelum pihak penutup bisa memakai dananya sendiri (to_self_delay). 0 untuk tutup kooperatif. */
  delayFor: Party | null;
  delayBlocks: number;
  onchainTx: number; // jumlah transaksi on-chain untuk menutup (tidak termasuk pembukaan)
}

export interface Channel {
  capacity: number;
  states: Commitment[]; // states[i].n === i; yang terakhir = berlaku, sisanya dicabut
  payments: number;
  closed: ChannelClose | null;
  toSelfDelay: number;
}

export function openChannel(funder: Party, capacity: number, toSelfDelay = 144): Channel {
  if (!Number.isInteger(capacity) || capacity <= 0) throw new Error("kapasitas harus bilangan bulat positif (sat)");
  const first: Commitment = { n: 0, alice: funder === "alice" ? capacity : 0, bob: funder === "bob" ? capacity : 0 };
  return { capacity, states: [first], payments: 0, closed: null, toSelfDelay };
}

export const current = (c: Channel) => c.states[c.states.length - 1];

/** Bayar lewat kanal: tidak ada transaksi on-chain, hanya commitment baru yang ditandatangani kedua pihak. */
export function pay(c: Channel, from: Party, amount: number): Commitment {
  if (c.closed) throw new Error("kanal sudah ditutup");
  if (!Number.isInteger(amount) || amount <= 0) throw new Error("jumlah harus bilangan bulat positif (sat)");
  const cur = current(c);
  if (cur[from] < amount) throw new Error(`saldo ${from} di kanal tidak cukup (${cur[from]} sat)`);
  const next: Commitment = { n: cur.n + 1, alice: cur.alice, bob: cur.bob };
  next[from] -= amount;
  next[other(from)] += amount;
  c.states.push(next);
  c.payments++;
  return next;
}

export function closeCooperative(c: Channel, by: Party): ChannelClose {
  if (c.closed) throw new Error("kanal sudah ditutup");
  const s = current(c);
  c.closed = { kind: "kooperatif", by, broadcastState: s.n, payout: { alice: s.alice, bob: s.bob }, delayFor: null, delayBlocks: 0, onchainTx: 1 };
  return c.closed;
}

/**
 * Tutup sepihak dengan menyiarkan commitment nomor `stateN`. Jika itu keadaan terakhir: dana pihak lawan langsung
 * cair, dana penutup tertahan to_self_delay blok. Jika keadaan lama (sudah dicabut): pihak lawan yang memantau
 * (sendiri atau lewat watchtower) memakai kunci pencabutan dan mengambil SEMUA dana; jika tidak ada yang memantau
 * selama masa tunggu, kecurangan lolos.
 */
export function forceClose(c: Channel, by: Party, stateN: number, counterpartyWatching: boolean): ChannelClose {
  if (c.closed) throw new Error("kanal sudah ditutup");
  const s = c.states[stateN];
  if (!s) throw new Error("keadaan tidak ada");
  const latest = stateN === current(c).n;
  const victim = other(by);
  let close: ChannelClose;
  if (latest) {
    close = { kind: "paksa", by, broadcastState: stateN, payout: { alice: s.alice, bob: s.bob }, delayFor: by, delayBlocks: c.toSelfDelay, onchainTx: 2 };
  } else if (counterpartyWatching) {
    const payout = { alice: 0, bob: 0 };
    payout[victim] = c.capacity;
    close = { kind: "curang-dihukum", by, broadcastState: stateN, payout, delayFor: by, delayBlocks: c.toSelfDelay, onchainTx: 2 };
  } else {
    close = { kind: "curang-lolos", by, broadcastState: stateN, payout: { alice: s.alice, bob: s.bob }, delayFor: by, delayBlocks: c.toSelfDelay, onchainTx: 2 };
  }
  c.closed = close;
  return close;
}

/** Keuntungan/kerugian pihak dibanding keadaan terakhir yang sah. */
export function deltaVsLatest(c: Channel): Record<Party, number> {
  if (!c.closed) return { alice: 0, bob: 0 };
  const s = current(c);
  return { alice: c.closed.payout.alice - s.alice, bob: c.closed.payout.bob - s.bob };
}
