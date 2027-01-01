"use server";

import { revalidatePath } from "next/cache";
import { randomUUID } from "node:crypto";
import { headers } from "next/headers";
import { after } from "next/server";
import { z } from "zod";
import { refuseInSample } from "@/lib/auth";
import { addDays, isDay, monthStart } from "@/lib/days";
import { runAction, type Result } from "@/lib/problems/action";
import { todayFor } from "@/lib/profile/timezone";
import { canSeal } from "@/lib/secrets";
import { ensureAddress, forwardingAddress, startTest } from "@/modules/money/lib/email/ingest";
import { findOlderTrades, saveConnection, syncBroker } from "@/modules/money/lib/ibkr/sync";
import { importStatement as addStatement, undoImport as removeImport } from "@/modules/money/lib/bank-file/import";
import { BrokerError } from "@/modules/money/lib/answers";
import { readStatement, StatementError } from "@/modules/money/lib/bank-file/read";
import * as filing from "@/modules/money/lib/filing";
import * as moomoo from "@/modules/money/lib/moomoo/sync";
import * as tiger from "@/modules/money/lib/tiger/sync";
import * as transfers from "@/modules/money/lib/transfers/link";
import * as undo from "@/modules/money/lib/undo";
import { HOLDING_TYPES, TYPES } from "@/modules/money/lib/portfolio";
import * as store from "@/modules/money/store";

/** Failures already worded for the person. */
const OURS = [store.MoneyError, StatementError, BrokerError];
const known = (err: unknown) => (err instanceof Error && OURS.some((kind) => err instanceof kind) ? err.message : null);
/** Characters: years of transactions, and well under what a request may carry. */
const MOST_CSV = 5_000_000;

/** Runs one change for the signed-in person, and refreshes Money when it's done. */
const run = <T,>(doing: string, work: (userId: string) => Promise<T>): Promise<Result<T>> =>
  runAction({ place: "Money", doing, known }, async (userId) => {
    const data = await work(userId);
    revalidatePath("/money", "layout");
    return data;
  });

const id = z.string().uuid();
const amount = z.number().finite().min(-1e12).max(1e12).transform((n) => Math.round(n * 100) / 100);
const currency = z.string().regex(/^[A-Z]{3}$/, "Pick a currency.");
const last4 = z.array(z.string().regex(/^\d{4}$/, "Card and account endings are 4 digits.")).max(10);
const name = z.string().trim().min(1, "Give it a name.").max(80);
const day = z.string().refine(isDay, "Pick a date.");

const accountInput = z.object({
  name,
  kind: z.enum(["cash", "card", "investment", "loan"]),
  currency,
  last4,
});

export async function createAccount(input: z.input<typeof accountInput> & { balance: number }) {
  return run("add the account", async (userId) => {
    const { balance, ...account } = accountInput.extend({ balance: amount }).parse(input);
    return store.createAccount(userId, account, balance, await todayFor(userId));
  });
}

export async function updateAccount(
  accountId: string,
  input: { name: string; last4: string[]; closed: boolean; balance: number | null },
) {
  return run("save the account", async (userId) => {
    const change = z
      .object({ name, last4, closed: z.boolean(), balance: amount.nullable() })
      .parse(input);
    const { balance, ...rest } = change;
    const today = await todayFor(userId);
    await store.updateAccount(userId, id.parse(accountId), rest, today);
    // An ending added now may say where past moves went.
    if (rest.last4.length) await transfers.linkTransfers(userId);
    if (balance !== null) await store.setBalance(userId, accountId, balance, today);
    return null;
  });
}

export async function deleteAccount(accountId: string) {
  return run("delete the account", async (userId) => {
    await store.deleteAccount(userId, id.parse(accountId));
    return null;
  });
}

const goalInput = z.object({
  name,
  target: amount.refine((n) => n > 0, "Enter how much you want to save."),
  due: day.nullable(),
  accountId: id.nullable(),
  saved: amount.refine((n) => n >= 0, "What you've saved can't be below zero."),
});

/** Saves a savings goal, or adds one when there's no `goalId`. */
export async function saveGoal(goalId: string | null, input: z.input<typeof goalInput>) {
  return run("save the goal", async (userId) => {
    const goal = goalInput.parse(input);
    if (goalId) await store.updateGoal(userId, id.parse(goalId), goal);
    else await store.addGoal(userId, goal);
    return null;
  });
}

