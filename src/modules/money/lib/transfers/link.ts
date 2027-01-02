// Links the two sides of money moved between a person's own accounts, and writes
// down the other side when only one was seen. All fixed rules; no AI sees them.
import { and, desc, eq, gte, inArray, isNotNull, isNull, lte, ne, notInArray, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { holdOn, type Tx } from "@/lib/db/hold";
import { addDays } from "@/lib/days";
import { report } from "@/lib/problems/report";
import { accounts, categories, emailIngestLog, statementImports, transactions } from "@/modules/money/db/schema";
import { isAway } from "@/modules/money/lib/bank-file/guess";
import { MoneyError } from "@/modules/money/store";
import { DAYS_APART, endingIn, pairUp, type Half } from "./match";

type Row = typeof transactions.$inferSelect;
type Mine = { id: string; name: string; kind: string; currency: string; last4: string[]; closed: boolean };

const my = (userId: string) => eq(transactions.userId, userId);

/**
 * One change to a person's payments at a time, for whatever may link two of
 * them, change one that is linked, or look through all accounts first. Taken
 * before any payment is read or locked, so two changes never wait for each other.
 */
export const holdPayments = (tx: Tx, userId: string) => holdOn(tx, `transfers:${userId}`);

/** The category moves are filed under: their own, or one made for it. */
export async function moveCategory(userId: string, on: Pick<typeof db, "select" | "insert"> = db): Promise<string | null> {
  const find = async () =>
    (
      await on
        .select({ id: categories.id })
        .from(categories)
        .where(and(eq(categories.userId, userId), eq(categories.kind, "transfer")))
        .orderBy(sql`lower(${categories.name}) <> 'transfer'`, categories.name)
        .limit(1)
    )[0]?.id;
  const known = await find();
  if (known) return known;
  for (const name of ["Transfer", "Between my accounts"]) {
    const [made] = await on.insert(categories).values({ userId, name, kind: "transfer" }).onConflictDoNothing().returning({ id: categories.id });
    if (made) return made.id;
  }
  return null;
}

const ownAccounts = (on: Pick<typeof db, "select">, userId: string): Promise<Mine[]> =>
  on
    .select({ id: accounts.id, name: accounts.name, kind: accounts.kind, currency: accounts.currency, last4: accounts.last4, closed: accounts.closed })
    .from(accounts)
    .where(and(eq(accounts.userId, userId), isNull(accounts.brokerAccountId)));

/** Every payment without its other side from `since` to `until`, and what is known about where that is. */
async function readHalves(on: Pick<typeof db, "select" | "selectDistinct">, userId: string, mine: Mine[], since?: string, until?: string) {
  if (mine.length < 2) return [];
  const [rows, before] = await Promise.all([
    on
      .select({
        row: transactions,
        kind: categories.kind,
        // Only an alert the bank worded as a move to an own account has these.
        named: sql<string | null>`case when ${emailIngestLog.parsed}->>'own' = 'true' then ${emailIngestLog.parsed}->>'other4' end`,
      })
      .from(transactions)
      .leftJoin(categories, eq(categories.id, transactions.categoryId))
      .leftJoin(emailIngestLog, and(eq(emailIngestLog.transactionId, transactions.id), eq(emailIngestLog.status, "booked")))
      .where(
        and(
          my(userId),
          isNull(transactions.pairId),
          eq(transactions.apart, false),
          // An amount that was only estimated proves nothing.
          isNull(transactions.originalAmount),
          inArray(transactions.accountId, mine.map((a) => a.id)),
          since ? gte(transactions.day, since) : undefined,
          until ? lte(transactions.day, until) : undefined,
        ),
      ),
    // Where moves by this name went the other times.
    on
      .selectDistinct({
        accountId: transactions.accountId,
        place: sql<string>`lower(${transactions.merchant})`,
        out: sql<boolean>`${transactions.amount} < 0`,
        // Names spelled out: Drizzle leaves the table off, and o has the same ones.
        other: sql<string>`(select o.account_id from transactions o where o.id = "transactions"."pair_id")`,
      })
      .from(transactions)
      .where(and(my(userId), isNotNull(transactions.pairId), ne(transactions.source, "transfer"))),
  ]);
  const key = (accountId: string, place: string, out: boolean) => [accountId, place, out].join("|");
  const learned = Map.groupBy(before, (b) => key(b.accountId, b.place, b.out));
  const holding = (ending: string | null, not: string) => {
    const found = ending ? mine.filter((a) => a.id !== not && a.last4.includes(ending)) : [];
    return found.length === 1 ? found[0].id : null;
  };
  return rows.map(({ row, kind, named }): { row: Row; half: Half } => {
    const said = kind === "transfer" ? "transfer" : !row.categoryId ? null : row.filedByApp ? "guess" : "other";
    const times = said === "transfer" ? (learned.get(key(row.accountId, row.merchant.toLowerCase(), row.amount < 0)) ?? []) : [];
    return {
      row,
      half: {
        id: row.id,
        accountId: row.accountId,
        card: mine.find((a) => a.id === row.accountId)?.kind === "card",
        currency: mine.find((a) => a.id === row.accountId)!.currency,
        day: row.day,
        amount: row.amount,
        said,
        away: isAway(row.merchant),
        other: holding(named ?? endingIn(row.description), row.accountId) ?? (times.length === 1 ? times[0].other : null),
      },
    };
  });
}

/** Files both under a move and lets each know the other. */
async function join(tx: Tx, userId: string, a: Row, b: Row, category: string | null, kinds: Map<string, string>) {
  for (const [row, other] of [[a, b], [b, a]]) {
    const filed = row.categoryId !== null && kinds.get(row.categoryId) === "transfer";
    await tx
      .update(transactions)
      .set({
        pairId: other.id,
        needsReview: false,
        ...(filed ? {} : { categoryId: category, filedByApp: true, friendsPart: null, friendsCategoryId: null }),
      })
      .where(and(my(userId), eq(transactions.id, row.id)));
  }
}

/** Writes down the side of a move that no bank has told the app about. */
async function writeOtherSide(tx: Tx, userId: string, row: Row, to: Mine, from: string, category: string | null, kinds: Map<string, string>) {
  const [made] = await tx
    .insert(transactions)
    .values({
      userId,
      accountId: to.id,
      day: row.day,
      amount: -row.amount,
      description: row.amount < 0 ? `From ${from}` : `To ${from}`,
      merchant: row.amount < 0 ? `From ${from}` : `To ${from}`,
      categoryId: category,
      source: "transfer",
      // What came with a file goes with it, and a balance set since knows about both.
      importId: row.importId,
      createdAt: row.createdAt,
    })
    .returning();
  await join(tx, userId, row, made, category, kinds);
  return made.id;
}

const kindsOf = async (tx: Tx, userId: string) =>
  new Map((await tx.select({ id: categories.id, kind: categories.kind }).from(categories).where(eq(categories.userId, userId))).map((c) => [c.id, c.kind as string]));

/**
 * Finds what moved between a person's own accounts from `since` to `until`, or
 * ever. Sides that are both here are linked; when the bank named the other
 * account and that side is missing, it is written down. Returns how many moves.
 */
export async function linkTransfers(userId: string, since?: string, until?: string): Promise<number> {
  return db.transaction(async (tx) => {
    await holdPayments(tx, userId);
    const mine = await ownAccounts(tx, userId);
    const halves = await readHalves(tx, userId, mine, since && addDays(since, -DAYS_APART), until && addDays(until, DAYS_APART));
    const { sure, maybe } = pairUp(halves.map((h) => h.half));
    const missing = halves.filter(({ half }) => half.other && !sure.some((p) => p.out === half.id || p.into === half.id) && !maybe.some((p) => p.out === half.id || p.into === half.id) && half.said !== "other");
    if (!sure.length && !missing.length) return 0;

    const [category, kinds] = [await moveCategory(userId, tx), await kindsOf(tx, userId)];
    const byId = new Map(halves.map(({ row }) => [row.id, row]));
    for (const p of sure) await join(tx, userId, byId.get(p.out)!, byId.get(p.into)!, category, kinds);

    // An account whose own file covers those days would have had it.
    const covered = missing.length
      ? await tx
          .select({ accountId: transactions.accountId, from: sql<string>`min(${transactions.day})::text`, to: sql<string>`max(${transactions.day})::text` })
          .from(transactions)
          .innerJoin(statementImports, and(eq(statementImports.id, transactions.importId), eq(statementImports.accountId, transactions.accountId)))
          .where(and(my(userId), eq(transactions.source, "file")))
          .groupBy(transactions.accountId, transactions.importId)
      : [];
    let written = 0;
    for (const { row, half } of missing) {
      const to = mine.find((a) => a.id === half.other);
      const from = mine.find((a) => a.id === half.accountId)!;
      if (!to || to.closed || to.currency !== from.currency) continue;
      if (covered.some((c) => c.accountId === to.id && c.from <= addDays(row.day, -DAYS_APART) && c.to >= addDays(row.day, DAYS_APART))) continue;
      await writeOtherSide(tx, userId, row, to, from.name, category, kinds);
      written++;
    }
    return sure.length + written;
  });
}

/** The same for a few payments that have just come in or been changed. Never stops what brought them. */
export async function linkNew(userId: string, ids: string[]): Promise<void> {
  if (!ids.length) return;
  try {
    const [span] = await db
      .select({ from: sql<string | null>`min(${transactions.day})::text`, to: sql<string | null>`max(${transactions.day})::text` })
      .from(transactions)
      .where(and(my(userId), inArray(transactions.id, ids), isNull(transactions.pairId)));
    if (span.from && span.to) await linkTransfers(userId, span.from, span.to);
  } catch (err) {
    report("Linking a transfer", err);
  }
}

/** Everyone's, once a day: a side that came late, and payments from before the app did this. One person's failure doesn't stop the rest. */
export async function linkAllTransfers() {
  const people = await db
    .select({ userId: accounts.userId })
    .from(accounts)
    .where(isNull(accounts.brokerAccountId))
    .groupBy(accounts.userId)
    .having(sql`count(*) > 1`);
  let linked = 0;
  for (const { userId } of people) {
    linked += await linkTransfers(userId).catch((err) => {
      report("Linking transfers", err, { userId });
      return 0;
    });
  }
  return { people: people.length, linked };
}

export type OneSide = { id: string; day: string; amount: number; currency: string; merchant: string; accountId: string };
export type MaybeMove = { out: OneSide; into: OneSide };

/** Pairs that look like a move, for their owner to say. */
export async function listMaybe(userId: string): Promise<MaybeMove[]> {
  const mine = await ownAccounts(db, userId);
  const halves = await readHalves(db, userId, mine);
  const byId = new Map(halves.map(({ row, half }) => [row.id, { id: row.id, day: row.day, amount: row.amount, currency: half.currency, merchant: row.merchant, accountId: row.accountId }]));
  return pairUp(halves.map((h) => h.half))
    .maybe.map((p) => ({ out: byId.get(p.out)!, into: byId.get(p.into)! }))
    .sort((a, b) => (a.out.day < b.out.day ? 1 : -1))
    .slice(0, 20);
}

const unanswered = (userId: string) =>
  and(
    my(userId),
    isNull(transactions.pairId),
    eq(transactions.apart, false),
    eq(emailIngestLog.status, "booked"),
    sql`${emailIngestLog.parsed}->>'own' = 'true'`,
  );

/** Moves the bank told of whose other account the app doesn't know yet. */
export async function listHalfMoves(userId: string): Promise<(OneSide & { ending: string | null })[]> {
  return db
    .select({
      id: transactions.id,
      day: transactions.day,
      amount: transactions.amount,
      currency: accounts.currency,
      merchant: transactions.merchant,
      accountId: transactions.accountId,
      ending: sql<string | null>`${emailIngestLog.parsed}->>'other4'`,
    })
    .from(transactions)
    .innerJoin(accounts, eq(accounts.id, transactions.accountId))
    .innerJoin(emailIngestLog, eq(emailIngestLog.transactionId, transactions.id))
    .where(unanswered(userId))
    .orderBy(desc(transactions.day))
    .limit(20);
}

export async function countHalfMoves(userId: string): Promise<number> {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(transactions)
    .innerJoin(emailIngestLog, eq(emailIngestLog.transactionId, transactions.id))
    .where(unanswered(userId));
  return row.n;
}

/** Two payments their owner says are one move. */
export async function joinPayments(userId: string, a: string, b: string) {
  await db.transaction(async (tx) => {
    await holdPayments(tx, userId);
    const rows = await tx.select().from(transactions).where(and(my(userId), inArray(transactions.id, [a, b]), isNull(transactions.pairId)));
    const [x, y] = rows;
    if (rows.length !== 2 || x.accountId === y.accountId || x.amount !== -y.amount) {
      throw new MoneyError("Those payments have changed. Reload the page and try again.");
    }
    await join(tx, userId, x, y, await moveCategory(userId, tx), await kindsOf(tx, userId));
  });
}

/**
 * Where a payment went to, or came from: another of the person's accounts. Takes
 * the payment there that fits, or writes one down. An ending the bank's alert
 * named is remembered as that account's, so the next one needs no asking.
 */
export async function setOtherAccount(userId: string, id: string, accountId: string) {
  await db.transaction(async (tx) => {
    await holdPayments(tx, userId);
    const [[row], mine] = await Promise.all([
      tx.select().from(transactions).where(and(my(userId), eq(transactions.id, id), isNull(transactions.pairId))),
      ownAccounts(tx, userId),
    ]);
    if (!row) throw new MoneyError("That payment has changed. Reload the page and try again.");
    const [from, to] = [mine.find((a) => a.id === row.accountId), mine.find((a) => a.id === accountId)];
    if (!from || !to || from === to) throw new MoneyError("Pick another of your accounts.");
    if (from.currency !== to.currency) {
      throw new MoneyError(`${to.name} is in ${to.currency}, so what arrived isn't the same amount. Add that side as a payment of its own.`);
    }
    const [there] = await tx
      .select()
      .from(transactions)
      .leftJoin(categories, eq(categories.id, transactions.categoryId))
      .where(
        and(
          my(userId),
          eq(transactions.accountId, to.id),
          eq(transactions.amount, -row.amount),
          isNull(transactions.pairId),
          gte(transactions.day, addDays(row.day, -DAYS_APART)),
          lte(transactions.day, addDays(row.day, DAYS_APART)),
          or(isNull(categories.kind), eq(categories.kind, "transfer"), eq(transactions.filedByApp, true)),
        ),
      )
      .orderBy(sql`abs(${transactions.day} - ${row.day}::date)`)
      .limit(1);
    const [category, kinds] = [await moveCategory(userId, tx), await kindsOf(tx, userId)];
    if (there) await join(tx, userId, row, there.transactions, category, kinds);
    else await writeOtherSide(tx, userId, row, to, from.name, category, kinds);
    await tx.update(transactions).set({ apart: false }).where(and(my(userId), eq(transactions.id, id)));

    const [told] = await tx
      .select({ ending: sql<string | null>`${emailIngestLog.parsed}->>'other4'` })
      .from(emailIngestLog)
      .where(and(eq(emailIngestLog.userId, userId), eq(emailIngestLog.transactionId, id), eq(emailIngestLog.status, "booked")));
    if (told?.ending && to.last4.length < 10 && !mine.some((a) => a.last4.includes(told.ending!))) {
      await learnEnding(tx, userId, to.id, told.ending);
    }
  });
}

/** Adds an ending to those the account has by now, which a file or an email may just have added to. */
export const learnEnding = (tx: Tx, userId: string, accountId: string, ending: string) =>
  tx
    .update(accounts)
    .set({ last4: sql`array_append(${accounts.last4}, ${ending})` })
    .where(and(eq(accounts.userId, userId), eq(accounts.id, accountId), sql`${ending} <> all(${accounts.last4})`));

/** These have no other side here, and aren't asked about again. */
export async function keepApart(userId: string, ids: string[]) {
  await db.update(transactions).set({ apart: true }).where(and(my(userId), inArray(transactions.id, ids), isNull(transactions.pairId)));
}

/** It was no move after all: both sides are ordinary payments again, waiting for a category. */
export async function separate(userId: string, id: string) {
  await db.transaction(async (tx) => {
    await holdPayments(tx, userId);
    const both = await tx.select().from(transactions).where(and(my(userId), or(eq(transactions.id, id), eq(transactions.pairId, id))));
    if (both.length !== 2) throw new MoneyError("That payment has changed. Reload the page and try again.");
    await drop(tx, userId, both.filter((r) => r.source === "transfer").map((r) => r.id));
    await tx
      .update(transactions)
      .set({ pairId: null, apart: true, categoryId: null, needsReview: true, filedByApp: false })
      .where(and(my(userId), inArray(transactions.id, both.filter((r) => r.source !== "transfer").map((r) => r.id))));
  });
}

const drop = (tx: Pick<typeof db, "delete">, userId: string, ids: string[]) =>
  ids.length ? tx.delete(transactions).where(and(my(userId), inArray(transactions.id, ids), eq(transactions.source, "transfer"))) : null;

/**
 * After payments were changed: a move filed as something else is no move any
 * more, and one the app wrote the other side of takes that side along. Part of
 * the change itself, which began with `holdPayments`.
 */
export async function settleMoves(tx: Tx, userId: string, ids: string[]) {
  if (!ids.length) return;
  const rows = await tx
    .select({ row: transactions, kind: categories.kind })
    .from(transactions)
    .leftJoin(categories, eq(categories.id, transactions.categoryId))
    .where(and(my(userId), inArray(transactions.id, ids), isNotNull(transactions.pairId)));
  if (!rows.length) return;
  const partners = new Map(
    (await tx.select().from(transactions).where(and(my(userId), inArray(transactions.id, rows.map((r) => r.row.pairId!))))).map((p) => [p.id, p]),
  );
  for (const { row, kind } of rows) {
    const other = partners.get(row.pairId!);
    if (!other) continue;
    const moved = kind === "transfer" && row.accountId !== other.accountId;
    if (moved && row.amount === -other.amount && (other.source !== "transfer" || other.day === row.day)) continue;
    if (moved && other.source === "transfer") {
      await tx.update(transactions).set({ amount: -row.amount, day: row.day }).where(and(my(userId), eq(transactions.id, other.id)));
      continue;
    }
    // What the app wrote down was only the other half of this. Changed by hand, it's their own.
    if (other.source === "transfer") await drop(tx, userId, [other.id]);
    await tx
      .update(transactions)
      .set({ pairId: null, apart: true, source: sql`case when ${transactions.source} = 'transfer' then 'manual' else ${transactions.source} end` })
      .where(and(my(userId), inArray(transactions.id, [row.id, other.id])));
  }
}

/** Deletes a payment, and the other side with it if only the app wrote that down. */
export async function deleteWithMove(userId: string, id: string) {
  await db.transaction(async (tx) => {
    await holdPayments(tx, userId);
    await drop(tx, userId, (await tx.select({ id: transactions.id }).from(transactions).where(and(my(userId), eq(transactions.pairId, id)))).map((r) => r.id));
    // The bank's side stays, and isn't given another half again.
    const [gone] = await tx.delete(transactions).where(and(my(userId), eq(transactions.id, id))).returning();
    if (gone?.source === "transfer" && gone.pairId) {
      await tx.update(transactions).set({ apart: true }).where(and(my(userId), eq(transactions.id, gone.pairId)));
    }
  });
}

/** Before payments are put back as they were: what was written down or linked since lets go of them. */
export async function letGo(tx: Tx, userId: string, ids: string[]) {
  const since = and(my(userId), inArray(transactions.pairId, ids), notInArray(transactions.id, ids));
  await tx.delete(transactions).where(and(since, eq(transactions.source, "transfer")));
  await tx.update(transactions).set({ pairId: null }).where(and(my(userId), or(inArray(transactions.id, ids), inArray(transactions.pairId, ids))));
}
