// Puts a bank file's transactions into an account, once each however many files
// have them. The file is read for each import and never stored.
import { createHash } from "node:crypto";
import { and, arrayOverlaps, desc, eq, gte, inArray, like, lte, ne, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { addDays } from "@/lib/days";
import {
  accountBalances,
  accounts,
  categories,
  emailIngestLog,
  statementImports,
  transactions,
} from "@/modules/money/db/schema";
import { matchRule } from "@/modules/money/lib/rules";
import { assertAccount, listRules, MoneyError } from "@/modules/money/store";
import { guessCategory } from "./guess";
import { alreadyHere, type Held } from "./match";
import type { Statement, StatementRow } from "./read";

export type Imported = {
  /** Null when there was nothing to add. */
  id: string | null;
  added: number;
  here: number;
  toReview: number;
  /** The balance the file set, when it knew one. */
  balance: { day: string; amount: number } | null;
  /** Endings the account learned, so alerts for them find it. */
  endings: string[];
};

const ENDINGS = 10;
const AT_ONCE = 500;

/** The same line gets the same key from every file; a repeat within one file is counted. */
function keysFor(accountId: string, rows: StatementRow[]): string[] {
  const seen = new Map<string, number>();
  return rows.map((r) => {
    const line = [r.posted, r.amount.toFixed(2), r.line].join("|");
    const n = (seen.get(line) ?? 0) + 1;
    seen.set(line, n);
    return `file:${accountId}:${createHash("sha256").update(line).digest("base64url").slice(0, 27)}:${n}`;
  });
}

/** Name and category for every row: a rule, else the last answer for that place, else a well-known name. */
async function classifier(userId: string) {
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
          sql`${transactions.categoryId} is not null`,
        ),
      )
      .orderBy(sql`lower(${transactions.merchant})`, desc(transactions.day), desc(transactions.createdAt)),
  ]);
  const named = new Map(mine.map((c) => [c.name.toLowerCase(), c.id]));
  const last = new Map(filed.map((f) => [f.place, f.categoryId]));
  return (r: StatementRow) => {
    const rule = matchRule(r.description, rules);
    const merchant = rule?.merchant ?? r.place;
    const guess = guessCategory(r.place, r.code, r.amount);
    const categoryId =
      rule?.categoryId ?? last.get(merchant.toLowerCase()) ?? (guess ? named.get(guess.toLowerCase()) : null) ?? null;
    return { merchant, categoryId };
  };
}