const targetsInput = z
  .partialRecord(z.enum(TYPES), z.number().int("Use whole percentages.").min(0).max(100))
  .transform((t) => Object.fromEntries(Object.entries(t).filter(([, n]) => n)) as typeof t)
  .refine((t) => [0, 100].includes(Object.values(t).reduce((sum, n) => sum + n, 0)), "The targets need to add up to 100%.");
const allocationInput = z.object({
  targets: targetsInput,
  types: z.record(z.string().max(60), z.enum(HOLDING_TYPES)).refine((t) => Object.keys(t).length <= 500, "That's too many holdings."),
});

/** The mix they aim for, and the types they gave holdings. */
export async function saveAllocation(input: z.input<typeof allocationInput>) {
  return run("save the allocation", async (userId) => {
    await store.saveSettings(userId, { allocation: allocationInput.parse(input) });
    return null;
  });
}

export async function deleteGoal(goalId: string) {
  return run("delete the goal", async (userId) => {
    await store.deleteGoal(userId, id.parse(goalId));
    return null;
  });
}

const transactionInput = z.object({
  accountId: z.string().uuid("Pick an account."),
  day,
  amount: amount.refine((n) => n !== 0, "Enter an amount."),
  merchant: z.string().trim().min(1, "Say who it was with.").max(120),
  categoryId: id.nullable(),
  note: z.string().trim().max(500).nullable().transform((n) => n || null),
});
export type TransactionForm = z.input<typeof transactionInput>;

/**
 * `from` says what is being saved: nothing yet, a transaction, or a waiting email.
 * Something new that looks like a payment already here isn't saved: the answer is
 * that payment, and `anyway` saves it once the person has said it's another one.
 * `added` is what a new one is called, and `undo` puts an older one back.
 */
export async function saveTransaction(
  from: { transaction?: string; email?: string; anyway?: boolean },
  input: TransactionForm,
  always: boolean,
) {
  return run("save the payment", async (userId) => {
    const values = transactionInput.parse(input);
    if (values.day > addDays(await todayFor(userId), 1)) {
      throw new store.MoneyError("That date hasn't happened yet.");
    }
    let bankText: string | null = null;
    let twin: store.Twin | null = null;
    const anyway = from.anyway === true;
    const added = randomUUID();
    const was = from.transaction && !always ? await undo.writeDown(userId, [id.parse(from.transaction)]) : null;
    if (from.transaction) {
      const saved = await store.updateTransaction(userId, id.parse(from.transaction), values);
      bankText = saved.description;
    } else if (from.email) twin = await store.bookEmail(userId, id.parse(from.email), values, { anyway, as: added });
    else twin = await store.addTransaction(userId, values, { anyway, id: added });
    if (always && bankText && values.categoryId) {
      await store.saveRule(userId, {
        contains: ruleText(bankText),
        merchant: values.merchant,
        categoryId: values.categoryId,
      });
    }
    if (!twin) await transfers.linkNew(userId, [from.transaction ?? added]);
    return { twin, added: from.transaction || twin ? null : added, undo: was };
  });
}

/**
 * The steady part of a bank's text: "GRAB* A-7QX2 SGP" is always "GRAB*…", and
 * "PayNow Transfer 1234567 To: A SHOP OTHR 12" is always to "A SHOP".
 */
function ruleText(description: string): string {
  const steady = description
    .replace(/^.*?\b(to|from):\s*(?=\S)/i, "")
    .replace(/\s+OTHR\b.*$/, "")
    .replace(/^\d{6,},\s*/, "")
    .split("*")[0]
    .replace(/\s+\d{4,}(\s.*)?$/, "")
    .trim();
  return (steady.length >= 3 ? steady : description).slice(0, 120);
}

export async function deleteTransaction(transactionId: string) {
  return run("delete the payment", async (userId) => {
    const was = await undo.writeDown(userId, [id.parse(transactionId)]);
    await store.deleteTransaction(userId, transactionId);
    return { undo: was };
  });
}

/** Files every waiting transaction of one place. */
export async function fileTransactions(transactionIds: string[], categoryId: string) {
  return run("save the category", async (userId) => {
    const ids = z.array(id).min(1).max(1000).parse(transactionIds);
    const was = await undo.writeDown(userId, ids);
    await store.fileTransactions(userId, ids, id.parse(categoryId));
    await transfers.linkNew(userId, ids);
    return { undo: was };
  });
}

