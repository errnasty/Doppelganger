// Reads and writes for the Money tab. Every function takes the owner's ID,
// which callers get from the session, and every query filters on it.
import { z } from "zod";
import { and, asc, desc, eq, gt, gte, ilike, inArray, isNotNull, isNull, lt, lte, ne, notInArray, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/lib/db";
import { isDuplicate } from "@/lib/db/errors";
import type { Tx } from "@/lib/db/hold";
import { addDays, daysBetween, monthOf, monthStart } from "@/lib/days";
import {
  accountBalances,
  accounts,
  brokerConnections,
  budgetChanges,
  moomooConnections,
  tigerConnections,
  categories,
  emailIngestLog,
  holdingCosts,
  holdingDays,
  holdings,
  inboundAddresses,
  investmentFlows,
  keptSplit,
  moneySettings,
  paymentParts,
  rules,
  savingsGoals,
  trades,
  transactions,
  type AccountKind,
  type CategoryKind,
} from "@/modules/money/db/schema";
import { FRIENDS, isBroker } from "@/modules/money/lib/bank-file/guess";
import { dailyBalances, type Anchor } from "@/modules/money/lib/balances";
import { DAILY_DAYS, dailyGains, dailySpending, netSpent } from "@/modules/money/lib/daily";
import { waitingMoomoo } from "@/modules/money/lib/moomoo/sync";
import { waitingSignin } from "@/modules/money/lib/tiger/sync";
import { convert, loadRates } from "@/modules/money/lib/fx";
import { costFromTrades, heldSince, isAbout, priceHistory } from "@/modules/money/lib/holding";
import { amountIn } from "@/modules/money/lib/amount-search";
import { TEST_MINUTES } from "@/modules/money/lib/email/message";
import { PAST_MONTHS, roundUp, usualOf } from "@/modules/money/lib/baseline";
import { BILL_DAYS, billMatcher, findBills } from "@/modules/money/lib/bills";
import { insightsFor, periodOf, type Payment, type Period } from "@/modules/money/lib/insights";
import { shareOut } from "@/modules/money/lib/goals";
import {
  byDay,
  daily,
  HOLDING_TYPES,
  largestFall,
  lastYear,
  placeDeposits,
  returns,
  sales,
  TYPES,
  typeKey,
  type Allocation,
} from "@/modules/money/lib/portfolio";
import { groupReview, type Review } from "@/modules/money/lib/review";
import { waysToSave } from "@/modules/money/lib/saving";
import { countHalfMoves, deleteWithMove, holdPayments, learnEnding, settleMoves } from "@/modules/money/lib/transfers/link";
import { onTheWay, toBroker, type Move } from "@/modules/money/lib/transfers/match";

/** Something the person can put right, worded for them. */
export class MoneyError extends Error {}

const STARTERS: [string, CategoryKind][] = [
  ["Food & drink", "expense"],
  ["Groceries", "expense"],
  ["Transport", "expense"],
  ["Shopping", "expense"],
  ["Bills", "expense"],
  ["Home", "expense"],
  ["Health", "expense"],
  ["Fun", "expense"],
  ["Travel", "expense"],
  ["Gifts & family", "expense"],
  ["Split with friends", "expense"],
  ["Tithes", "giving"],
  ["Salary", "income"],
  ["Other income", "income"],
  ["Transfer", "transfer"],
];

// ---------------------------------------------------------------- settings

export async function getSettings(userId: string) {
  const [row] = await db.select().from(moneySettings).where(eq(moneySettings.userId, userId));
  return row ?? { userId, currency: "SGD", skipped: [] as string[], allocation: { targets: {}, types: {} } as Allocation };
}

/** Whatever isn't as it should be in what was kept counts as not set. */
const allocationSchema = z.object({
  targets: z.partialRecord(z.enum(TYPES), z.number()).catch({}),
  types: z.record(z.string(), z.enum(HOLDING_TYPES)).catch({}),
}).catch({ targets: {}, types: {} });

export async function saveSettings(userId: string, change: { currency?: string; skipped?: string[]; allocation?: Allocation }) {
  await db
    .insert(moneySettings)
    .values({ userId, ...change })
    .onConflictDoUpdate({ target: moneySettings.userId, set: change });
}

/** Puts away one step of the setup list. Each on its own, as two may be tapped in a row. */
export async function skipStep(userId: string, step: string) {
  await db
    .insert(moneySettings)
    .values({ userId, skipped: [step] })
    .onConflictDoUpdate({
      target: moneySettings.userId,
      set: { skipped: sql`array_append(array_remove(${moneySettings.skipped}, ${step}), ${step})` },
    });
}

// ---------------------------------------------------------------- accounts

export type Account = {
  id: string;
  name: string;
  kind: AccountKind;
  currency: string;
  last4: string[];
  fromBroker: boolean;
  closed: boolean;
  closedOn: string | null;
};

export async function listAccounts(userId: string): Promise<Account[]> {
  const rows = await db
    .select()
    .from(accounts)
    .where(eq(accounts.userId, userId))
    .orderBy(asc(accounts.closed), asc(accounts.createdAt));
  return rows.map((a) => ({
    id: a.id,
    name: a.name,
    kind: a.kind,
    currency: a.currency,
    last4: a.last4,
    fromBroker: a.brokerAccountId !== null,
    closed: a.closed,
    closedOn: a.closedOn,
  }));
}

/** Where a payment someone only mentions most likely came from: of the accounts kept by hand, the one used most lately. */
export async function usualAccount(userId: string, today: string): Promise<Account | null> {
  const [list, used] = await Promise.all([
    listAccounts(userId),
    db
      .select({ id: transactions.accountId, n: sql<number>`count(*)::int` })
      .from(transactions)
      .where(and(eq(transactions.userId, userId), gte(transactions.day, addDays(today, -90))))
      .groupBy(transactions.accountId),
  ]);
  const times = new Map(used.map((u) => [u.id, u.n]));
  return list
    .filter((a) => !a.closed && !a.fromBroker && (a.kind === "cash" || a.kind === "card"))
    .sort((a, b) => (times.get(b.id) ?? 0) - (times.get(a.id) ?? 0))[0] ?? null;
}

export type AccountInput = { name: string; kind: AccountKind; currency: string; last4: string[] };

/** Gives someone without categories the usual ones, so there is something to budget and file under. */
export async function ensureCategories(userId: string, on: Pick<typeof db, "select" | "insert"> = db) {
  const [any] = await on.select({ id: categories.id }).from(categories).where(eq(categories.userId, userId)).limit(1);
  if (any) return;
  await on
    .insert(categories)
    .values(STARTERS.map(([name, kind]) => ({ userId, name, kind })))
    .onConflictDoNothing();
}

/** A first account also gives its owner the starter categories. */
export async function createAccount(userId: string, input: AccountInput, balance: number, today: string) {
  return db.transaction(async (tx) => {
    const [account] = await tx.insert(accounts).values({ userId, ...input }).returning({ id: accounts.id });
    await tx.insert(accountBalances).values({ userId, accountId: account.id, day: today, balance });
    await ensureCategories(userId, tx);
    return account.id;
  });
}

const myAccount = (userId: string, id: string) => and(eq(accounts.userId, userId), eq(accounts.id, id));

export async function updateAccount(
  userId: string,
  id: string,
  change: { name?: string; last4?: string[]; closed?: boolean },
  today: string,
) {
  const closedOn = change.closed === undefined ? {} : { closedOn: change.closed ? sql`coalesce(${accounts.closedOn}, ${today}::date)` : null };
  const done = await db.update(accounts).set({ ...change, ...closedOn }).where(myAccount(userId, id)).returning({ id: accounts.id });
  if (!done.length) throw new MoneyError("That account no longer exists.");
}

export async function deleteAccount(userId: string, id: string) {
  await db.delete(accounts).where(myAccount(userId, id));
}

/** "It actually holds this much now." Later transactions count on from here. */
export async function setBalance(userId: string, accountId: string, balance: number, today: string) {
  const [mine] = await db.select({ broker: accounts.brokerAccountId }).from(accounts).where(myAccount(userId, accountId));
  if (!mine) throw new MoneyError("That account no longer exists.");
  if (mine.broker) throw new MoneyError("This balance comes from your broker.");
  await db
    .insert(accountBalances)
    .values({ userId, accountId, day: today, balance })
    .onConflictDoUpdate({
      target: [accountBalances.accountId, accountBalances.day],
      set: { balance, setAt: sql`now()` },
    });
}

/** Each account's balance on every day from `from` to `to`. Nothing from the day it was closed, wherever that money went. */
export async function balanceHistory(userId: string, from: string, to: string): Promise<Map<string, Anchor[]>> {
  const [mine, known, moved] = await Promise.all([
    db.select({ id: accounts.id, closed: accounts.closed, closedOn: accounts.closedOn }).from(accounts).where(eq(accounts.userId, userId)),
    // What moved after a balance was set, on that same day, comes on top of it.
    // Not a bank file's lines: those had moved already, whenever they were read in.
    db
      .select({
        accountId: accountBalances.accountId,
        day: accountBalances.day,
        // Names spelled out: Drizzle leaves the table off, and t has the same ones.
        balance: sql<number>`(account_balances.balance + coalesce((
          select sum(t.amount) from transactions t
          where t.account_id = account_balances.account_id and t.day = account_balances.day
            and t.import_id is null and t.created_at > account_balances.set_at), 0))::float8`,
      })
      .from(accountBalances)
      .where(eq(accountBalances.userId, userId)),
    db
      .select({
        accountId: transactions.accountId,
        day: transactions.day,
        amount: sql<number>`sum(${transactions.amount})::float8`,
      })
      .from(transactions)
      .where(eq(transactions.userId, userId))
      .groupBy(transactions.accountId, transactions.day),
  ]);
  return new Map(
    mine.map(({ id, closed, closedOn }) => {
      const own = (r: { accountId: string }) => r.accountId === id;
      const days = dailyBalances(known.filter(own), moved.filter(own), from, to);
      return [id, closed ? days.map((d) => (d.day < (closedOn ?? "") ? d : { ...d, balance: 0 })) : days];
    }),
  );
}

export async function accountBalance(userId: string, accountId: string, today: string): Promise<number> {
  return (await balanceHistory(userId, today, today)).get(accountId)?.at(-1)?.balance ?? 0;
}

// -------------------------------------------------------------- categories

export type Category = { id: string; name: string; kind: CategoryKind; monthlyLimit: number | null };

export async function listCategories(userId: string): Promise<Category[]> {
  return db
    .select({
      id: categories.id,
      name: categories.name,
      kind: categories.kind,
      monthlyLimit: categories.monthlyLimit,
    })
    .from(categories)
    .where(eq(categories.userId, userId))
    .orderBy(asc(categories.kind), asc(categories.name));
}

/** The same, with this month's limits: the usual one and what was added to it or taken off. */
async function categoriesNow(userId: string, today: string): Promise<Category[]> {
  const [cats, changes] = await Promise.all([
    listCategories(userId),
    db
      .select({ id: budgetChanges.categoryId, amount: budgetChanges.amount })
      .from(budgetChanges)
      .where(and(eq(budgetChanges.userId, userId), eq(budgetChanges.month, monthStart(today)))),
  ]);
  const change = new Map(changes.map((c) => [c.id, c.amount]));
  return cats.map((c) => (c.monthlyLimit === null ? c : { ...c, monthlyLimit: limitWith(c.monthlyLimit, change.get(c.id)) }));
}
const limitWith = (usual: number, change = 0) => Math.max(0, Math.round((usual + change) * 100) / 100);

export async function addCategory(userId: string, input: { name: string; kind: CategoryKind }) {
  const [taken] = await db
    .select({ id: categories.id })
    .from(categories)
    .where(and(eq(categories.userId, userId), sql`lower(${categories.name}) = lower(${input.name})`));
  const had = new MoneyError(`You already have a category called ${input.name}.`);
  if (taken) throw had;
  await db.insert(categories).values({ userId, ...input }).catch((err) => {
    // Added on another screen in between.
    throw isDuplicate(err) ? had : err;
  });
}

/** Its transactions stay, without a category; its rules go. */
export async function deleteCategory(userId: string, id: string) {
  await db.delete(categories).where(and(eq(categories.userId, userId), eq(categories.id, id)));
}

// ----------------------------------------------------------------- budgets

export type BudgetRow = {
  id: string;
  name: string;
  /** What it gets every month. */
  usual: number | null;
  /** Added to that this month, and next. */
  changes: [now: number, next: number];
  spent: number;
  /** Spent in each of the past months. */
  past: number[];
  /** What a month usually costs, from those. */
  costs: { amount: number; occasional: boolean; budget: number } | null;
};

/** This month's budgets and next month's, beside what each category usually costs. */
export async function loadBudgets(userId: string, today: string) {
  const [now, next] = [monthStart(today), monthStart(today, 1)];
  const [settings, rates, cats, moved, changes, [first]] = await Promise.all([
    getSettings(userId),
    loadRates(),
    listCategories(userId),
    movedByMonth(userId, monthStart(today, -PAST_MONTHS), today),
    db.select().from(budgetChanges).where(and(eq(budgetChanges.userId, userId), inArray(budgetChanges.month, [now, next]))),
    db.select({ day: sql<string | null>`min(${transactions.day})::text` }).from(transactions).where(eq(transactions.userId, userId)),
  ]);
  const past = fullMonths(today, first.day, new Set(moved.map((r) => r.month)));

  const kinds = new Map(cats.map((c) => [c.id, c.kind]));
  const sums = new Map<string, number>();
  const add = (key: string, amount: number) => sums.set(key, (sums.get(key) ?? 0) + amount);
  for (const r of moved) {
    const [into, out] = [r.into, r.out].map((n) => convert(n, r.currency, settings.currency, rates) ?? 0);
    const kind = r.categoryId ? kinds.get(r.categoryId) : undefined;
    if (kind === "income") add(`${r.month}:income`, into - out);
    else add(`${r.month}:${r.categoryId}`, netSpent({ into, out }, kind));
  }
  const inMonths = (key: string) => past.map((m) => Math.max(0, sums.get(`${m}:${key}`) ?? 0));
  const changed = new Map(changes.map((c) => [`${c.categoryId}:${c.month}`, c.amount]));

  const rows: BudgetRow[] = cats
    .filter((c) => c.kind === "expense")
    .map((c) => {
      const months = inMonths(c.id);
      // What friends owe comes back, so there's nothing to plan for.
      const costs = c.name === FRIENDS ? null : usualOf(months);
      return {
        id: c.id,
        name: c.name,
        usual: c.monthlyLimit,
        changes: [now, next].map((m) => changed.get(`${c.id}:${m}`) ?? 0) as [number, number],
        spent: Math.max(0, sums.get(`${monthOf(today)}:${c.id}`) ?? 0),
        past: months,
        costs: costs && { ...costs, budget: roundUp(costs.amount) },
      };
    })
    .sort((a, b) => (b.costs?.amount ?? 0) - (a.costs?.amount ?? 0) || a.name.localeCompare(b.name));
  const unsorted = inMonths("null").reduce((a, b) => a + b, 0);
  return {
    currency: settings.currency,
    months: [monthOf(now), monthOf(next)] as [now: string, next: string],
    past,
    rows,
    others: cats.filter((c) => c.kind !== "expense"),
    income: usualOf(inMonths("income"))?.amount ?? null,
    /** Spent in the past months without anyone saying on what. */
    unsorted,
  };
}
export type Budgets = Awaited<ReturnType<typeof loadBudgets>>;
/** Payments that begin later than this in a month don't show a whole one. */
const FULL_MONTH_FROM = 5;
/** The past months to go by. One without a single payment wasn't recorded, and the first may have been only in part. */
function fullMonths(today: string, first: string | null, known: Set<string>): string[] {
  const partial = first && Number(first.slice(8)) > FULL_MONTH_FROM ? monthOf(first) : null;
  return Array.from({ length: PAST_MONTHS }, (_, i) => monthOf(monthStart(today, i - PAST_MONTHS))).filter((m) => known.has(m) && m !== partial);
}

/** What categories get every month. Without a budget there is nothing to add to, so its changes go too. */
export async function setBudgets(userId: string, budgets: { id: string; usual: number | null }[]) {
  await db.transaction(async (tx) => {
    for (const { id, usual } of budgets) {
      await tx
        .update(categories)
        .set({ monthlyLimit: usual })
        .where(and(eq(categories.userId, userId), eq(categories.id, id), eq(categories.kind, "expense")));
      if (usual === null) await tx.delete(budgetChanges).where(and(eq(budgetChanges.userId, userId), eq(budgetChanges.categoryId, id)));
    }
  });
}

/** Adds to a budget for one month, or takes off it. Nought goes back to the usual. */
export async function changeBudget(userId: string, id: string, month: string, amount: number) {
  const [mine] = await db
    .select({ usual: categories.monthlyLimit })
    .from(categories)
    .where(and(eq(categories.userId, userId), eq(categories.id, id), eq(categories.kind, "expense")));
  if (!mine) throw new MoneyError("That category no longer exists.");
  if (mine.usual === null) throw new MoneyError("Give it a monthly budget first.");
  const change = limitWith(mine.usual, amount) - mine.usual;
  const day = monthStart(month);
  if (Math.abs(change) < 0.005) {
    await db.delete(budgetChanges).where(and(eq(budgetChanges.userId, userId), eq(budgetChanges.categoryId, id), eq(budgetChanges.month, day)));
    return;
  }
  await db
    .insert(budgetChanges)
    .values({ userId, categoryId: id, month: day, amount: change })
    .onConflictDoUpdate({ target: [budgetChanges.userId, budgetChanges.categoryId, budgetChanges.month], set: { amount: change } });
}

// ------------------------------------------------------------------- rules

export type RuleRow = { id: string; contains: string; merchant: string | null; categoryId: string | null };

export async function listRules(userId: string): Promise<RuleRow[]> {
  return db
    .select({ id: rules.id, contains: rules.contains, merchant: rules.merchant, categoryId: rules.categoryId })
    .from(rules)
    .where(eq(rules.userId, userId))
    .orderBy(asc(rules.contains));
}

/** Adds the rule, or replaces the one for the same text, and files what waits. */
export async function saveRule(
  userId: string,
  input: { contains: string; merchant: string | null; categoryId: string | null },
) {
  await assertCategory(userId, input.categoryId);
  await db.transaction(async (tx) => {
    await holdPayments(tx, userId);
    await tx
      .delete(rules)
      .where(and(eq(rules.userId, userId), sql`lower(${rules.contains}) = lower(${input.contains})`));
    await tx.insert(rules).values({ userId, ...input });
    if (!input.categoryId) return;
    const filed = await tx
      .update(transactions)
      .set({
        categoryId: input.categoryId,
        needsReview: false,
        filedByApp: false,
        ...(input.merchant ? { merchant: input.merchant } : {}),
      })
      .where(
        and(
          eq(transactions.userId, userId),
          or(
            and(
              eq(transactions.needsReview, true),
              isNull(transactions.categoryId),
              // An estimated amount still wants a look, whatever the category.
              or(isNull(transactions.originalAmount), ne(transactions.source, "email")),
            ),
            // A rule is an answer, and the app's own filing was only a guess.
            eq(transactions.filedByApp, true),
          ),
          sql`position(lower(${input.contains}) in lower(${transactions.description})) > 0`,
        ),
      )
      .returning({ id: transactions.id });
    await settleMoves(tx, userId, filed.map((f) => f.id));
  });
}

export async function deleteRule(userId: string, id: string) {
  await db.delete(rules).where(and(eq(rules.userId, userId), eq(rules.id, id)));
}

// ------------------------------------------------------------ transactions

export type Transaction = {
  id: string;
  accountId: string;
  day: string;
  amount: number;
  currency: string;
  originalAmount: number | null;
  originalCurrency: string | null;
  description: string;
  merchant: string;
  categoryId: string | null;
  note: string | null;
  needsReview: boolean;
  source: "manual" | "email" | "file" | "transfer";
  /** The other side of a move between accounts, and the account it's in. */
  pairId: string | null;
  otherAccount: string | null;
  /** What friends owe of it, when it was split. */
  friendsPart: number | null;
};

const transactionColumns = {
  id: transactions.id,
  accountId: transactions.accountId,
  day: transactions.day,
  amount: transactions.amount,
  currency: accounts.currency,
  originalAmount: transactions.originalAmount,
  originalCurrency: transactions.originalCurrency,
  description: transactions.description,
  merchant: transactions.merchant,
  categoryId: transactions.categoryId,
  note: transactions.note,
  needsReview: transactions.needsReview,
  source: transactions.source,
  friendsPart: transactions.friendsPart,
  pairId: transactions.pairId,
  // Names spelled out: Drizzle leaves the table off, and o has the same ones.
  otherAccount: sql<string | null>`(select a.name from transactions o join accounts a on a.id = o.account_id where o.id = "transactions"."pair_id")`,
};

export type TransactionFilter = {
  search?: string;
  accountId?: string;
  /** A category's ID, or "none". */
  categoryId?: string;
  month?: string;
  /** The first and last day, for stretches that aren't one month. */
  from?: string;
  to?: string;
};

const PAGE = 100;

function matching(userId: string, filter: TransactionFilter) {
  const like = filter.search && `%${filter.search.replace(/[\\%_]/g, "\\$&")}%`;
  const amount = filter.search ? amountIn(filter.search) : null;
  return and(
    eq(transactions.userId, userId),
    filter.accountId ? eq(transactions.accountId, filter.accountId) : undefined,
    filter.categoryId === "none"
      ? isNull(transactions.categoryId)
      : filter.categoryId
        ? or(
            eq(transactions.categoryId, filter.categoryId),
            and(isNotNull(transactions.friendsPart), eq(transactions.friendsCategoryId, filter.categoryId)),
          )
        : undefined,
    filter.month
      ? and(
          gte(transactions.day, `${filter.month}-01`),
          lt(transactions.day, monthStart(`${filter.month}-01`, 1)),
        )
      : undefined,
    filter.from ? gte(transactions.day, filter.from) : undefined,
    filter.to ? lte(transactions.day, filter.to) : undefined,
    like
      ? or(
          ilike(transactions.merchant, like),
          ilike(transactions.description, like),
          ilike(transactions.note, like),
          amount
            ? and(gte(sql`abs(${transactions.amount})`, amount.from), lt(sql`abs(${transactions.amount})`, amount.below))
            : undefined,
        )
      : undefined,
  );
}

export async function listTransactions(userId: string, filter: TransactionFilter, page = 0) {
  const rows = await db
    .select(transactionColumns)
    .from(transactions)
    .innerJoin(accounts, eq(accounts.id, transactions.accountId))
    .where(matching(userId, filter))
    .orderBy(desc(transactions.day), desc(transactions.createdAt), desc(transactions.id))
    .limit(PAGE + 1)
    .offset(page * PAGE);
  return { transactions: rows.slice(0, PAGE) as Transaction[], more: rows.length > PAGE };
}

/**
 * What was spent on each day that matches, whole days even where a page of the
 * list ends inside one. Counted as everywhere else: refunds lower it, and
 * income, giving and moves between accounts aren't in it. For one category,
 * only the part of a split payment that's in it.
 */
export async function listDaySpending(userId: string, filter: TransactionFilter) {
  const [{ currency }, rates, rows] = await Promise.all([
    getSettings(userId),
    loadRates(),
    db
      .select({
        day: paymentParts.day,
        currency: accounts.currency,
        spent: sql<number>`(-sum(${paymentParts.amount}))::float8`,
      })
      .from(paymentParts)
      .innerJoin(transactions, eq(transactions.id, paymentParts.id))
      .innerJoin(accounts, eq(accounts.id, transactions.accountId))
      .leftJoin(categories, eq(categories.id, paymentParts.categoryId))
      .where(
        and(
          matching(userId, filter),
          eq(paymentParts.userId, userId),
          filter.categoryId && filter.categoryId !== "none" ? eq(paymentParts.categoryId, filter.categoryId) : undefined,
          or(eq(categories.kind, "expense"), and(isNull(paymentParts.categoryId), lt(paymentParts.amount, 0))),
        ),
      )
      .groupBy(paymentParts.day, accounts.currency),
  ]);
  const days: Record<string, number> = {};
  for (const r of rows) days[r.day] = (days[r.day] ?? 0) + (convert(r.spent, r.currency, currency, rates) ?? 0);
  return { currency, days };
}

export async function findTransaction(userId: string, id: string): Promise<Transaction | null> {
  const [row] = await db
    .select(transactionColumns)
    .from(transactions)
    .innerJoin(accounts, eq(accounts.id, transactions.accountId))
    .where(and(eq(transactions.userId, userId), eq(transactions.id, id)));
  return row ?? null;
}

export type TransactionInput = {
  accountId: string;
  day: string;
  amount: number;
  merchant: string;
  categoryId: string | null;
  note: string | null;
};

export async function assertCategory(userId: string, id: string | null) {
  if (!id) return;
  const [mine] = await db
    .select({ id: categories.id })
    .from(categories)
    .where(and(eq(categories.userId, userId), eq(categories.id, id)));
  if (!mine) throw new MoneyError("That category no longer exists.");
}

export async function assertAccount(userId: string, id: string) {
  const [mine] = await db.select().from(accounts).where(myAccount(userId, id));
  if (!mine) throw new MoneyError("That account no longer exists.");
  if (mine.brokerAccountId) throw new MoneyError("This account is kept by your broker's reports.");
  return mine;
}

/** A payment already here that one being added looks like. */
export type Twin = { day: string; merchant: string; amount: number; currency: string };

/** The same amount in the same account on the same day, or a day either side at the same place. */
async function findTwin(tx: Tx, userId: string, input: TransactionInput): Promise<Twin | null> {
  // Holds the account, so the same thing added twice at once is seen the second time.
  await tx.select({ id: accounts.id }).from(accounts).where(myAccount(userId, input.accountId)).for("update");
  const [twin] = await tx
    .select({ day: transactions.day, merchant: transactions.merchant, amount: transactions.amount, currency: accounts.currency })
    .from(transactions)
    .innerJoin(accounts, eq(accounts.id, transactions.accountId))
    .where(
      and(
        eq(transactions.userId, userId),
        eq(transactions.accountId, input.accountId),
        eq(transactions.amount, input.amount),
        gte(transactions.day, addDays(input.day, -1)),
        lte(transactions.day, addDays(input.day, 1)),
        or(eq(transactions.day, input.day), sql`lower(${transactions.merchant}) = lower(${input.merchant})`),
      ),
    )
    .orderBy(sql`abs(${transactions.day} - ${input.day}::date)`)
    .limit(1);
  return twin ?? null;
}

/** Adds it, unless it looks like one already here. `anyway` is for someone who has been asked. */
export async function addTransaction(
  userId: string,
  input: TransactionInput,
  { anyway = false, id }: { anyway?: boolean; id?: string } = {},
): Promise<Twin | null> {
  await Promise.all([assertAccount(userId, input.accountId), assertCategory(userId, input.categoryId)]);
  return db.transaction(async (tx) => {
    const twin = anyway ? null : await findTwin(tx, userId, input);
    if (twin) return twin;
    await tx.insert(transactions).values({ id, userId, ...input, description: input.merchant, source: "manual" });
    return null;
  });
}

/** Saving is also what reviews it. */
export async function updateTransaction(userId: string, id: string, input: TransactionInput) {
  await Promise.all([assertAccount(userId, input.accountId), assertCategory(userId, input.categoryId)]);
  const done = await db.transaction(async (tx) => {
    await holdPayments(tx, userId);
    const saved = await tx
      .update(transactions)
      .set({
        ...input,
        needsReview: false,
        filedByApp: false,
        // A split stays, unless the new amount is less than what friends owe of it.
        friendsPart: keptSplit(input.amount),
      })
      .where(and(eq(transactions.userId, userId), eq(transactions.id, id)))
      .returning({ description: transactions.description });
    await settleMoves(tx, userId, [id]);
    return saved;
  });
  if (!done.length) throw new MoneyError("That transaction no longer exists.");
  return done[0];
}

export async function deleteTransaction(userId: string, id: string) {
  await deleteWithMove(userId, id);
}

// ------------------------------------------------------------------ review

export async function listWaitingEmails(userId: string) {
  return db
    .select({
      id: emailIngestLog.id,
      sender: emailIngestLog.sender,
      subject: emailIngestLog.subject,
      parsed: emailIngestLog.parsed,
      excerpt: emailIngestLog.excerpt,
      receivedAt: emailIngestLog.receivedAt,
      /** The payment it may be about, when one like it is here. */
      twin: { day: transactions.day, merchant: transactions.merchant },
    })
    .from(emailIngestLog)
    .leftJoin(transactions, and(eq(transactions.id, emailIngestLog.transactionId), eq(transactions.userId, userId)))
    .where(and(eq(emailIngestLog.userId, userId), eq(emailIngestLog.status, "waiting")))
    .orderBy(desc(emailIngestLog.receivedAt))
    .limit(100);
}
export type WaitingEmail = Awaited<ReturnType<typeof listWaitingEmails>>[number];

export async function findWaitingEmail(userId: string, id: string): Promise<WaitingEmail | null> {
  return (await listWaitingEmails(userId)).find((e) => e.id === id) ?? null;
}

export async function countToReview(userId: string): Promise<number> {
  const [[a], [b], halves] = await Promise.all([
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(transactions)
      .where(and(eq(transactions.userId, userId), eq(transactions.needsReview, true))),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(emailIngestLog)
      .where(and(eq(emailIngestLog.userId, userId), eq(emailIngestLog.status, "waiting"))),
    countHalfMoves(userId),
  ]);
  return a.n + b.n + halves;
}

/** The most that is looked at for one review. Filing some brings in the rest. */
const REVIEW = 1000;
const SINGLES = 40;

/** What needs a category, with the same place asked about once. */
export async function listReview(userId: string, /** Asked about on their own. */ not: string[] = []): Promise<Review> {
  const rows = await db
    .select(transactionColumns)
    .from(transactions)
    .innerJoin(accounts, eq(accounts.id, transactions.accountId))
    .where(and(eq(transactions.userId, userId), eq(transactions.needsReview, true), not.length ? notInArray(transactions.id, not) : undefined))
    .orderBy(desc(transactions.day), desc(transactions.createdAt), desc(transactions.id))
    .limit(REVIEW);
  return groupReview(rows, SINGLES);
}

/** Files several transactions at once. Only those still waiting are touched. */
export async function fileTransactions(userId: string, ids: string[], categoryId: string) {
  await assertCategory(userId, categoryId);
  await db.transaction(async (tx) => {
    await holdPayments(tx, userId);
    await tx
      .update(transactions)
      .set({ categoryId, needsReview: false })
      .where(and(eq(transactions.userId, userId), inArray(transactions.id, ids), eq(transactions.needsReview, true)));
    await settleMoves(tx, userId, ids);
  });
}

/** Another category for one payment, whatever filed it before. */
export async function setCategory(userId: string, transactionId: string, categoryId: string) {
  await assertCategory(userId, categoryId);
  await db.transaction(async (tx) => {
    await holdPayments(tx, userId);
    const done = await tx
      .update(transactions)
      .set({ categoryId, needsReview: false, filedByApp: false })
      .where(and(eq(transactions.userId, userId), eq(transactions.id, transactionId)))
      .returning({ id: transactions.id });
    if (!done.length) throw new MoneyError("That payment isn't here any more.");
    await settleMoves(tx, userId, [transactionId]);
  });
}

/**
 * Counts only `share` of a payment as its owner's. The rest goes under "Split
 * with friends", where what they pay back takes it off again. Null undoes it.
 */
export async function splitPayment(userId: string, transactionId: string, share: number | null) {
  const mine = and(eq(transactions.userId, userId), eq(transactions.id, transactionId));
  const [payment] = await db.select({ amount: transactions.amount }).from(transactions).where(mine);
  if (!payment) throw new MoneyError("That payment isn't here any more.");
  if (share === null) {
    await db.update(transactions).set({ friendsPart: null, friendsCategoryId: null }).where(mine);
    return;
  }
  if (payment.amount >= 0) throw new MoneyError("Only money you paid can be split.");
  const friends = Math.round((-payment.amount - share) * 100) / 100;
  if (share < 0 || friends <= 0) throw new MoneyError("Your share has to be less than what you paid.");
  const named = and(eq(categories.userId, userId), sql`lower(${categories.name}) = lower(${FRIENDS})`);
  // It may have been deleted since.
  await db.insert(categories).values({ userId, name: FRIENDS, kind: "expense" }).onConflictDoNothing();
  const [category] = await db.select({ id: categories.id }).from(categories).where(named);
  const done = await db
    .update(transactions)
    .set({ friendsPart: friends, friendsCategoryId: category.id })
    // The amount may have been changed on another screen just now.
    .where(and(mine, eq(transactions.amount, payment.amount)))
    .returning({ id: transactions.id });
  if (!done.length) throw new MoneyError("That payment has just changed. Try again.");
}

/** It's no payment, or it's the one here already that it was held next to. */
export async function dismissEmail(userId: string, id: string) {
  await db
    .update(emailIngestLog)
    .set({
      status: sql`case when ${emailIngestLog.transactionId} is null then 'dismissed' else 'here' end`,
      excerpt: null,
      parsed: null,
    })
    .where(and(eq(emailIngestLog.userId, userId), eq(emailIngestLog.id, id), eq(emailIngestLog.status, "waiting")));
}

/**
 * Books a waiting email as the person read it, and learns the card's ending.
 * Like `addTransaction`, it stops at a payment that looks the same, unless the
 * person has been asked: here, or by the email waiting next to that payment.
 */
export async function bookEmail(
  userId: string,
  id: string,
  input: TransactionInput,
  { anyway = false, as }: { anyway?: boolean; /** The new payment's ID. */ as?: string } = {},
): Promise<Twin | null> {
  const account = await assertAccount(userId, input.accountId);
  await assertCategory(userId, input.categoryId);
  return db.transaction(async (tx) => {
    const [asked] = await tx
      .select({ twin: emailIngestLog.transactionId })
      .from(emailIngestLog)
      .where(and(eq(emailIngestLog.userId, userId), eq(emailIngestLog.id, id), eq(emailIngestLog.status, "waiting")));
    const twin = anyway || !asked || asked.twin ? null : await findTwin(tx, userId, input);
    if (twin) return twin;
    const [email] = await tx
      .update(emailIngestLog)
      .set({ status: "booked", excerpt: null })
      .where(
        and(eq(emailIngestLog.userId, userId), eq(emailIngestLog.id, id), eq(emailIngestLog.status, "waiting")),
      )
      .returning();
    if (!email) throw new MoneyError("That email was already dealt with.");
    const [booked] = await tx
      .insert(transactions)
      .values({
        id: as,
        userId,
        ...input,
        description: email.parsed?.description ?? input.merchant,
        source: "email",
        externalId: `email:${email.messageId}`,
      })
      .returning({ id: transactions.id });
    await tx.update(emailIngestLog).set({ transactionId: booked.id }).where(eq(emailIngestLog.id, email.id));
    const ending = email.parsed?.last4;
    if (ending) await learnEnding(tx, userId, account.id, ending);
    return null;
  });
}

// ------------------------------------------------------------- savings goals

export type GoalInput = { name: string; target: number; due: string | null; accountId: string | null; saved: number };
export type Goal = GoalInput & { id: string; currency: string; /** The account it follows. */ account: string | null };

const myGoal = (userId: string, id: string) => and(eq(savingsGoals.userId, userId), eq(savingsGoals.id, id));

async function goalValues(userId: string, input: GoalInput) {
  if (!input.accountId) return { ...input, currency: (await getSettings(userId)).currency };
  const [mine] = await db.select({ currency: accounts.currency }).from(accounts).where(myAccount(userId, input.accountId));
  if (!mine) throw new MoneyError("That account no longer exists.");
  return { ...input, saved: 0, currency: mine.currency };
}

export async function addGoal(userId: string, input: GoalInput) {
  await db.insert(savingsGoals).values({ userId, ...(await goalValues(userId, input)) });
}

export async function updateGoal(userId: string, id: string, input: GoalInput) {
  const done = await db.update(savingsGoals).set(await goalValues(userId, input)).where(myGoal(userId, id)).returning({ id: savingsGoals.id });
  if (!done.length) throw new MoneyError("That goal no longer exists.");
}

export async function deleteGoal(userId: string, id: string) {
  await db.delete(savingsGoals).where(myGoal(userId, id));
}

/** In the order they were added, each with its part of what its account holds today. */
export async function listGoals(userId: string, today: string, balances?: Map<string, Anchor[]>): Promise<Goal[]> {
  const rows = await db
    .select({ goal: savingsGoals, account: sql<string | null>`case when ${accounts.closed} then ${accounts.name} || ' (closed)' else ${accounts.name} end` })
    .from(savingsGoals)
    .leftJoin(accounts, eq(accounts.id, savingsGoals.accountId))
    .where(eq(savingsGoals.userId, userId))
    .orderBy(asc(savingsGoals.createdAt));
  if (!rows.length) return [];
  const held = balances ?? (await balanceHistory(userId, today, today));
  return shareOut(
    rows.map(({ goal: { userId: _, createdAt: __, ...g }, account }) => ({ ...g, account })),
    (id) => held.get(id)?.at(-1)?.balance ?? 0,
  );
}

// ---------------------------------------------------------------- overview

export type SpendRow = { categoryId: string | null; name: string; spent: number; limit: number | null };

export async function loadOverview(userId: string, today: string, days: number) {
  const from = addDays(today, -days);
  const [settings, list, history, rates, cats, review] = await Promise.all([
    getSettings(userId),
    listAccounts(userId),
    balanceHistory(userId, from, today),
    loadRates(),
    categoriesNow(userId, today),
    countToReview(userId),
  ]);
  const open = list.filter((a) => !a.closed);
  const unknown = new Set<string>();
  const inBase = (amount: number, currency: string) => {
    const value = convert(amount, currency, settings.currency, rates);
    if (value === null) unknown.add(currency);
    return value ?? 0;
  };

  const netWorth = Array.from({ length: daysBetween(from, today) + 1 }, (_, i) => ({
    date: addDays(from, i),
    value: list.reduce((sum, a) => sum + inBase(history.get(a.id)?.[i]?.balance ?? 0, a.currency), 0),
  }));
  // Before the first account there was nothing to know; don't draw zeros.
  const known = await firstKnownDay(userId);
  const [{ months, spending, giving }, goals, moves] = await Promise.all([
    cashFlow(userId, today, inBase, cats),
    listGoals(userId, today, history),
    listMoves(userId, from, today),
  ]);
  const moving = onTheWay(moves.map((m) => ({ ...m, amount: inBase(m.amount, m.currency) })), netWorth.map((p) => p.date));

  return {
    currency: settings.currency,
    netWorth: netWorth.map((p, i) => ({ ...p, value: p.value + moving[i] })).filter((p) => known !== null && p.date >= known),
    /** Left one account and not in the other yet. Net worth counts it. */
    onTheWay: Math.max(0, moving.at(-1) ?? 0),
    accounts: open.map((a) => ({ ...a, balance: history.get(a.id)?.at(-1)?.balance ?? 0 })),
    closed: list.filter((a) => a.closed).map(({ id, name }) => ({ id, name })),
    goals,
    months,
    spending,
    giving,
    review,
    unknownCurrencies: [...unknown],
  };
}
export type Overview = Awaited<ReturnType<typeof loadOverview>>;

/** Money that left one account on one day and showed up in another on a different one. */
async function listMoves(userId: string, from: string, today: string): Promise<(Move & { currency: string })[]> {
  const since = addDays(from, -10);
  const other = alias(transactions, "other");
  const [pairs, sent, received] = await Promise.all([
    db
      .select({ left: transactions.day, arrived: other.day, amount: other.amount, currency: accounts.currency })
      .from(transactions)
      .innerJoin(other, eq(other.id, transactions.pairId))
      .innerJoin(accounts, eq(accounts.id, transactions.accountId))
      .where(and(eq(transactions.userId, userId), lt(transactions.amount, 0), ne(transactions.day, other.day), gte(transactions.day, since), lte(transactions.day, today))),
    db
      .select({ day: transactions.day, amount: sql<number>`(-${transactions.amount})::float8`, currency: accounts.currency, merchant: transactions.merchant })
      .from(transactions)
      .innerJoin(accounts, eq(accounts.id, transactions.accountId))
      .innerJoin(categories, eq(categories.id, transactions.categoryId))
      .where(
        and(
          eq(transactions.userId, userId),
          eq(categories.kind, "transfer"),
          isNull(transactions.pairId),
          lt(transactions.amount, 0),
          gte(transactions.day, since),
          lte(transactions.day, today),
        ),
      ),
    db
      .select({
        day: investmentFlows.day,
        amount: investmentFlows.amount,
        currency: accounts.currency,
        counted: sql<string | null>`(select min(b.day)::text from account_balances b where b.account_id = ${investmentFlows.accountId} and b.day >= ${investmentFlows.day})`,
      })
      .from(investmentFlows)
      .innerJoin(accounts, eq(accounts.id, investmentFlows.accountId))
      .where(and(eq(investmentFlows.userId, userId), eq(investmentFlows.kind, "deposit"), gt(investmentFlows.amount, 0))),
  ]);
  // A broker that never says what came in can't tell when this did either.
  if (!received.length) return pairs;
  const rates = await loadRates();
  const [{ currency }] = received;
  const same = (amount: number, of: string) => convert(amount, of, currency, rates) ?? 0;
  const brokers = toBroker(
    sent.filter((s) => isBroker(s.merchant)).map((s) => ({ day: s.day, amount: same(s.amount, s.currency) })),
    received.filter((r) => r.day >= since).map((r) => ({ day: r.day, counted: r.counted, amount: same(r.amount, r.currency) })),
    today,
  );
  return [...pairs, ...brokers.map((b) => ({ ...b, currency }))];
}

async function firstKnownDay(userId: string): Promise<string | null> {
  const [row] = await db.execute<{ day: string | null }>(sql`
    select least(
      (select min(day) from account_balances where user_id = ${userId}),
      (select min(day) from transactions where user_id = ${userId}))::text as day`);
  return row?.day ?? null;
}

export type Giving = { categoryId: string; name: string; month: number; year: number };

/** What went in and out of each category in each month, by currency. */
const movedByMonth = (userId: string, from: string, to: string) =>
  db
    .select({
      month: sql<string>`to_char(${paymentParts.day}, 'YYYY-MM')`,
      currency: accounts.currency,
      categoryId: paymentParts.categoryId,
      into: sql<number>`coalesce(sum(${paymentParts.amount}) filter (where ${paymentParts.amount} > 0), 0)::float8`,
      out: sql<number>`coalesce(-sum(${paymentParts.amount}) filter (where ${paymentParts.amount} < 0), 0)::float8`,
    })
    .from(paymentParts)
    .innerJoin(accounts, eq(accounts.id, paymentParts.accountId))
    .where(and(eq(paymentParts.userId, userId), gte(paymentParts.day, from), lte(paymentParts.day, to)))
    .groupBy(sql`1`, accounts.currency, paymentParts.categoryId);

/**
 * Six months of money in and out, and this month's spending by category. Tithes
 * are in neither "out" nor the spending: they have a total of their own, for each
 * month and since January.
 */
async function cashFlow(
  userId: string,
  today: string,
  inBase: (amount: number, currency: string) => number,
  cats: Category[],
) {
  const rows = await movedByMonth(userId, [monthStart(today, -5), `${today.slice(0, 4)}-01-01`].sort()[0], today);

  const byId = new Map(cats.map((c) => [c.id, c]));
  const months = Array.from({ length: 6 }, (_, i) => ({
    month: monthOf(monthStart(today, i - 5)),
    into: 0,
    out: 0,
    given: 0,
  }));
  const given = new Map<string, { month: number; year: number }>();
  let yearInto = 0;
  const spent = new Map<string | null, number>();
  const past: { month: string; categoryId: string | null; spent: number }[] = [];
  for (const r of rows) {
    const kind = r.categoryId ? byId.get(r.categoryId)?.kind : undefined;
    if (kind === "transfer") continue;
    const month = months.find((m) => m.month === r.month);
    const thisYear = r.month.slice(0, 4) === today.slice(0, 4);
    if (!month && !thisYear) continue;
    const [into, out] = [inBase(r.into, r.currency), inBase(r.out, r.currency)];
    if (thisYear && kind === "income") yearInto += into - out;
    else if (thisYear && !kind) yearInto += into;
    if (kind === "giving") {
      const sum = given.get(r.categoryId!) ?? { month: 0, year: 0 };
      given.set(r.categoryId!, {
        month: sum.month + (r.month === monthOf(today) ? out - into : 0),
        year: sum.year + (thisYear ? out - into : 0),
      });
      if (month) month.given += out - into;
      continue;
    }
    if (!month) continue;
    // A refund lowers spending rather than counting as income, and the reverse.
    if (kind === "expense") month.out += out - into;
    else if (kind === "income") month.into += into - out;
    else {
      month.into += into;
      month.out += out;
    }
    if (kind === "income") continue;
    const net = kind === "expense" ? out - into : out;
    past.push({ month: r.month, categoryId: r.categoryId, spent: net });
    if (r.month === monthOf(today)) {
      spent.set(r.categoryId, (spent.get(r.categoryId) ?? 0) + net);
    }
  }
  const spending: SpendRow[] = [
    ...cats
      .filter((c) => c.kind === "expense" && (c.monthlyLimit !== null || (spent.get(c.id) ?? 0) > 0))
      .map((c) => ({ categoryId: c.id, name: c.name, spent: Math.max(0, spent.get(c.id) ?? 0), limit: c.monthlyLimit })),
    ...((spent.get(null) ?? 0) > 0
      ? [{ categoryId: null, name: "No category yet", spent: spent.get(null)!, limit: null }]
      : []),
  ].sort((a, b) => b.spent - a.spent);
  const rowsGiven: Giving[] = cats.flatMap((c) => {
    const sum = given.get(c.id);
    return c.kind === "giving" && sum ? [{ categoryId: c.id, name: c.name, ...sum }] : [];
  });
  return { months, spending, past, giving: { rows: rowsGiven, yearInto } };
}

/** Six months of totals, by category as well. No accounts, payments or shops. */
export async function loadTotals(userId: string, today: string) {
  const [settings, rates, cats] = await Promise.all([getSettings(userId), loadRates(), categoriesNow(userId, today)]);
  const { months, spending, past } = await cashFlow(
    userId,
    today,
    (amount, currency) => convert(amount, currency, settings.currency, rates) ?? 0,
    cats,
  );
  const names = new Map(cats.map((c) => [c.id, c.name]));
  // One category may have been paid for in several currencies.
  const sums = new Map<string, { month: string; name: string; spent: number }>();
  for (const p of past) {
    const key = `${p.month}:${p.categoryId}`;
    const sum = sums.get(key) ?? { month: p.month, name: names.get(p.categoryId ?? "") ?? "No category yet", spent: 0 };
    sums.set(key, { ...sum, spent: sum.spent + p.spent });
  }
  return {
    currency: settings.currency,
    months,
    byCategory: [...sums.values()].sort((a, b) => b.spent - a.spent),
    budgets: spending.flatMap((s) => (s.limit ? [{ name: s.name, spent: s.spent, limit: s.limit }] : [])),
  };
}

/** Payments up to today in the person's own currency, and the bills among them, which take a year to show. */
async function loadPayments(userId: string, from: string, today: string) {
  const billsFrom = addDays(today, -BILL_DAYS);
  const [settings, rates, cats, [first], rows] = await Promise.all([
    getSettings(userId),
    loadRates(),
    listCategories(userId),
    db.select({ day: sql<string | null>`min(${transactions.day})::text` }).from(transactions).where(eq(transactions.userId, userId)),
    db
      .select({
        id: paymentParts.id,
        day: paymentParts.day,
        amount: paymentParts.amount,
        currency: accounts.currency,
        merchant: paymentParts.merchant,
        categoryId: paymentParts.categoryId,
        accountId: paymentParts.accountId,
        paid: paymentParts.paid,
        friends: paymentParts.friends,
      })
      .from(paymentParts)
      .innerJoin(accounts, eq(accounts.id, paymentParts.accountId))
      .where(and(eq(paymentParts.userId, userId), gte(paymentParts.day, billsFrom < from ? billsFrom : from), lte(paymentParts.day, today))),
  ]);
  const kinds = new Map(cats.map((c) => [c.id, c.kind]));
  const unknown = new Set<string>();
  const payments = rows.flatMap(({ currency, ...row }): (Payment & { accountId: string; paid: number })[] => {
    const amount = convert(row.amount, currency, settings.currency, rates);
    if (amount === null) {
      if (row.day >= from) unknown.add(currency);
      return [];
    }
    const paid = convert(row.paid, currency, settings.currency, rates)!;
    return [{ ...row, amount, paid, kind: row.categoryId ? kinds.get(row.categoryId) : undefined }];
  });
  // A bill is what's charged, whoever shares it.
  const charged = payments.map((p) => ({ ...p, amount: p.kind === "expense" || p.kind === undefined ? -p.paid : 0 }));
  const bills = findBills(charged.filter((p) => !p.friends), today);
  const ofBills = new Set(charged.filter(billMatcher(bills)).map((p) => p.id));
  return { settings, cats, first: first.day, payments: payments.filter((p) => p.day >= from), bills, isBill: (p: Payment) => ofBills.has(p.id), unknown: [...unknown] };
}

/** What a week, month, quarter or year of payments adds up to, beside the one before it. */
export async function loadInsights(userId: string, period: Period, today: string) {
  // Bills show by coming round again, so an earlier month needs what came after it too.
  const { settings, cats, first, payments, bills, isBill, unknown } = await loadPayments(userId, periodOf(period.by, period.from, -1).from, today);
  const { bills: inBills, ...insights } = insightsFor(period, payments, today, first, isBill);
  return {
    ...insights,
    inBills,
    // What comes back every month is about now, so it goes with the period today is in.
    bills: period.to >= today ? bills : [],
    period,
    currency: settings.currency,
    names: Object.fromEntries(cats.map((c) => [c.id, c.name])),
    /** Spending and giving, in the person's own order, so each keeps its colour whatever it adds up to. */
    order: cats.filter((c) => c.kind === "expense" || c.kind === "giving").map((c) => c.id),
    /** The first day with a payment; null when there are none at all. */
    since: first,
    unknownCurrencies: unknown,
  };
}
export type LoadedInsights = Awaited<ReturnType<typeof loadInsights>>;

/** What is kept each month, where more could be, and what it's for. */
export async function loadSaving(userId: string, today: string) {
  const [{ settings, cats, first, payments, bills, isBill }, goals] = await Promise.all([
    loadPayments(userId, monthStart(today, -PAST_MONTHS), today),
    listGoals(userId, today),
  ]);
  const months = fullMonths(today, first, new Set(payments.map((p) => monthOf(p.day))));
  // What friends owe comes back, so there's nothing to cut.
  const categories = cats.filter((c) => c.kind === "expense" && c.name !== FRIENDS).map((c) => ({ id: c.id, name: c.name, budget: c.monthlyLimit }));
  const loose = payments.filter((p) => p.kind === undefined && p.amount < 0 && months.includes(monthOf(p.day)));
  return {
    currency: settings.currency,
    months,
    goals,
    ...waysToSave({ months, payments, categories, bills, isBill }),
    /** Spent in those months without anyone saying on what. */
    unsorted: loose.reduce((n, p) => n - p.amount, 0),
  };
}
export type Saving = Awaited<ReturnType<typeof loadSaving>>;

/** A year's money in a few figures. Null before the first payment, or when that came later. */
export async function loadMoneyYear(userId: string, year: number, today: string) {
  const { since, into, spent, given, categories, currency, names } = await loadInsights(userId, periodOf("year", `${year}-01-01`), today);
  if (!since || since > `${year}-12-31` || (!into && !spent && !given)) return null;
  const most = categories.find((c) => c.id !== null);
  return { currency, into, spent, given, /** The first day anything is known of, when that is within the year. */ from: since > `${year}-01-01` ? since : null, most: most ? { name: names[most.id!], spent: most.spent } : null };
}

// ------------------------------------------------------------- investments

export async function getBroker(userId: string) {
  const [row] = await db
    .select({
      queryId: brokerConnections.queryId,
      expiresOn: brokerConnections.expiresOn,
      lastSyncAt: brokerConnections.lastSyncAt,
      lastError: brokerConnections.lastError,
    })
    .from(brokerConnections)
    .where(eq(brokerConnections.userId, userId));
  return row ?? null;
}
export type Broker = NonNullable<Awaited<ReturnType<typeof getBroker>>>;

async function getSignin<W>(table: typeof tigerConnections, userId: string, waitingIn: (sealed: string | null, userId: string) => W | null) {
  const [row] = await db.select().from(table).where(eq(table.userId, userId));
  const waiting = row ? waitingIn(row.pendingEncrypted, userId) : null;
  // A sign-in that was started and dropped leaves nothing worth showing.
  if (!row || (!row.tokensEncrypted && !waiting && !row.lastSyncAt && !row.lastError)) return null;
  const { lastSyncAt, lastError, lastNote } = row;
  return { signedIn: row.tokensEncrypted !== null, waiting, lastSyncAt, lastError, lastNote };
}
export const getTiger = (userId: string) => getSignin(tigerConnections, userId, waitingSignin);
export type Tiger = NonNullable<Awaited<ReturnType<typeof getTiger>>>;
export const getMoomoo = (userId: string) => getSignin(moomooConnections, userId, waitingMoomoo);
export type Moomoo = NonNullable<Awaited<ReturnType<typeof getMoomoo>>>;

export async function getBrokers(userId: string) {
  const [ibkr, tiger, moomoo] = await Promise.all([getBroker(userId), getTiger(userId), getMoomoo(userId)]);
  return { ibkr, tiger, moomoo, connected: ibkr !== null || [tiger, moomoo].some((b) => b?.signedIn || b?.lastSyncAt) };
}
export type Brokers = Awaited<ReturnType<typeof getBrokers>>;

/** Something here waits for the person: a sign-in, a token running out, an update that failed. */
export const needsAttention = ({ ibkr, tiger, moomoo }: Brokers, today: string) =>
  Boolean(
    (ibkr && (ibkr.lastError || daysBetween(today, ibkr.expiresOn) <= TOKEN_NOTICE_DAYS)) ||
      [tiger, moomoo].some((b) => b && (!b.signedIn || b.waiting || b.lastError)),
  );

/** Stops the daily sync and forgets the token. What was synced stays. */
export async function disconnectBroker(userId: string) {
  await db.delete(brokerConnections).where(eq(brokerConnections.userId, userId));
}

export async function loadInvestments(userId: string, today: string, days: number) {
  const from = addDays(today, -days);
  const [settings, list, history, rates, everHeld, traded, told, flows, brokers, reported, moves] = await Promise.all([
    getSettings(userId),
    listAccounts(userId),
    balanceHistory(userId, from, today),
    loadRates(),
    db.select().from(holdings).where(eq(holdings.userId, userId)),
    db.select().from(trades).where(eq(trades.userId, userId)).orderBy(desc(trades.day)),
    db.select().from(holdingCosts).where(eq(holdingCosts.userId, userId)),
    db.select().from(investmentFlows).where(eq(investmentFlows.userId, userId)),
    getBrokers(userId),
    db
      .select({ accountId: accountBalances.accountId, day: accountBalances.day, value: accountBalances.balance })
      .from(accountBalances)
      .innerJoin(accounts, eq(accounts.id, accountBalances.accountId))
      .where(and(eq(accountBalances.userId, userId), eq(accounts.kind, "investment")))
      .orderBy(asc(accountBalances.day)),
    db
      .select({ accountId: transactions.accountId, day: transactions.day, amount: sql<number>`sum(${transactions.amount})::float8` })
      .from(transactions)
      .innerJoin(accounts, eq(accounts.id, transactions.accountId))
      .where(and(eq(transactions.userId, userId), eq(accounts.kind, "investment")))
      .groupBy(transactions.accountId, transactions.day),
  ]);
  const mine = list.filter((a) => a.kind === "investment");
  const shut = new Set(mine.filter((a) => a.closed).map((a) => a.id));
  const held = everHeld.filter((h) => !shut.has(h.accountId));
  const ids = mine.map((a) => a.id);
  const currencyOf = new Map(mine.map((a) => [a.id, a.currency]));
  const base = (amount: number, accountId: string) =>
    convert(amount, currencyOf.get(accountId) ?? settings.currency, settings.currency, rates) ?? 0;
  const own = <T extends { accountId: string }>(rows: T[], id: string) => rows.filter((r) => r.accountId === id);

  const first = reported[0]?.day ?? null;
  const start = first && first > from ? first : from;
  const values = Array.from({ length: daysBetween(start, today) + 1 }, (_, i) => {
    const day = addDays(start, i);
    return { day, value: ids.reduce((sum, id) => sum + base(history.get(id)?.[daysBetween(from, day)]?.balance ?? 0, id), 0) };
  });
  const value = values.at(-1)?.value ?? 0;
  // The first value already includes that day's deposits. An account kept by hand
  // has no broker to say what was a deposit, so whatever moved in or out was one.
  const deposits = mine
    .flatMap((a) => [
      ...placeDeposits(own(reported, a.id), own(flows, a.id).filter((f) => f.kind === "deposit")),
      ...(a.fromBroker ? [] : own(moves, a.id)),
      // Closing one takes its money out. It didn't lose it.
      ...(a.closedOn && a.closedOn > from && a.closedOn <= today
        ? [{ day: a.closedOn, amount: -(history.get(a.id)?.[daysBetween(from, a.closedOn) - 1]?.balance ?? 0) }]
        : []),
    ].map((d) => ({ day: d.day, amount: base(d.amount, a.id) })));
  const moved = byDay(deposits.filter((d) => d.day > start));
  const added = [...moved.values()].reduce((sum, n) => sum + n, 0);
  const returned = first ? returns(values, moved) : [];
  const paid = flows.filter((f) => f.kind === "dividend" || f.kind === "tax");

  const rows = held.map((h) => {
    const { cost } = costOf(h, traded, told);
    const bought = own(traded, h.accountId).filter((t) => t.symbol === h.symbol && t.currency === h.currency);
    const since = heldSince(bought, h.quantity);
    const rate = base(h.fxToAccount, h.accountId);
    const gain = cost === null ? null : (h.value - cost) * rate;
    const dividends = own(paid, h.accountId)
      .filter((f) => isAbout(f.description, h.symbol) && (!since || f.day >= since))
      .reduce((sum, f) => sum + base(f.amount, h.accountId), 0);
    return {
      id: holdingId(h),
      symbol: h.symbol,
      name: h.name,
      currency: h.currency,
      quantity: h.quantity,
      price: h.price,
      value: h.value * rate,
      /** At today's exchange rate, like the value. */
      cost: cost === null ? null : cost * rate,
      /** From the price alone. */
      gain,
      gainShare: cost ? (h.value - cost) / Math.abs(cost) : null,
      dividends,
      /** Dividends included. */
      total: gain === null ? null : gain + dividends,
      totalShare: gain === null || !cost ? null : (gain + dividends) / Math.abs(cost * rate),
      day: h.day,
      /** One unit of its currency in the person's, now. */
      rate,
      bought: bought.map(({ day, side, quantity, price }) => ({ day, side, quantity, price })),
    };
  }).sort((a, b) => b.value - a.value);
  const priceNow = new Map(held.map((h) => [typeKey(h), h.price]));
  const inHoldings = (id: string) => own(held, id).reduce((sum, h) => sum + base(h.value * h.fxToAccount, id), 0);

  return {
    currency: settings.currency,
    brokers,
    value,
    added,
    gain: value - (values[0]?.value ?? 0) - added,
    /** The value by day, and the return up to it with deposits left out. */
    history: first ? values.map((v, i) => ({ date: v.day, value: v.value, return: returned[i].value })) : [],
    /** What went in or out on each of those days, after the first. */
    moved: [...moved].map(([day, amount]) => ({ day, amount })),
    fall: returned.length ? largestFall(returned) : null,
    holdings: rows,
    /** What isn't in a holding: cash at a broker, and accounts kept by hand. */
    rest: mine.flatMap((a) => {
      const left = base(history.get(a.id)?.at(-1)?.balance ?? 0, a.id) - inHoldings(a.id);
      const cash = a.fromBroker || own(held, a.id).length > 0;
      // Under a hundredth of everything is prices taken at different moments.
      return left > value * (cash ? 0.01 : 0) ? [{ name: cash ? "Cash" : a.name, cash, currency: a.currency, value: left }] : [];
    }),
    allocation: allocationSchema.parse(settings.allocation),
    dividends: lastYear(paid.map((f) => ({ day: f.day, amount: base(f.amount, f.accountId) })), today),
    deposits: lastYear([
      ...flows.filter((f) => f.kind === "deposit").map((f) => ({ day: f.day, amount: base(f.amount, f.accountId) })),
      ...mine.filter((a) => !a.fromBroker).flatMap((a) => own(moves, a.id).map((m) => ({ day: m.day, amount: base(m.amount, a.id) }))),
    ], today),
    purchases: daily(traded.filter((t) => t.side === "buy")).slice(0, 100).map((t) => {
      const now = priceNow.get(typeKey(t));
      return {
        id: `${t.accountId}:${t.externalId}`,
        day: t.day,
        symbol: t.symbol,
        quantity: t.quantity,
        price: t.price,
        currency: t.currency,
        /** How far the price has moved since. Null when none of it is held any more. */
        since: now === undefined || !t.price ? null : now / t.price - 1,
      };
    }),
    sales: sales(traded.map((t) => ({ ...t, id: t.externalId }))).map((s) => ({
      ...s,
      /** In the currency it was sold in. */
      own: s.gain,
      gain: s.gain === null ? null : convert(s.gain, s.currency, settings.currency, rates),
    })),
  };
}

/** The price of everything still held, over its last few reports. */
export async function recentPrices(userId: string, today: string) {
  const rows = await db
    .select({ accountId: holdings.accountId, externalId: holdings.externalId, symbol: holdings.symbol, day: holdingDays.day, price: holdingDays.price })
    .from(holdings)
    .innerJoin(holdingDays, and(eq(holdingDays.accountId, holdings.accountId), eq(holdingDays.externalId, holdings.externalId)))
    .innerJoin(accounts, and(eq(accounts.id, holdings.accountId), eq(accounts.closed, false)))
    .where(and(eq(holdings.userId, userId), gte(holdingDays.day, addDays(today, -14))));
  return rows.map((r) => ({ id: holdingId(r), symbol: r.symbol, day: r.day, price: r.price }));
}

export type Investments = Awaited<ReturnType<typeof loadInvestments>>;

type HeldRow = typeof holdings.$inferSelect;
type TradeRow = typeof trades.$inferSelect;

type CostRow = typeof holdingCosts.$inferSelect;
type Cost = { cost: number | null; costFrom: "broker" | "person" | "trades" | null };

/**
 * What a holding cost: what the broker says, else what the person entered, else
 * what its trades add up to. A stored zero is a report that left the figure out.
 */
function costOf(h: HeldRow, traded: TradeRow[], told: CostRow[]): Cost {
  if (h.cost) return { cost: h.cost, costFrom: "broker" };
  const own = traded.filter(
    (t) => t.accountId === h.accountId && t.symbol === h.symbol && t.currency === h.currency,
  );
  const plain = h.quantity * h.price;
  const multiplier = plain ? Math.round(h.value / plain) || 1 : 1;
  const said = told.find((t) => t.accountId === h.accountId && t.externalId === h.externalId);
  if (said) {
    const start = { held: said.quantity, cost: said.quantity * said.average * multiplier };
    const cost = costFromTrades(own.filter((t) => t.day > said.day), h.quantity, multiplier, start);
    if (cost !== null) return { cost, costFrom: "person" };
  }
  const cost = costFromTrades(own, h.quantity, multiplier);
  return { cost, costFrom: cost === null ? null : "trades" };
}

/** How many holdings in these broker accounts still have no cost. */
export async function unknownCosts(userId: string, brokerAccounts: string[]): Promise<number> {
  const [held, traded, told] = await Promise.all([
    db
      .select({ holding: holdings })
      .from(holdings)
      .innerJoin(accounts, eq(accounts.id, holdings.accountId))
      .where(and(eq(holdings.userId, userId), inArray(accounts.brokerAccountId, brokerAccounts))),
    db.select().from(trades).where(eq(trades.userId, userId)),
    db.select().from(holdingCosts).where(eq(holdingCosts.userId, userId)),
  ]);
  return held.filter((h) => costOf(h.holding, traded, told).cost === null).length;
}

/** Keeps the average someone entered for what they hold now, or forgets it. */
export async function setHoldingCost(userId: string, accountId: string, externalId: string, average: number | null) {
  const mine = and(
    eq(holdings.userId, userId),
    eq(holdings.accountId, accountId),
    eq(holdings.externalId, externalId),
  );
  const [held] = await db.select().from(holdings).where(mine);
  if (!held) throw new MoneyError("You no longer hold this.");
  if (average === null) {
    await db
      .delete(holdingCosts)
      .where(
        and(
          eq(holdingCosts.userId, userId),
          eq(holdingCosts.accountId, accountId),
          eq(holdingCosts.externalId, externalId),
        ),
      );
    return;
  }
  const now = { day: held.day, quantity: held.quantity, average };
  await db
    .insert(holdingCosts)
    .values({ userId, accountId, externalId, ...now })
    .onConflictDoUpdate({ target: [holdingCosts.accountId, holdingCosts.externalId], set: now });
}

/** A holding's address. The account's ID never has an underscore in it. */
export const holdingId = (h: { accountId: string; externalId: string }) => `${h.accountId}_${h.externalId}`;

/** One holding with its price by day, trades and dividends; null when it isn't theirs or was sold. */
export async function loadHolding(userId: string, accountId: string, externalId: string) {
  const [settings, rates, held, list] = await Promise.all([
    getSettings(userId),
    loadRates(),
    db.select().from(holdings).where(eq(holdings.userId, userId)),
    listAccounts(userId),
  ]);
  const found = held.find((r) => r.accountId === accountId && r.externalId === externalId);
  if (!found) return null;
  const h = { ...found };
  const currencyOf = new Map(list.map((a) => [a.id, a.currency]));
  const base = (amount: number, account = h.accountId) =>
    convert(amount, currencyOf.get(account) ?? settings.currency, settings.currency, rates) ?? 0;

  const [days, traded, flows, told] = await Promise.all([
    db
      .select()
      .from(holdingDays)
      .where(
        and(
          eq(holdingDays.userId, userId),
          eq(holdingDays.accountId, accountId),
          eq(holdingDays.externalId, externalId),
        ),
      )
      .orderBy(asc(holdingDays.day)),
    db
      .select()
      .from(trades)
      .where(
        and(
          eq(trades.userId, userId),
          eq(trades.accountId, accountId),
          eq(trades.symbol, h.symbol),
          eq(trades.currency, h.currency),
        ),
      )
      .orderBy(desc(trades.day), desc(trades.externalId)),
    db
      .select()
      .from(investmentFlows)
      .where(
        and(
          eq(investmentFlows.userId, userId),
          eq(investmentFlows.accountId, accountId),
          inArray(investmentFlows.kind, ["dividend", "tax"]),
        ),
      )
      .orderBy(desc(investmentFlows.day)),
    db
      .select()
      .from(holdingCosts)
      .where(and(eq(holdingCosts.userId, userId), eq(holdingCosts.accountId, accountId))),
  ]);

  const { cost, costFrom } = costOf(h, traded, told);
  h.cost = cost;
  const paid = flows.filter((f) => isAbout(f.description, h.symbol));
  const dividends = base(paid.reduce((sum, f) => sum + f.amount, 0));
  const gain = h.cost === null ? null : base((h.value - h.cost) * h.fxToAccount);
  const total = held.reduce((sum, r) => sum + base(r.value * r.fxToAccount, r.accountId), 0);
  const value = base(h.value * h.fxToAccount);
  const before = days.findLast((d) => d.day < h.day);
  const byDay = Map.groupBy(paid, (f) => f.day);
  return {
    id: holdingId(h),
    currency: settings.currency,
    symbol: h.symbol,
    name: h.name,
    account: list.find((a) => a.id === h.accountId)?.name ?? null,
    priceCurrency: h.currency,
    day: h.day,
    quantity: h.quantity,
    price: h.price,
    value,
    share: total > 0 ? value / total : null,
    cost: h.cost === null ? null : base(h.cost * h.fxToAccount),
    costFrom,
    /** Per share, the way the price is quoted: options cost 100 times their price. */
    averageCost: h.cost !== null && h.value ? (h.cost / h.value) * h.price : null,
    gain,
    gainShare: h.cost ? (h.value - h.cost) / Math.abs(h.cost) : null,
    /** Since the report before the latest, leaving out anything bought or sold between them. */
    change: before?.price && h.price
      ? { since: before.day, share: h.price / before.price - 1, amount: value * (1 - before.price / h.price) }
      : null,
    dividends,
    withDividends: gain === null || !paid.length ? null : gain + dividends,
    payments: [...byDay].map(([day, some]) => ({
      day,
      paid: base(some.filter((f) => f.kind === "dividend").reduce((sum, f) => sum + f.amount, 0)),
      tax: base(some.filter((f) => f.kind === "tax").reduce((sum, f) => sum + f.amount, 0)),
    })),
    fees: traded.reduce((sum, t) => sum + t.fee, 0),
    since: heldSince(traded, h.quantity),
    /** The first day with a reported price; before it, only trades say what it cost. */
    reportedFrom: days[0]?.day ?? h.day,
    prices: priceHistory(days, traded, h.currency),
    trades: traded.map((t) => ({
      id: t.externalId,
      day: t.day,
      side: t.side,
      quantity: t.quantity,
      price: t.price,
      fee: t.fee,
      currency: t.currency,
    })),
  };
}
export type Holding = NonNullable<Awaited<ReturnType<typeof loadHolding>>>;

// ------------------------------------------------------------ for Home

/** Something in Money to put right, worded for Home. */
export type MoneyTodo = { id: string; text: string; href: string };

/** How many days ahead an expiring IBKR token is worth a mention. */
const TOKEN_NOTICE_DAYS = 14;

/** Today in money: what went out, what the investments did, and what's waiting. */
/**
 * What was spent on each day with a payment, for comparing days with each
 * other. Money moved, invested or given away isn't spending, and leaves a zero.
 */
export async function spentByDay(userId: string, from: string, to: string): Promise<Map<string, number>> {
  const [settings, cats, rates, rows] = await Promise.all([
    getSettings(userId),
    listCategories(userId),
    loadRates(),
    db
      .select({
        day: paymentParts.day,
        currency: accounts.currency,
        categoryId: paymentParts.categoryId,
        into: sql<number>`coalesce(sum(${paymentParts.amount}) filter (where ${paymentParts.amount} > 0), 0)::float8`,
        out: sql<number>`coalesce(-sum(${paymentParts.amount}) filter (where ${paymentParts.amount} < 0), 0)::float8`,
      })
      .from(paymentParts)
      .innerJoin(accounts, eq(accounts.id, paymentParts.accountId))
      .where(and(eq(paymentParts.userId, userId), gte(paymentParts.day, from), lte(paymentParts.day, to)))
      .groupBy(paymentParts.day, accounts.currency, paymentParts.categoryId),
  ]);
  const kinds = new Map(cats.map((c) => [c.id, c.kind]));
  const days = new Map<string, number>();
  for (const { day, currency, categoryId, into, out } of rows) {
    const inBase = (amount: number) => convert(amount, currency, settings.currency, rates) ?? 0;
    const spent = netSpent({ into: inBase(into), out: inBase(out) }, categoryId ? kinds.get(categoryId) : undefined);
    days.set(day, (days.get(day) ?? 0) + spent);
  }
  return new Map([...days].map(([day, spent]) => [day, Math.max(0, spent)]));
}

export async function loadDailyMoney(userId: string, today: string) {
  const since = [monthStart(today), addDays(today, 1 - DAILY_DAYS)].sort()[0];
  // Enough report days for a full chart across weekends and public holidays.
  const marksSince = addDays(today, -DAILY_DAYS * 3);
  const [settings, list, cats, rates, moved, marks, deposits, toSort, brokers] = await Promise.all([
    getSettings(userId),
    listAccounts(userId),
    categoriesNow(userId, today),
    loadRates(),
    db
      .select({
        day: paymentParts.day,
        currency: accounts.currency,
        categoryId: paymentParts.categoryId,
        into: sql<number>`coalesce(sum(${paymentParts.amount}) filter (where ${paymentParts.amount} > 0), 0)::float8`,
        out: sql<number>`coalesce(-sum(${paymentParts.amount}) filter (where ${paymentParts.amount} < 0), 0)::float8`,
      })
      .from(paymentParts)
      .innerJoin(accounts, eq(accounts.id, paymentParts.accountId))
      .where(and(eq(paymentParts.userId, userId), gte(paymentParts.day, since), lte(paymentParts.day, today)))
      .groupBy(paymentParts.day, accounts.currency, paymentParts.categoryId),
    db
      .select({ accountId: accountBalances.accountId, day: accountBalances.day, value: accountBalances.balance })
      .from(accountBalances)
      .where(and(eq(accountBalances.userId, userId), gte(accountBalances.day, marksSince), lte(accountBalances.day, today))),
    db
      .select({ accountId: investmentFlows.accountId, day: investmentFlows.day, amount: investmentFlows.amount })
      .from(investmentFlows)
      .where(
        and(
          eq(investmentFlows.userId, userId),
          eq(investmentFlows.kind, "deposit"),
          gte(investmentFlows.day, marksSince),
        ),
      ),
    countToReview(userId),
    getBrokers(userId),
  ]);
  const unknown = new Set<string>();
  const inBase = (amount: number, currency: string) => {
    const value = convert(amount, currency, settings.currency, rates);
    if (value === null) unknown.add(currency);
    return value ?? 0;
  };
  // Only a broker reports every day. A balance typed in by hand isn't a result.
  const reported = new Map(list.filter((a) => a.fromBroker && !a.closed).map((a) => [a.id, a.currency]));
  const ofBroker = <T extends { accountId: string }>(rows: T[]) => rows.filter((r) => reported.has(r.accountId));
  const spending = dailySpending(
    moved.map((r) => ({ ...r, into: inBase(r.into, r.currency), out: inBase(r.out, r.currency) })),
    cats,
    today,
  );
  const gains = dailyGains(
    ofBroker(marks).map((m) => ({ ...m, value: inBase(m.value, reported.get(m.accountId)!) })),
    ofBroker(deposits).map((d) => ({ ...d, amount: inBase(d.amount, reported.get(d.accountId)!) })),
  );
  return {
    currency: settings.currency,
    hasAccounts: list.some((a) => !a.closed && !a.fromBroker),
    spending,
    investments: { connected: brokers.connected, days: gains },
    toSort,
    todos: moneyTodos(spending.tight, brokers, today),
    unknownCurrencies: [...unknown],
  };
}
export type DailyMoney = Awaited<ReturnType<typeof loadDailyMoney>>;

function moneyTodos(tight: { name: string; over: boolean }[], { ibkr: broker, tiger, moomoo }: Brokers, today: string): MoneyTodo[] {
  const todos: MoneyTodo[] = [];
  const days = broker ? daysBetween(today, broker.expiresOn) : null;
  if (days !== null && days <= TOKEN_NOTICE_DAYS) {
    todos.push({
      id: "token",
      text: days < 0 ? "Your IBKR token has expired" : days === 0 ? "Your IBKR token expires today" : `Your IBKR token expires in ${days} ${days === 1 ? "day" : "days"}`,
      href: "/money/investments",
    });
  } else if (broker?.lastError) {
    todos.push({ id: "broker", text: "IBKR's last update didn't work", href: "/money/investments" });
  }
  for (const [id, name, b] of [["tiger", "Tiger", tiger], ["moomoo", "moomoo", moomoo]] as const) {
    if (b && !b.signedIn && b.lastSyncAt) {
      todos.push({ id, text: `Sign in to ${name} again`, href: "/money/investments" });
    } else if (b?.signedIn && b.lastError) {
      todos.push({ id, text: `${name}'s last update didn't work`, href: "/money/investments" });
    }
  }
  for (const b of tight) {
    todos.push({ id: `budget:${b.name}`, text: `${b.name} is ${b.over ? "over its budget" : "close to its budget"}`, href: "/money/budgets" });
  }
  return todos;
}

// ------------------------------------------------------------- setup state

export async function getAlerts(userId: string) {
  const [row] = await db.select().from(inboundAddresses).where(eq(inboundAddresses.userId, userId));
  return row ?? null;
}

/** How far a forwarded email is known to get, for the Bank alerts screen. */
export async function checkAlerts(userId: string) {
  const row = await getAlerts(userId);
  if (!row) return null;
  const recent = await db
    .select({ id: emailIngestLog.id, subject: emailIngestLog.subject, status: emailIngestLog.status, receivedAt: emailIngestLog.receivedAt })
    .from(emailIngestLog)
    .where(eq(emailIngestLog.userId, userId))
    .orderBy(desc(emailIngestLog.receivedAt))
    .limit(5);
  const { testStartedAt, testedAt, testReading: reading, lastReceivedAt: bankAt } = row;
  // Exactly one open account, as when a real alert is booked.
  const matches = reading?.last4
    ? await db
        .select({ name: accounts.name })
        .from(accounts)
        .where(and(eq(accounts.userId, userId), eq(accounts.closed, false), sql`${reading.last4} = any(${accounts.last4})`))
    : [];
  const times = [testedAt, bankAt, recent[0]?.receivedAt].filter((t) => t != null).map(Number);
  return {
    token: row.token,
    code: row.gmailCode,
    link: row.gmailLink,
    /** Gmail's confirmation came the same way, though its time isn't kept. */
    confirmed: !!(row.gmailCode || row.gmailLink),
    reachedAt: times.length ? new Date(Math.max(...times)) : null,
    bankAt,
    waiting: !testedAt && !!testStartedAt && Date.now() - testStartedAt.getTime() < TEST_MINUTES * 60_000,
    test: testedAt ? { at: testedAt, reading, account: matches.length === 1 ? matches[0].name : null } : null,
    recent,
  };
}
export type AlertCheck = NonNullable<Awaited<ReturnType<typeof checkAlerts>>>;

