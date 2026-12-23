import { addDays } from "@/lib/days";
import { closeOn, SAME_WITHIN, type Close, type Listing } from "./yahoo";

// What the holding screen says about a listing, worked out from Yahoo's prices
// and held against the broker's.

export type Check = {
  /** The broker's day, and Yahoo's price on it. */
  day: string;
  price: number;
  /** Yahoo's against the broker's, as a share. */
  off: number;
  agrees: "yes" | "nearly" | "no";
};

/** Closing prices differ a little by when each was taken. */
const EQUAL_WITHIN = 0.005;

/** Yahoo's price on the day the broker reported, against the broker's. */
export function check(closes: Close[], day: string, price: number): Check | null {
  const then = closeOn(closes, day);
  if (!then || !price) return null;
  const off = then[1] / price - 1;
  const far = Math.abs(off);
  return { day, price: then[1], off, agrees: far <= EQUAL_WITHIN ? "yes" : far <= SAME_WITHIN ? "nearly" : "no" };
}

const PERIODS = [
  ["1 month", 30],
  ["1 year", 365],
  ["5 years", 5 * 365],
] as const;

/** How far the price has moved over each period it is known for. */
export function moves({ closes, price }: Pick<Listing, "closes" | "price">, today: string): { label: string; share: number }[] {
  const first = closes[0]?.[0];
  return PERIODS.flatMap(([label, days]) => {
    const from = addDays(today, -days);
    // Up to ten days short is still "1 year": Yahoo's own year starts on a trading day.
    const then = closeOn(closes, from) ?? (first && first <= addDays(from, 10) ? closes[0] : null);
    return then ? [{ label, share: price / then[1] - 1 }] : [];
  });
}

/** What a share paid in the last twelve months, and that as a share of today's price. */
export function yearOfDividends({ dividends, price }: Pick<Listing, "dividends" | "price">, today: string) {
  const from = addDays(today, -365);
  const paid = dividends.filter(([day]) => day > from).reduce((sum, [, amount]) => sum + amount, 0);
  return { paid, share: paid / price };
}

/** Where the price is between the lowest and the highest of the last 52 weeks, from 0 to 100. */
export function placeInYear({ low, high, price }: Pick<Listing, "low" | "high" | "price">): number | null {
  if (low === null || high === null || high <= low) return null;
  return Math.min(100, Math.max(0, ((price - low) / (high - low)) * 100));
}

export const SPANS = { "3m": 91, "1y": 365, "5y": 5 * 366 } as const;
export type Span = keyof typeof SPANS;
export const isSpan = (s: unknown): s is Span => typeof s === "string" && s in SPANS;
