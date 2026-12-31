import "server-only";
import { cache } from "react";
import { closeOn, type Listing } from "@/modules/money/lib/market/yahoo";
import { HALF_DAY_MS, keptListings, loadMarket, loadSeries } from "@/modules/money/lib/market/store";
import {
  expectedDividends,
  guessType,
  inIndex,
  levelsOn,
  movers,
  rateWhenBought,
  slices,
  typeKey,
  type AssetType,
  type Part,
  type Slice,
} from "@/modules/money/lib/portfolio";
import { loadInvestments, recentPrices, type Investments } from "@/modules/money/store";

// What the Investments screen needs from outside the broker: an index to compare
// with, past exchange rates, and what each holding is and pays. The screen
// draws without it, and each part says what it can when Yahoo doesn't answer.

/** A fund that follows the shares of the whole world and keeps its dividends, so its price is its return. */
const INDEX = { symbol: "VWRA.L", currency: "USD" };
/** How many holdings are looked up at the same time. */
const AT_ONCE = 4;

/** What one unit of a currency was worth in another. */
const pair = cache((from: string, to: string) => loadSeries(`${from}${to}=X`, to));

export type Comparison = {
  /** The index's return up to each day of the history. */
  returns: number[];
  /** What the person has, less what the same deposits would be worth in the index. */
  difference: number;
};

export async function compareWithIndex(data: Investments): Promise<Comparison | null> {
  const { history, currency } = data;
  if (history.length < 2) return null;
  const same = currency === INDEX.currency;
  const [index, rate] = await Promise.all([loadSeries(INDEX.symbol, INDEX.currency), same ? null : pair(INDEX.currency, currency)]);
  const days = history.map((h) => h.date);
  const prices = index && levelsOn(days, index.closes);
  const rates = same ? days.map(() => 1) : rate && levelsOn(days, rate.closes);
  if (!prices || !rates) return null;
  const levels = prices.map((p, i) => p * rates[i]);
  const values = history.map((h) => ({ day: h.date, value: h.value }));
  return {
    returns: levels.map((l) => l / levels[0] - 1),
    difference: data.value - inIndex(values, new Map(data.moved.map((m) => [m.day, m.amount])), levels),
  };
}

export type CurrencyEffect = { total: number; by: { currency: string; amount: number }[]; unknown: string[] };

/** Whether any of it is in another currency than the person's. */
export const isAbroad = (data: Investments) => data.holdings.some((h) => h.currency !== data.currency);

/** What exchange rates added to what is held or took off it, since it was bought. */
export async function loadCurrencyEffect(data: Investments): Promise<CurrencyEffect> {
  const abroad = data.holdings.filter((h) => h.currency !== data.currency && h.cost !== null);
  const currencies = [...new Set(abroad.map((h) => h.currency))];
  const past = new Map(await Promise.all(currencies.map(async (c) => [c, await pair(c, data.currency)] as const)));
  const by = new Map<string, number>();
  const unknown: string[] = [];
  for (const h of abroad) {
    const closes = past.get(h.currency)?.closes ?? [];
    const then = rateWhenBought(h.bought, h.quantity, (day) => closeOn(closes, day)?.[1] ?? null);
    if (then === null || !h.rate) unknown.push(h.symbol);
    else by.set(h.currency, (by.get(h.currency) ?? 0) + h.cost! * (1 - then / h.rate));
  }
  const rows = [...by].map(([currency, amount]) => ({ currency, amount })).sort((a, b) => b.amount - a.amount);
  return { total: rows.reduce((sum, r) => sum + r.amount, 0), by: rows, unknown };
}

const look = cache(async (symbol: string, currency: string, day: string, price: number): Promise<Listing | null> => {
  const market = await loadMarket({ symbol, currency, day, price }, HALF_DAY_MS);
  return market.state === "found" ? market.listing : null;
});

/** Each holding's listing, by its id. */
const listings = cache(async (data: Investments): Promise<Map<string, Listing | null>> => {
  const found = new Map<string, Listing | null>();
  const waiting = [...data.holdings];
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (let h = waiting.shift(); h; h = waiting.shift()) found.set(h.id, await look(h.symbol, h.currency, h.day, h.price));
    }),
  );
  return found;
});

export type AllocationSlices = Record<"type" | "currency" | "holding", Slice[]>;
export type TypedHolding = { key: string; symbol: string; name: string; type: AssetType };

/** Each holding's type: the one the person set, else a guess from what it is called. */
function typed(data: Investments, known: Map<string, Listing | null>): TypedHolding[] {
  return data.holdings.map((h) => ({
    key: typeKey(h),
    symbol: h.symbol,
    name: h.name,
    type: data.allocation.types[typeKey(h)] ?? guessType(h.name, known.get(h.id)?.name, known.get(h.id)?.sector),
  }));
}
export const loadTypes = async (data: Investments, sampled: boolean) => typed(data, sampled ? new Map() : await listings(data));

export function allocationOf(data: Investments, types: TypedHolding[]): AllocationSlices {
  const parts: Part[] = [
    ...data.holdings.map((h, i) => ({ type: types[i].type, currency: h.currency, name: h.symbol, value: h.value })),
    ...data.rest.map((r) => ({ type: r.cash ? ("Cash" as const) : ("Other" as const), currency: r.currency, name: r.name, value: r.value })),
  ];
  return { type: slices(parts, "type", data.allocation.targets), currency: slices(parts, "currency"), holding: slices(parts, "name") };
}
/** The same before anything has been looked up. */
export const roughAllocation = (data: Investments) => allocationOf(data, typed(data, new Map()));

export async function loadExpectedDividends(data: Investments, today: string) {
  const known = await listings(data);
  return {
    ...expectedDividends(
      data.holdings.map((h) => ({ symbol: h.symbol, quantity: h.quantity, rate: h.rate, dividends: known.get(h.id)?.dividends ?? [] })),
      today,
    ),
    unknown: data.holdings.filter((h) => !known.get(h.id)).map((h) => h.symbol),
  };
}

// -------------------------------------------------------------------- home

/** As many points as a small line can show. */
const HOME_POINTS = 60;

/** For the Investments cards on Home. Only what is stored, so that Home never waits for Yahoo. */
export async function loadHomeInvestments(userId: string, today: string) {
  const [data, prices] = await Promise.all([loadInvestments(userId, today, 365), recentPrices(userId, today)]);
  const kept = await keptListings(data.holdings.map((h) => h.symbol));
  const { history } = data;
  const step = Math.max(1, (history.length - 1) / (HOME_POINTS - 1));
  return {
    currency: data.currency,
    value: data.value,
    connected: data.brokers.connected,
    /** The first day of the return. Null when nothing is known yet. */
    since: history[0]?.date ?? null,
    points: Array.from({ length: Math.min(HOME_POINTS, history.length) }, (_, i) => history[Math.round(i * step)].return),
    movers: movers(prices),
    mix: allocationOf(data, typed(data, new Map(data.holdings.map((h) => [h.id, kept.get(typeKey(h)) ?? null])))).type,
  };
}
export type HomeInvestments = Awaited<ReturnType<typeof loadHomeInvestments>>;
