// Files transactions without asking: a rule first, then what the owner chose for
// the same place, then a guess from its name. All fixed rules; no AI sees them.
import { and, desc, eq, inArray, isNotNull, isNull, ne, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { accounts, categories, transactions } from "@/modules/money/db/schema";
import { guessCategory, type Guessable } from "@/modules/money/lib/bank-file/guess";
import { groupFiled } from "@/modules/money/lib/review";
import { matchRule, tidyMerchant } from "@/modules/money/lib/rules";
import { holdPayments, settleMoves } from "@/modules/money/lib/transfers/link";
import { assertCategory, listRules, MoneyError } from "@/modules/money/store";

export type Filed = { merchant: string; categoryId: string | null; /** Nobody has said this before. */ guessed: boolean };

/** Reads what this person has said so far, and answers for any number of transactions. */
export async function classifier(userId: string): Promise<(t: Guessable & { /** The place is no name, so what it was filed as last says nothing. */ unnamed?: boolean }) => Filed> {
  const [rules, mine, filed] = await Promise.all([
    listRules(userId),
    db.select({ id: categories.id, name: categories.name }).from(categories).where(eq(categories.userId, userId)),
    db
      .selectDistinctOn([sql`lower(${transactions.merchant})`], {
        place: sql<string>`lower(${transactions.merchant})`,
        categoryId: transactions.categoryId,
      })
      .from(transactions)
      .where(
        and(
          eq(transactions.userId, userId),
          eq(transactions.needsReview, false),
          // The app's own guesses are not an answer.
          eq(transactions.filedByApp, false),
          isNotNull(transactions.categoryId),
        ),
      )
      .orderBy(sql`lower(${transactions.merchant})`, desc(transactions.day), desc(transactions.createdAt)),
  ]);
  const named = new Map(mine.map((c) => [c.name.toLowerCase(), c.id]));
  const last = new Map(filed.map((f) => [f.place, f.categoryId]));
  return (t) => {
    const rule = matchRule(t.description, rules);
    const merchant = rule?.merchant ?? t.place;
    const said = rule?.categoryId ?? (t.unnamed ? null : last.get(merchant.toLowerCase())) ?? null;
    if (said) return { merchant, categoryId: said, guessed: false };
    if (t.unnamed) return { merchant, categoryId: null, guessed: false };
    const guess = guessCategory(t);
    const categoryId = (guess && named.get(guess.toLowerCase())) || null;
    return { merchant, categoryId, guessed: categoryId !== null };
  };
}

/** The name and category for one payment, by the bank's text for it. */
export async function classify(userId: string, name: string, amount: number, { paynow = false, unnamed = false } = {}): Promise<Filed> {
  // Worded as the bank's own files do, so both are filed alike.
  const description = paynow ? `PayNow ${amount > 0 ? "From" : "To"}: ${name}` : name;
  return (await classifier(userId))({ place: tidyMerchant(name), description, amount, unnamed });
}

/** An estimated amount still wants a look, whatever the category. */
const canFile = (userId: string) =>
  and(
    eq(transactions.userId, userId),
    eq(transactions.needsReview, true),
    isNull(transactions.categoryId),
    or(isNull(transactions.originalAmount), ne(transactions.source, "email")),
  );

/** What waits and could be filed now, by category. */
async function plan(userId: string): Promise<Map<string, string[]>> {
  const waiting = await db
    .select({
      id: transactions.id,
      place: transactions.merchant,
      description: transactions.description,
      amount: transactions.amount,
    })
    .from(transactions)
    .where(canFile(userId));
  const out = new Map<string, string[]>();
  if (!waiting.length) return out;
  const answer = await classifier(userId);
  for (const t of waiting) {
    const { categoryId } = answer(t);
    if (categoryId) out.set(categoryId, [...(out.get(categoryId) ?? []), t.id]);
  }
  return out;
}

export async function countFileable(userId: string): Promise<number> {
  return [...(await plan(userId)).values()].reduce((n, ids) => n + ids.length, 0);
}

/** Files everything waiting that can be, and says how many that was. */
export async function fileWaiting(userId: string): Promise<number> {
  const groups = await plan(userId);
  let n = 0;
  await db.transaction(async (tx) => {
    for (const [categoryId, ids] of groups) {
      const done = await tx
        .update(transactions)
        .set({ categoryId, needsReview: false, filedByApp: true })
        .where(and(canFile(userId), inArray(transactions.id, ids)))
        .returning({ id: transactions.id });
      n += done.length;
    }
  });
  return n;
}

const byApp = (userId: string) =>
  and(eq(transactions.userId, userId), eq(transactions.filedByApp, true), isNotNull(transactions.categoryId));

export async function countFiled(userId: string): Promise<number> {
  const [row] = await db.select({ n: sql<number>`count(*)::int` }).from(transactions).where(byApp(userId));
  return row.n;
}

/** What the app filed and nobody has checked, by category and place. */
export async function listFiled(userId: string) {
  const rows = await db
    .select({
      id: transactions.id,
      day: transactions.day,
      amount: transactions.amount,
      currency: accounts.currency,
      merchant: transactions.merchant,
      categoryId: sql<string>`${transactions.categoryId}`,
      category: categories.name,
    })
    .from(transactions)
    .innerJoin(accounts, eq(accounts.id, transactions.accountId))
    .innerJoin(categories, eq(categories.id, transactions.categoryId))
    .where(byApp(userId));
  return groupFiled(rows);
}

/** Moves one place to another category. That is an answer, so it counts next time. */
export async function refile(userId: string, ids: string[], categoryId: string) {
  await assertCategory(userId, categoryId);
  await db.transaction(async (tx) => {
    await holdPayments(tx, userId);
    const done = await tx
      .update(transactions)
      .set({ categoryId, filedByApp: false })
      .where(and(byApp(userId), inArray(transactions.id, ids)))
      .returning({ id: transactions.id });
    if (!done.length) throw new MoneyError("Those have already been checked or changed.");
    await settleMoves(tx, userId, done.map((d) => d.id));
  });
}

/** Everything the app filed was right. */
export async function acceptFiled(userId: string) {
  await db.update(transactions).set({ filedByApp: false }).where(byApp(userId));
}

/** Everything the app filed goes back to waiting. */
export async function unfile(userId: string) {
  await db.transaction(async (tx) => {
    await holdPayments(tx, userId);
    const back = await tx
      .update(transactions)
      .set({ categoryId: null, needsReview: true, filedByApp: false })
      .where(byApp(userId))
      .returning({ id: transactions.id });
    await settleMoves(tx, userId, back.map((b) => b.id));
  });
}
