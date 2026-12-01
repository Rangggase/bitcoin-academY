// Sesi bersama Modul 3 Pemula: koin yang sedang dipelajari, dipakai bersama oleh simulasi di Materi, visual 3D, dan zona
// Data. Hanya data PUBLIK (hasil baca alamat atau data contoh); hanya di memori tab.
import { sampleAddressData } from "../core/sample";
import { type AddressData, type Coin, type PaymentPlan, autoSelect, planPayment } from "../core/utxo";
import { MAX_COINS } from "../three/data/coins";
import type { CoinView } from "../three/data/levelViews";

export const coinId = (c: Coin) => `${c.txid}:${c.vout}`;

const initial = sampleAddressData();
const state = {
  data: initial as AddressData,
  picked: new Set<string>([coinId(initial.utxos[0])]),
  focus: null as string | null,
  pay: 30_000,
  fee: 500,
};

type Listener = (origin: string) => void;
const listeners = new Set<Listener>();
export function subscribeUtxo(f: Listener): () => void {
  listeners.add(f);
  return () => { listeners.delete(f); };
}
export function notifyUtxo(origin: string): void {
  for (const f of [...listeners]) f(origin);
}

export const utxoState = () => state;
/** Koin yang ditampilkan: terbesar dulu, maksimal MAX_COINS (alamat ramai bisa punya ratusan koin). */
export const shownCoins = (): Coin[] => [...state.data.utxos].sort((a, b) => b.value - a.value).slice(0, MAX_COINS);

export function setAddressData(d: AddressData, origin: string): void {
  state.data = d;
  state.focus = null;
  const first = shownCoins()[0];
  state.picked = new Set(first ? [coinId(first)] : []);
  notifyUtxo(origin);
}
export function resetToSample(origin: string): void {
  state.pay = 30_000;
  state.fee = 500;
  setAddressData(sampleAddressData(), origin);
}
export function togglePicked(id: string, origin: string): void {
  if (state.picked.has(id)) state.picked.delete(id);
  else state.picked.add(id);
  notifyUtxo(origin);
}
export function setFocus(id: string | null, origin: string): void {
  state.focus = state.focus === id ? null : id;
  notifyUtxo(origin);
}
export function autoPick(origin: string): void {
  const coins = shownCoins();
  state.picked = new Set(autoSelect(coins.map((c) => c.value), state.pay, state.fee).map((i) => coinId(coins[i])));
  notifyUtxo(origin);
}
export function setPayment(pay: number, fee: number, origin: string): void {
  state.pay = pay;
  state.fee = fee;
  notifyUtxo(origin);
}

export function currentPlan(): PaymentPlan {
  const coins = shownCoins();
  const sel = coins.map((c, i) => (state.picked.has(coinId(c)) ? i : -1)).filter((i) => i >= 0);
  return planPayment(coins.map((c) => c.value), sel, state.pay, state.fee);
}

/** Satu-satunya data yang dikirim ke canvas: nilai, konfirmasi, dan txid (semuanya publik). */
export function coinView(mode: CoinView["mode"]): CoinView {
  const p = currentPlan();
  return {
    kind: "coins", mode,
    focus: mode === "bayar" ? null : state.focus,
    coins: shownCoins().map((c) => ({ id: coinId(c), value: c.value, confirmations: c.confirmations, txid: c.txid })),
    picked: [...state.picked],
    plan: p.ok ? { payment: p.payment, change: p.change, fee: p.fee } : null,
  };
}
