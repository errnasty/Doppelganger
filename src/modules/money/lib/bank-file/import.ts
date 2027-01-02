// Puts a bank file's transactions into an account, once each however many files
// have them. The file is read for each import and never stored.
import { createHash } from "node:crypto";
import { and, arrayOverlaps, desc, eq, gte, inArray, isNotNull, like, lte, ne, notLike, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import type { Tx } from "@/lib/db/hold";
import { addDays } from "@/lib/days";
import {
  accountBalances,
  accounts,
  emailIngestLog,
  statementImports,
  transactions,
  keptSplit,
} from "@/modules/money/db/schema";
import { classifier } from "@/modules/money/lib/filing";
import { holdPayments, linkTransfers } from "@/modules/money/lib/transfers/link";
import { report } from "@/lib/problems/report";
import { assertAccount, MoneyError } from "@/modules/money/store";
import { alreadyHere, type Held } from "./match";
import type { Statement, StatementRow } from "./read";

export type Imported = {
  /** Null when there was nothing to add. */
  id: string | null;
  added: number;
  here: number;
  toReview: number;
  /** Filed by the app's own rules. */
  filed: number;
  /** Moves between the person's own accounts that were found. */
  moves: number;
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

/** Fewer lines than this may well be the same in two accounts: a month's interest, say. */
const TELLING = 3;

/** The other account that has most of this file already, if one does. */
async function accountWith(tx: Tx, userId: string, accountId: string, keys: string[]): Promise<string | null> {
  const mine = `file:${accountId}:`;
  const lines = keys.map((k) => k.slice(mine.length));
  const [most] = await tx
    .select({ name: accounts.name, n: sql<number>`count(*)::int` })
    .from(transactions)
    .innerJoin(accounts, eq(accounts.id, transactions.accountId))
    .where(
      and(
        eq(transactions.userId, userId),
        ne(transactions.accountId, accountId),
        like(transactions.externalId, "file:%"),
        notLike(transactions.externalId, `${mine}%`),
        inArray(sql`substr(${transactions.externalId}, ${mine.length + 1}::int)`, lines),
      ),
    )
    .groupBy(accounts.id)
    .orderBy(desc(sql`count(*)`))
    .limit(1);
  return most && most.n >= TELLING && most.n * 2 >= keys.length ? most.name : null;
}

export async function importStatement(userId: string, accountId: string, file: Statement): Promise<Imported> {
  const named = await assertAccount(userId, accountId);
  if (file.currency && file.currency !== named.currency) {
    throw new MoneyError(`This file is in ${file.currency}, but ${named.name} is in ${named.currency}.`);
  }
  const classify = await classifier(userId);
  const keys = keysFor(accountId, file.rows);
  const days = file.rows.map((r) => r.day).sort();

  const done = await db.transaction(async (tx) => {
    // One file at a time for a person, so two taps can't both add it, also to
    // two accounts. An alert for this account waits for it too (email/ingest.ts).
    await holdPayments(tx, userId);
    const [account] = await tx.select().from(accounts).where(and(eq(accounts.id, accountId), eq(accounts.userId, userId))).for("update");
    if (!account) throw new MoneyError("That account no longer exists.");
    const other = await accountWith(tx, userId, accountId, keys);
    if (other) {
      throw new MoneyError(`These payments are already in ${other}. Adding them to ${account.name} too would count them twice.`);
    }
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
        .set({ amount, friendsPart: keptSplit(amount), needsReview: sql`${transactions.categoryId} is null` })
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
      const { merchant, categoryId, guessed } = classify(row);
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
        filedByApp: guessed,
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
    const matchedKeys = new Map([...matched].map(([i, id]) => [fresh[i].key, id]));
    await settleEmails(tx, userId, file, keys, matchedKeys);

    if (!values.length) await tx.delete(statementImports).where(eq(statementImports.id, id));
    return {
      id: values.length ? id : null,
      added: values.length,
      here: file.rows.length - values.length,
      toReview: values.filter((v) => v.needsReview).length,
      filed: values.filter((v) => v.filedByApp).length,
      moves: 0,
      balance,
      endings,
    };
  });
  if (!done.id) return done;
  try {
    const moves = await linkTransfers(userId, days[0], days.at(-1)!);
    if (!moves) return done;
    // A move needs no category from its owner any more.
    const [left] = await db
      .select({
        toReview: sql<number>`(count(*) filter (where ${transactions.needsReview}))::int`,
        filed: sql<number>`(count(*) filter (where ${transactions.filedByApp}))::int`,
      })
      .from(transactions)
      .where(and(eq(transactions.userId, userId), eq(transactions.importId, done.id), eq(transactions.source, "file")));
    return { ...done, ...left, moves };
  } catch (err) {
    // The payments are in. The daily look finds the moves later.
    report("Linking a file's transfers", err);
    return done;
  }
}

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
async function settleEmails(tx: Tx, userId: string, file: Statement, keys: string[], matched: Map<string, string>) {
  const waiting = await tx
    .select({ id: emailIngestLog.id, parsed: emailIngestLog.parsed })
    .from(emailIngestLog)
    .where(and(eq(emailIngestLog.userId, userId), eq(emailIngestLog.status, "waiting")));
  const held = waiting.flatMap(({ id, parsed: p }): Held[] =>
    p?.last4 && file.endings.includes(p.last4)
      ? [{ id, day: p.day, amount: p.amount, originalAmount: p.amount, originalCurrency: p.currency, merchant: p.description, source: "email" }]
      : [],
  );
  const found = [...alreadyHere(file.rows, held)].map(([i, emailId]) => ({ key: keys[i], emailId }));
  if (!found.length) return;
  const rows = await tx
    .select({ id: transactions.id, key: transactions.externalId })
    .from(transactions)
    .where(and(eq(transactions.userId, userId), inArray(transactions.externalId, found.map((f) => f.key))));
  const byKey = new Map([...rows.map((r) => [r.key ?? "", r.id] as const), ...matched]);
  for (const { key, emailId } of found) {
    await tx
      .update(emailIngestLog)
      .set({ status: "here", excerpt: null, transactionId: byKey.get(key) ?? null })
      .where(and(eq(emailIngestLog.userId, userId), eq(emailIngestLog.id, emailId)));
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
    .innerJoin(transactions, and(eq(transactions.importId, statementImports.id), eq(transactions.source, "file")))
    .where(eq(statementImports.userId, userId))
    .groupBy(statementImports.id, accounts.name)
    .orderBy(desc(statementImports.createdAt))
    .limit(20);
}

/**
 * Takes an import back: its transactions, the balance it set and the endings it
 * taught. Alerts that had left their payment to the file wait for their owner again.
 */
export async function undoImport(userId: string, id: string) {
  await db.transaction(async (tx) => {
    await holdPayments(tx, userId);
    await tx
      .update(emailIngestLog)
      .set({ status: "waiting", transactionId: null })
      .where(
        and(
          eq(emailIngestLog.userId, userId),
          eq(emailIngestLog.status, "here"),
          isNotNull(emailIngestLog.parsed),
          inArray(
            emailIngestLog.transactionId,
            tx
              .select({ id: transactions.id })
              .from(transactions)
              .where(and(eq(transactions.userId, userId), eq(transactions.importId, id))),
          ),
        ),
      );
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
      const [account] = await tx.select({ last4: accounts.last4 }).from(accounts).where(eq(accounts.id, accountId)).for("update");
      await tx
        .update(accounts)
        .set({ last4: account.last4.filter((e) => !endings.includes(e)) })
        .where(eq(accounts.id, accountId));
    }
  });
}