export async function importStatement(userId: string, accountId: string, file: Statement): Promise<Imported> {
  const account = await assertAccount(userId, accountId);
  if (file.currency && file.currency !== account.currency) {
    throw new MoneyError(`This file is in ${file.currency}, but ${account.name} is in ${account.currency}.`);
  }
  const classify = await classifier(userId);
  const keys = keysFor(accountId, file.rows);
  const days = file.rows.map((r) => r.day).sort();

  return db.transaction(async (tx) => {
    // One file at a time for an account, so two taps can't both add it.
    await tx.select({ id: accounts.id }).from(accounts).where(eq(accounts.id, accountId)).for("update");
    const near = and(
      eq(transactions.userId, userId),
      eq(transactions.accountId, accountId),
      gte(transactions.day, addDays(days[0], -3)),
      lte(transactions.day, addDays(days.at(-1)!, 3)),
    );
    const [known, held] = await Promise.all([
      // By key alone: its owner may have changed the day or the account since.
      tx
        .select({ key: transactions.externalId })
        .from(transactions)
        .where(and(eq(transactions.userId, userId), like(transactions.externalId, `file:${accountId}:%`))),
      tx
        .select({
          id: transactions.id,
          day: transactions.day,
          amount: transactions.amount,
          originalAmount: transactions.originalAmount,
          originalCurrency: transactions.originalCurrency,
          merchant: transactions.merchant,
          source: transactions.source,
        })
        .from(transactions)
        .where(and(near, ne(transactions.source, "file"))),
    ]);
    const imported = new Set(known.map((k) => k.key));
    const fresh = file.rows.flatMap((row, i) => (imported.has(keys[i]) ? [] : [{ row, key: keys[i] }]));
    const matched = alreadyHere(fresh.map((f) => f.row), held);

    // An alert in another currency was booked at an estimate. The bank's file is exact.
    const amounts = new Map(held.map((h) => [h.id, h.amount]));
    for (const [i, id] of matched) {
      const { amount } = fresh[i].row;
      if (amounts.get(id) === amount) continue;
      await tx
        .update(transactions)
        .set({ amount, needsReview: sql`${transactions.categoryId} is null` })
        .where(and(eq(transactions.userId, userId), eq(transactions.id, id)));
    }

    const add = fresh.filter((_, i) => !matched.has(i));
    const endings = await newEndings(tx, userId, account, file.endings);
    if (endings.length) {
      await tx.update(accounts).set({ last4: [...account.last4, ...endings] }).where(eq(accounts.id, accountId));
    }
    const [{ id }] = await tx
      .insert(statementImports)
      .values({ userId, accountId, endings })
      .returning({ id: statementImports.id });
    const values = add.map(({ row, key }) => {
      const { merchant, categoryId } = classify(row);
      return {
        userId,
        accountId,
        day: row.day,
        amount: row.amount,
        originalAmount: row.original?.amount ?? null,
        originalCurrency: row.original?.currency ?? null,
        description: row.description,
        merchant,
        categoryId,
        source: "file" as const,
        externalId: key,
        needsReview: !categoryId,
        importId: id,
      };
    });
    for (let i = 0; i < values.length; i += AT_ONCE) {
      await tx.insert(transactions).values(values.slice(i, i + AT_ONCE));
    }

    // Its own balance is a fact about that day, unless the person set one for it.
    let balance: Imported["balance"] = null;
    if (file.balance && account.kind === "cash") {
      const { day, amount } = file.balance;
      const set = await tx
        .insert(accountBalances)
        .values({ userId, accountId, day, balance: amount })
        .onConflictDoNothing()
        .returning({ day: accountBalances.day });
      if (set.length) {
        balance = file.balance;
        await tx.update(statementImports).set({ balanceDay: day }).where(eq(statementImports.id, id));
      }
    }
    await settleEmails(tx, userId, file);

    if (!values.length) await tx.delete(statementImports).where(eq(statementImports.id, id));
    return {
      id: values.length ? id : null,
      added: values.length,
      here: file.rows.length - values.length,
      toReview: values.filter((v) => v.needsReview).length,
      balance,
      endings,
    };
  });
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Endings this account can take: new to it, and not another account's. */
async function newEndings(tx: Tx, userId: string, account: { id: string; last4: string[] }, found: string[]) {
  const unknown = found.filter((e) => !account.last4.includes(e));
  if (!unknown.length) return [];
  const others = await tx
    .select({ last4: accounts.last4 })
    .from(accounts)
    .where(and(eq(accounts.userId, userId), ne(accounts.id, account.id), arrayOverlaps(accounts.last4, unknown)));
  const taken = new Set(others.flatMap((o) => o.last4));
  return unknown.filter((e) => !taken.has(e)).slice(0, Math.max(0, ENDINGS - account.last4.length));
}

/** Alerts still waiting to be booked by hand, when the file has just brought the same payment. */
async function settleEmails(tx: Tx, userId: string, file: Statement) {
  const waiting = await tx
    .select({ id: emailIngestLog.id, parsed: emailIngestLog.parsed })
    .from(emailIngestLog)
    .where(and(eq(emailIngestLog.userId, userId), eq(emailIngestLog.status, "waiting")));
  const held = waiting.flatMap(({ id, parsed: p }): Held[] =>
    p?.last4 && file.endings.includes(p.last4)
      ? [{ id, day: p.day, amount: p.amount, originalAmount: p.amount, originalCurrency: p.currency, merchant: p.description, source: "email" }]
      : [],
  );
  const done = [...alreadyHere(file.rows, held).values()];
  if (done.length) {
    await tx
      .update(emailIngestLog)
      .set({ status: "dismissed", excerpt: null, parsed: null })
      .where(and(eq(emailIngestLog.userId, userId), inArray(emailIngestLog.id, done)));
  }
}

export type PastImport = Awaited<ReturnType<typeof listImports>>[number];

export async function listImports(userId: string) {
  return db
    .select({
      id: statementImports.id,
      account: accounts.name,
      added: sql<number>`count(${transactions.id})::int`,
      from: sql<string>`min(${transactions.day})::text`,
      to: sql<string>`max(${transactions.day})::text`,
    })
    .from(statementImports)
    .innerJoin(accounts, eq(accounts.id, statementImports.accountId))
    .innerJoin(transactions, eq(transactions.importId, statementImports.id))
    .where(eq(statementImports.userId, userId))
    .groupBy(statementImports.id, accounts.name)
    .orderBy(desc(statementImports.createdAt))
    .limit(20);
}

/** Takes an import back: its transactions, the balance it set and the endings it taught. */
export async function undoImport(userId: string, id: string) {
  await db.transaction(async (tx) => {
    const [gone] = await tx
      .delete(statementImports)
      .where(and(eq(statementImports.userId, userId), eq(statementImports.id, id)))
      .returning();
    if (!gone) throw new MoneyError("That import has already been removed.");
    const { accountId, balanceDay, endings } = gone;
    if (balanceDay) {
      await tx
        .delete(accountBalances)
        .where(and(eq(accountBalances.accountId, accountId), eq(accountBalances.day, balanceDay)));
    }
    if (endings.length) {
      const [account] = await tx.select({ last4: accounts.last4 }).from(accounts).where(eq(accounts.id, accountId));
      await tx
        .update(accounts)
        .set({ last4: account.last4.filter((e) => !endings.includes(e)) })
        .where(eq(accounts.id, accountId));
    }
  });
}