export async function setCategory(transactionId: string, categoryId: string) {
  return run("save the category", async (userId) => {
    const was = await undo.writeDown(userId, [id.parse(transactionId)]);
    await store.setCategory(userId, transactionId, id.parse(categoryId));
    await transfers.linkNew(userId, [transactionId]);
    return { undo: was };
  });
}

/** Two payments that are one move between the person's own accounts. */
export async function joinPayments(out: string, into: string) {
  return run("link the transfer", async (userId) => {
    const ids = [id.parse(out), id.parse(into)];
    const was = await undo.writeDown(userId, ids);
    await transfers.joinPayments(userId, ids[0], ids[1]);
    return { undo: was };
  });
}

/** Which of the person's accounts a payment went to or came from. */
export async function setOtherAccount(transactionId: string, accountId: string) {
  return run("link the transfer", async (userId) => {
    const was = await undo.writeDown(userId, [id.parse(transactionId)]);
    await transfers.setOtherAccount(userId, transactionId, id.parse(accountId));
    return { undo: was };
  });
}

/** Those payments have no other side in the app. */
export async function keepApart(transactionIds: string[]) {
  return run("save that", async (userId) => {
    await transfers.keepApart(userId, z.array(id).min(1).max(2).parse(transactionIds));
    return null;
  });
}

/** What looked like a move wasn't one. */
export async function separatePayments(transactionId: string) {
  return run("separate the payments", async (userId) => {
    const was = await undo.writeDown(userId, [id.parse(transactionId)]);
    await transfers.separate(userId, transactionId);
    return { undo: was };
  });
}

const moveInput = z
  .object({
    from: z.string().uuid("Pick the account it left."),
    to: z.string().uuid("Pick the account it went to."),
    day,
    amount: amount.refine((n) => n > 0, "Enter an amount."),
    note: z.string().trim().max(500).nullable().transform((n) => n || null),
  })
  .refine((m) => m.from !== m.to, "Pick two different accounts.");

/** Adds a move between two accounts by hand: one payment in each. */
export async function moveMoney(input: z.input<typeof moveInput>, anyway = false) {
  return run("save the transfer", async (userId) => {
    const move = moveInput.parse(input);
    if (move.day > addDays(await todayFor(userId), 1)) throw new store.MoneyError("That date hasn't happened yet.");
    const [from, to] = await Promise.all([store.assertAccount(userId, move.from), store.assertAccount(userId, move.to)]);
    if (from.currency !== to.currency) {
      throw new store.MoneyError(`${from.name} is in ${from.currency} and ${to.name} in ${to.currency}. Add what left and what arrived as two payments.`);
    }
    const added = randomUUID();
    const twin = await store.addTransaction(
      userId,
      { accountId: from.id, day: move.day, amount: -move.amount, merchant: `To ${to.name}`, categoryId: await transfers.moveCategory(userId), note: move.note },
      { anyway: anyway === true, id: added },
    );
    if (!twin) await transfers.setOtherAccount(userId, added, to.id);
    return { twin, added: twin ? null : added };
  });
}

/** `share` is what counts as the person's own; null puts the payment back in one piece. */
export async function splitPayment(transactionId: string, share: number | null) {
  return run("split the payment", async (userId) => {
    const was = await undo.writeDown(userId, [id.parse(transactionId)]);
    await store.splitPayment(userId, transactionId, amount.nullable().parse(share));
    return { undo: was };
  });
}

/** Makes payments what they were before one of the changes above, which gave out the `note`. */
export async function undoPayments(note: string) {
  return run("undo that", (userId) => undo.putBack(userId, z.string().max(900_000).parse(note)));
}

/** Files everything waiting that the app's own rules can. */
export async function fileWaiting() {
  return run("file the payments", (userId) => filing.fileWaiting(userId));
}

export async function refile(transactionIds: string[], categoryId: string) {
  return run("save the category", async (userId) => {
    await filing.refile(userId, z.array(id).min(1).max(5000).parse(transactionIds), id.parse(categoryId));
    return null;
  });
}

export async function acceptFiled() {
  return run("save that", async (userId) => {
    await filing.acceptFiled(userId);
    return null;
  });
}

export async function unfile() {
  return run("put them back", async (userId) => {
    await filing.unfile(userId);
    return null;
  });
}

