import "server-only";
import { eq, getTableColumns } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import { db } from "@/lib/db";

/** What one part of the app gives its owner: a name for each list, and how to read it. */
export type ExportParts = Record<string, () => Promise<unknown>>;

type Owned = PgTable & { userId: PgColumn };

/** Everything in a table that belongs to one person, without the columns in `leaveOut`. */
export function rowsOf<T extends Owned>(table: T, userId: string, leaveOut: string[] = []) {
  const columns = Object.fromEntries(
    Object.entries(getTableColumns(table)).filter(([name]) => name !== "userId" && !leaveOut.includes(name)),
  );
  return () => db.select(columns).from(table as PgTable).where(eq(table.userId, userId));
}
