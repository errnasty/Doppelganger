import { sql } from "drizzle-orm";
import { db } from "@/lib/db";

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * One at a time for the same `what`: a second change waits here until the first
 * one's transaction is over, and so sees what it did. Name whose it is as well
 * ("files:<user id>"), or everyone waits for everyone. For where there is no row
 * to lock, or several. Never ask another service while holding one.
 */
export const holdOn = (tx: Tx, what: string) => tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${what}, 0))`);