export async function importStatement(accountId: string, csv: string) {
  return run("add the payments", async (userId) => {
    const text = z.string().max(MOST_CSV, "That file is too big. Download fewer months at a time.").parse(csv);
    return addStatement(userId, id.parse(accountId), readStatement(text));
  });
}

export async function undoImport(importId: string) {
  return run("remove the import", async (userId) => {
    await removeImport(userId, id.parse(importId));
    return null;
  });
}

export async function dismissEmail(emailId: string) {
  return run("dismiss the email", async (userId) => {
    await store.dismissEmail(userId, id.parse(emailId));
    return null;
  });
}

export async function addCategory(input: { name: string; kind: store.Category["kind"] }) {
  return run("add the category", async (userId) => {
    await store.addCategory(userId, z.object({ name, kind: z.enum(["expense", "income", "transfer", "giving"]) }).parse(input));
    return null;
  });
}

const limit = z.number().min(0, "A budget can't be less than nothing.").max(1e12).transform((n) => Math.round(n * 100) / 100);

/** What categories get every month. Null takes a budget away. */
export async function setBudgets(input: { id: string; usual: number | null }[]) {
  return run("save the budgets", async (userId) => {
    await store.setBudgets(userId, z.array(z.object({ id, usual: limit.nullable() })).min(1).max(200).parse(input));
    return null;
  });
}

/** The budget for `month`, "2026-12", as so much more or less than its base. */
export async function changeBudget(categoryId: string, month: string, change: number) {
  return run("change the budget", async (userId) => {
    const today = await todayFor(userId);
    const day = [monthStart(today), monthStart(today, 1)].find((d) => d.startsWith(`${month}-`));
    // Left open since last month: what it shows as this month is over.
    if (!day) throw new store.MoneyError("A new month has started. Reload the page to see its budgets.");
    await store.changeBudget(userId, id.parse(categoryId), day, amount.parse(change));
    return null;
  });
}

export async function deleteCategory(categoryId: string) {
  return run("delete the category", async (userId) => {
    await store.deleteCategory(userId, id.parse(categoryId));
    return null;
  });
}

export async function saveRule(input: { contains: string; merchant: string | null; categoryId: string | null }) {
  return run("save the rule", async (userId) => {
    const values = z
      .object({
        contains: z.string().trim().min(2, "Use at least 2 letters to match on.").max(120),
        merchant: z.string().trim().max(120).nullable().transform((m) => m || null),
        categoryId: id.nullable(),
      })
      .refine((r) => r.merchant || r.categoryId, "Pick a category or a name.")
      .parse(input);
    await store.saveRule(userId, values);
    return null;
  });
}

export async function deleteRule(ruleId: string) {
  return run("delete the rule", async (userId) => {
    await store.deleteRule(userId, id.parse(ruleId));
    return null;
  });
}

export async function saveCurrency(value: string) {
  return run("save the currency", async (userId) => {
    await store.saveSettings(userId, { currency: currency.parse(value) });
    return null;
  });
}

export async function skipStep(step: "import" | "alerts" | "broker") {
  return run("hide that step", async (userId) => {
    const { skipped } = await store.getSettings(userId);
    await store.saveSettings(userId, { skipped: [...new Set([...skipped, z.enum(["import", "alerts", "broker"]).parse(step)])] });
    return null;
  });
}

/** Turns on alert forwarding: makes this person's address if they have none. */
export async function startAlertTest() {
  return run("start the test", async (userId) => {
    await refuseInSample();
    return startTest(userId);
  });
}

export async function startAlerts() {
  return run("turn on bank alerts", async (userId) => {
    await refuseInSample();
    const row = await ensureAddress(userId);
    const address = forwardingAddress(row.token);
    if (!address) throw new store.MoneyError("Email forwarding isn't set up on the server yet.");
    return address;
  });
}

export async function connectBroker(input: { token: string; queryId: string; expiresOn: string }) {
  return run("connect IBKR", async (userId) => {
    await refuseInSample();
    if (!canSeal()) throw new store.MoneyError("The server isn't ready to keep broker tokens yet.");
    const values = z
      .object({
        token: z.string().trim().regex(/^\d{10,40}$/, "The token is a long number."),
        queryId: z.string().trim().regex(/^\d{3,12}$/, "The query ID is a short number."),
        expiresOn: day,
      })
      .parse(input);
    await saveConnection(userId, values);
    const result = await syncBroker(userId);
    if (!result.ok) throw new store.MoneyError(result.error!);
    const today = await todayFor(userId);
    // A report a year, each a few seconds in the making: not worth waiting for.
    after(() => findOlderTrades(userId, result.accounts ?? [], today));
    return null;
  });
}

