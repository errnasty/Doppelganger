import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { report } from "@/lib/problems/report";
import { marketData } from "@/modules/money/db/schema";
import { findListing, openListing, refreshListing, type Listing } from "./yahoo";

/** Prices are asked for again after this long, and something not found after a day. */
const FRESH_MS = 60 * 60_000;
const LOOK_AGAIN_MS = 24 * FRESH_MS;
export const HALF_DAY_MS = 12 * FRESH_MS;

export type Market = { state: "found"; listing: Listing; checkedAt: Date } | { state: "unknown" } | { state: "unreachable" };

type Asked = { symbol: string; currency: string; day: string; price: number };

/**
 * What Yahoo Finance knows about a holding. Kept for an hour, for everyone who
 * holds it. If Yahoo doesn't answer, what it said last time.
 */
export const loadMarket = (asked: Asked, fresh = FRESH_MS) => load(asked, () => findListing(asked), fresh);

/** The same for something no broker reports, by Yahoo's own name for it. Its past is what matters, so half a day old will do. */
export async function loadSeries(symbol: string, currency: string): Promise<Listing | null> {
  const market = await load({ symbol, currency }, () => openListing(symbol, currency), HALF_DAY_MS);
  return market.state === "found" ? market.listing : null;
}

/** What is already kept about these symbols, by symbol and currency, without asking anyone. */
export async function keptListings(symbols: string[]): Promise<Map<string, Listing>> {
  if (!symbols.length) return new Map();
  const rows = await db.select().from(marketData).where(inArray(marketData.symbol, symbols));
  return new Map(rows.flatMap((r) => (r.data ? [[`${r.symbol}:${r.currency}`, r.data] as const] : [])));
}

async function load({ symbol, currency }: Pick<Asked, "symbol" | "currency">, find: () => Promise<Listing | null>, fresh: number): Promise<Market> {
  const which = and(eq(marketData.symbol, symbol), eq(marketData.currency, currency));
  const [kept] = await db.select().from(marketData).where(which);
  const age = kept ? Date.now() - kept.checkedAt.getTime() : Infinity;
  const known = (data: Listing | null, checkedAt: Date): Market => (data ? { state: "found", listing: data, checkedAt } : { state: "unknown" });
  if (kept && age < (kept.data ? fresh : LOOK_AGAIN_MS)) return known(kept.data, kept.checkedAt);
  try {
    // A listing that has gone is looked for again, in case it moved exchange.
    const data = (kept?.data && (await refreshListing(kept.data))) || (await find());
    const checkedAt = new Date();
    await db
      .insert(marketData)
      .values({ symbol, currency, data, checkedAt })
      .onConflictDoUpdate({
        target: [marketData.symbol, marketData.currency],
        set: { data: sql`excluded.data`, checkedAt: sql`excluded.checked_at` },
      });
    return known(data, checkedAt);
  } catch (err) {
    report("Yahoo Finance", err);
    return kept?.data ? known(kept.data, kept.checkedAt) : { state: "unreachable" };
  }
}
