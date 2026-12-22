import { money } from "@/modules/money/format";

// One holding's own history, put together from what IBKR's reports keep.

export type HoldingTrade = { day: string; side: "buy" | "sell"; quantity: number; price: number };
export type PricePoint = { date: string; value: number; label: string; marked: boolean };

export const shares = (n: number) => n.toLocaleString("en-GB", { maximumFractionDigits: 4 });

/**
 * Its price by day: what each report said, and before the first report the
 * prices the person traded at. A day with both keeps the report's price.
 */
export function priceHistory(
  reported: { day: string; price: number }[],
  trades: HoldingTrade[],
  currency: string,
): PricePoint[] {
  const priceOn = new Map(reported.map((r) => [r.day, r.price]));
  const tradesOn = Map.groupBy(trades, (t) => t.day);
  return [...new Set([...priceOn.keys(), ...tradesOn.keys()])].sort().map((day) => {
    const traded = tradesOn.get(day) ?? [];
    const quantity = traded.reduce((sum, t) => sum + t.quantity, 0);
    const value = priceOn.get(day) ?? traded.reduce((sum, t) => sum + t.price * t.quantity, 0) / quantity;
    const did = (["buy", "sell"] as const).flatMap((side) => {
      const n = traded.filter((t) => t.side === side).reduce((sum, t) => sum + t.quantity, 0);
      return n ? [`${side === "buy" ? "bought" : "sold"} ${shares(n)}`] : [];
    });
    return { date: day, value, label: [money(value, currency), ...did].join(", "), marked: traded.length > 0 };
  });
}

/**
 * The day the first share still held was bought, or null when the trades known
 * don't add up to what is held: older ones are missing.
 */
export function heldSince(trades: HoldingTrade[], quantity: number): string | null {
  let held = 0;
  let since: string | null = null;
  for (const t of [...trades].sort((a, b) => a.day.localeCompare(b.day))) {
    if (Math.abs(held) < 1e-6) since = t.day;
    held += t.side === "buy" ? t.quantity : -t.quantity;
  }
  return Math.abs(held - quantity) < 1e-6 ? since : null;
}

/** IBKR names the holding first: "VWRA(IE00BK5BQT80) CASH DIVIDEND USD 0.5 PER SHARE". */
export const isAbout = (description: string, symbol: string) => {
  const rest = description.toUpperCase().startsWith(symbol.toUpperCase()) ? description.slice(symbol.length) : null;
  return rest !== null && /^\s*\(/.test(rest);
};