export async function syncBrokerNow() {
  return run("update from IBKR", async (userId) => {
    await refuseInSample();
    const result = await syncBroker(userId);
    if (!result.ok) throw new store.MoneyError(result.error!);
    return null;
  });
}

/** Asks Tiger for a sign-in to approve. What to do next shows on the page. */
export async function startTiger() {
  return run("start the Tiger sign-in", async (userId) => {
    await refuseInSample();
    if (!canSeal()) throw new store.MoneyError("The server isn't ready to keep broker sign-ins yet.");
    await tiger.startTiger(userId);
    return null;
  });
}

/** Asked every few seconds while someone is on Tiger's page, so the screen isn't refreshed each time. */
export async function checkTiger() {
  return runAction({ place: "Money", doing: "finish the Tiger sign-in", known }, async (userId) => {
    await refuseInSample();
    return tiger.checkTiger(userId);
  });
}

export async function cancelTiger() {
  return run("stop the Tiger sign-in", async (userId) => {
    await refuseInSample();
    await tiger.cancelTiger(userId);
    return null;
  });
}

export async function syncTigerNow() {
  return run("update from Tiger", async (userId) => {
    await refuseInSample();
    const result = await tiger.syncTiger(userId);
    if (!result.ok) throw new store.MoneyError(result.error!);
    return null;
  });
}

export async function disconnectTiger() {
  return run("disconnect Tiger", async (userId) => {
    await refuseInSample();
    await tiger.disconnectTiger(userId);
    return null;
  });
}

/**
 * Asks moomoo for a sign-in to approve. Where the person comes back to is taken
 * from this request's own origin, which Next.js has checked against the host.
 */
export async function startMoomoo() {
  return run("start the moomoo sign-in", async (userId) => {
    await refuseInSample();
    if (!canSeal()) throw new store.MoneyError("The server isn't ready to keep broker sign-ins yet.");
    const origin = (await headers()).get("origin");
    if (!origin || !URL.canParse(origin)) throw new Error("the request has no origin to come back to");
    await moomoo.startMoomoo(userId, new URL("/money/investments/moomoo", origin).href);
    return null;
  });
}

/** Asked every few seconds while someone is on moomoo's page. */
export async function checkMoomoo() {
  return runAction({ place: "Money", doing: "finish the moomoo sign-in", known }, async (userId) => {
    await refuseInSample();
    return moomoo.checkMoomoo(userId);
  });
}

const fromMoomoo = z.object({ state: z.string().min(1).max(500), code: z.string().min(1).max(4000).nullable() });

/** The person is back from moomoo's page, with what it put in the address. */
export async function finishMoomoo(back: z.input<typeof fromMoomoo>) {
  return run("finish the moomoo sign-in", async (userId) => {
    await refuseInSample();
    await moomoo.finishMoomoo(userId, fromMoomoo.parse(back));
    return null;
  });
}

export async function cancelMoomoo() {
  return run("stop the moomoo sign-in", async (userId) => {
    await refuseInSample();
    await moomoo.cancelMoomoo(userId);
    return null;
  });
}

export async function syncMoomooNow() {
  return run("update from moomoo", async (userId) => {
    await refuseInSample();
    const result = await moomoo.syncMoomoo(userId);
    if (!result.ok) throw new store.MoneyError(result.error!);
    return null;
  });
}

export async function disconnectMoomoo() {
  return run("disconnect moomoo", async (userId) => {
    await refuseInSample();
    await moomoo.disconnectMoomoo(userId);
    return null;
  });
}

/** `holding` is its address: the account's ID and the broker's own number for it. */
export async function setHoldingCost(holding: string, average: number | null) {
  return run("save the cost", async (userId) => {
    const [account, external = ""] = holding.split("_");
    const value = z.number().finite().positive("Type what you paid per share.").max(1e9).nullable().parse(average);
    await store.setHoldingCost(userId, id.parse(account), external, value);
    return null;
  });
}

export async function disconnectBroker() {
  return run("disconnect IBKR", async (userId) => {
    await store.disconnectBroker(userId);
    return null;
  });
}
