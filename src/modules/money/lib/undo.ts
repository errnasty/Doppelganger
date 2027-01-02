import { and, eq, inArray, or } from "drizzle-orm";
import { db } from "@/lib/db";
import { canSeal, open, seal } from "@/lib/secrets";
import { categories, emailIngestLog, transactions } from "@/modules/money/db/schema";
import { holdPayments, letGo } from "@/modules/money/lib/transfers/link";
import { MoneyError } from "@/modules/money/store";

/**
 * Undo for payments. Before a change, the payments are written down as they are
 * and handed to the person's browser, sealed: it can give them back, but not
 * read or alter them, and nobody else's session can open them.
 */

type Row = typeof transactions.$inferSelect;
type Kept = { rows: Row[]; emails: { id: string; transactionId: string }[] };

/** More than this at once is too much to carry back. */
const MOST = 200;
const contextOf = (userId: string) => `undo-payments:${userId}`;

/** What `putBack` needs to make these payments what they are now. Null when there's no undoing it. */
export async function writeDown(userId: string, ids: string[]): Promise<string | null> {
  if (!canSeal() || ids.length > MOST) return null;
  const [rows, emails] = await Promise.all([
    // The other side of a move changes with it.
    db.select().from(transactions).where(and(eq(transactions.userId, userId), or(inArray(transactions.id, ids), inArray(transactions.pairId, ids)))),
    db
      .select({ id: emailIngestLog.id, transactionId: emailIngestLog.transactionId })
      .from(emailIngestLog)
      .where(and(eq(emailIngestLog.userId, userId), inArray(emailIngestLog.transactionId, ids))),
  ]);
  return rows.length ? seal(JSON.stringify({ rows, emails }), contextOf(userId)) : null;
}

/** Makes the payments what they were, also the deleted ones. Returns their IDs. */
export async function putBack(userId: string, note: string): Promise<string[]> {
  let kept: Kept;
  try {
    kept = JSON.parse(open(note, contextOf(userId)));
  } catch {
    throw new MoneyError("That can't be undone any more.");
  }
  return db.transaction(async (tx) => {
    await holdPayments(tx, userId);
    const wanted = kept.rows.flatMap((r) => [r.categoryId, r.friendsCategoryId]).filter((c) => c !== null);
    const there = wanted.length
      ? await tx.select({ id: categories.id }).from(categories).where(and(eq(categories.userId, userId), inArray(categories.id, wanted)))
      : [];
    const all = kept.rows.map((r) => r.id);
    await letGo(tx, userId, all);
    const still = (id: string | null) => (there.some((c) => c.id === id) ? id : null);
    for (const { id, userId: _, createdAt, ...was } of kept.rows) {
      // A category may have been deleted since, and a split needs its own.
      const friendsCategoryId = still(was.friendsCategoryId);
      const values = {
        ...was,
        categoryId: still(was.categoryId),
        friendsCategoryId,
        friendsPart: friendsCategoryId ? was.friendsPart : null,
        pairId: was.pairId && all.includes(was.pairId) ? was.pairId : null,
      };
      const done = await tx
        .insert(transactions)
        .values({ id, userId, createdAt: new Date(createdAt), ...values })
        .onConflictDoUpdate({ target: transactions.id, set: values, setWhere: eq(transactions.userId, userId) })
        .returning({ id: transactions.id })
        .catch((err) => {
          // Its account was deleted, or the same bank payment came in again.
          throw new MoneyError("That can't be undone any more.", { cause: err });
        });
      if (!done.length) throw new MoneyError("That can't be undone any more.");
    }
    for (const e of kept.emails) {
      await tx
        .update(emailIngestLog)
        .set({ transactionId: e.transactionId })
        .where(and(eq(emailIngestLog.userId, userId), eq(emailIngestLog.id, e.id)));
    }
    return kept.rows.map((r) => r.id);
  });
}
