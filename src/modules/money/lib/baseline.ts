import { median } from "@/modules/money/lib/insights";

/** How many full months a usual one is worked out from, at most. */
export const PAST_MONTHS = 6;

export type Usual = {
  /** What a usual month comes to. */
  amount: number;
  /** Paid for in half of the months or fewer, so this is its cost spread over all of them. */
  occasional: boolean;
};

/**
 * What a category usually costs a month. The middle month rather than the
 * average, so a holiday or a new phone doesn't raise it. Something paid for now
 * and then has no usual month: its average is what to put aside.
 */
export function usualOf(months: number[]): Usual | null {
  const spent = months.map((n) => Math.max(0, n));
  const active = spent.filter((n) => n > 0).length;
  if (!active) return null;
  const occasional = active * 2 <= spent.length;
  const amount = occasional ? spent.reduce((a, b) => a + b, 0) / spent.length : median(spent);
  return { amount: Math.round(amount * 100) / 100, occasional };
}

/** The steps a budget of about this size is set in. */
export const stepFor = (amount: number) => (amount < 100 ? 5 : amount < 1000 ? 10 : amount < 5000 ? 50 : 100);

/** A round budget that a usual month fits in. */
export const roundUp = (amount: number) => Math.ceil(amount / stepFor(amount)) * stepFor(amount);

/** One tap more or less, landing on round amounts. Never below nothing. */
export function nudge(limit: number, up: boolean): number {
  // Going down from 100 is a step of 5, not of 10.
  const step = stepFor(up ? limit : Math.max(0, limit - 0.01));
  return Math.max(0, up ? (Math.floor(limit / step) + 1) * step : (Math.ceil(limit / step) - 1) * step);
}
