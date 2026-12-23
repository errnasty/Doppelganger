import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { report } from "@/lib/problems/report";
import { marketData } from "@/modules/money/db/schema";
import { findListing, refreshListing, type Listing } from "./yahoo";

/** Prices are asked for again after this long, and something not found after a day. */
const FRESH_MS = 60 * 60_000;
const LOOK_AGAIN_MS = 24 * FRESH_MS;

export type Market = { state: "found"; listing: Listing; checkedAt: Date } | { state: "unknown" } | { state: "unreachable" };

/**
 * What Yahoo Finance knows about a holding. Kept for an hour, for everyone who
 * holds it. If Yahoo doesn't answer, what it said last time.
 */
export async function loadMarket(asked: { symbol: string; currency: string; day: string; price: number }): Promise<Market> {
  const { symbol, currency } = asked;
  const which = and(eq(marketData.symbol, symbol), eq(marketData.currency, currency));
  const [kept] = await db.select().from(marketData).where(which);
  const age = kept ? Date.now() - kept.checkedAt.getTime() : Infinity;
  const known = (data: Listing | null, checkedAt: Date): Market => (data ? { state: "found", listing: data, checkedAt } : { state: "unknown" });
  if (kept && age < (kept.data ? FRESH_MS : LOOK_AGAIN_MS)) return known(kept.data, kept.checkedAt);
  try {
    // A listing that has gone is looked for again, in case it moved exchange.
    const data = (kept?.data && (await refreshListing(kept.data))) || (await findListing(asked));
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
