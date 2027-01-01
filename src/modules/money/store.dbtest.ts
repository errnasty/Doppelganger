import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { profiles } from "@/lib/db/schema";
import { addDays, dayIn } from "@/lib/days";
import { ensureAddress, forgetOldEmails, forwardingAddress, ingestEmail, KEEP_EMAIL_DAYS, startTest } from "./lib/email/ingest";
import type { InboundEmail } from "./lib/email/message";
import { importStatement, listImports, undoImport } from "./lib/bank-file/import";
import { acceptFiled, classify, countFileable, countFiled, fileWaiting, listFiled, refile, unfile } from "./lib/filing";
import { readStatement } from "./lib/bank-file/read";
import { parseFlex } from "./lib/ibkr/flex";
import { findOlderTrades, saveConnection, syncBroker } from "./lib/ibkr/sync";
import { periodOf } from "./lib/insights";
import { loadMarket } from "./lib/market/store";
import { storeStatement } from "./lib/statement";
import { cancelMoomoo, checkMoomoo, disconnectMoomoo, finishMoomoo, startMoomoo, syncMoomoo } from "./lib/moomoo/sync";
import { checkTiger, disconnectTiger, startTiger, syncTiger } from "./lib/tiger/sync";
import { createMoomoo, moomooFetch } from "../../../e2e/mock-moomoo.mjs";
import { createTiger, tigerFetch } from "../../../e2e/mock-tiger.mjs";
import { yahoo } from "../../../e2e/mock-yahoo.mjs";
import { brokerConnections, categories, emailIngestLog, fxRates, holdingDays, holdings, investmentFlows, marketData, moomooConnections, tigerConnections, trades, transactions } from "./db/schema";
import { putBack, writeDown } from "./lib/undo";
import { searchMoney } from "./lib/search";
import { aboutMoney } from "./about";
import * as store from "./store";
import { allocationOf, compareWithIndex, loadCurrencyEffect, loadExpectedDividends, loadTypes } from "./world";

const [ADA, BOB, PIA] = [randomUUID(), randomUUID(), randomUUID()];
const TODAY = dayIn("Asia/Singapore");
const [YEAR, MONTH, DAY] = TODAY.split("-");
const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

beforeAll(async () => {
  await db.insert(profiles).values([{ id: ADA }, { id: BOB }, { id: PIA }]);
});
afterAll(async () => {
  await db.delete(profiles).where(inArray(profiles.id, [ADA, BOB, PIA]));
});

const alert = (token: string, id: string, amount: string, more = ""): InboundEmail => ({
  to: [`hook+${token}@example.com`],
  from: "ibanking.alert@dbs.com",
  subject: "Transaction Alerts",
  messageId: id,
  sent: TODAY,
  text: `Date & Time: ${DAY} ${MONTHS[Number(MONTH) - 1]} ${YEAR} 00:01 (SGT)\nAmount: ${amount}\nFrom: DBS/POSB card ending 1234\nTo: CORNER STALL SINGAPORE SGP\n${more}`,
});

describe("one person's money", () => {
  let card: string;
  let food: string;

  it("starts with an account and starter categories", async () => {
    card = await store.createAccount(ADA, { name: "Card", kind: "card", currency: "SGD", last4: ["1234"] }, -100, TODAY);
    const cats = await store.listCategories(ADA);
    food = cats.find((c) => c.name === "Food & drink")!.id;
    expect(cats.length).toBeGreaterThan(10);
  });

  it("books a bank alert once, and counts it on top of the balance set earlier that day", async () => {
    const { token } = await ensureAddress(ADA);
    expect((await ensureAddress(ADA)).token).toBe(token);
    expect(await ingestEmail(alert(token, "a1", "SGD4.50"))).toBe("booked");
    expect(await ingestEmail(alert(token, "a1", "SGD4.50"))).toBe("duplicate");
    const { transactions } = await store.listTransactions(ADA, {});
    expect(transactions).toHaveLength(1);
    expect(transactions[0]).toMatchObject({ amount: -4.5, merchant: "Corner Stall", categoryId: null, day: TODAY });
    const overview = await store.loadOverview(ADA, TODAY, 30);
    expect(overview.accounts[0].balance).toBe(-104.5);
    expect(overview.netWorth.at(-1)?.value).toBe(-104.5);
    expect(overview.spending).toEqual([{ categoryId: null, name: "No category yet", spent: 4.5, limit: null }]);
  });

  it("files later ones by the rule, and clears what waited for it", async () => {
    await store.saveRule(ADA, { contains: "corner stall", merchant: "Corner Stall", categoryId: food });
    expect(await store.countToReview(ADA)).toBe(0);
    const { token } = await ensureAddress(ADA);
    await ingestEmail(alert(token, "a2", "SGD5.50"));
    expect(await store.countToReview(ADA)).toBe(0);
    const { spending, months } = await store.loadOverview(ADA, TODAY, 30);
    expect(spending).toEqual([{ categoryId: food, name: "Food & drink", spent: 10, limit: null }]);
    expect(months.at(-1)).toMatchObject({ into: 0, out: 10 });
  });

  it("keeps an uncertain email out of every balance until its owner books it", async () => {
    const { token } = await ensureAddress(ADA);
    const declined = alert(token, "a3", "SGD70.00", "This was declined.");
    expect(await ingestEmail(declined)).toBe("waiting");
    expect(await ingestEmail({ ...alert(token, "a4", "SGD9.00"), text: alert(token, "", "SGD9.00").text.replace("1234", "9999") })).toBe("waiting");
    expect((await store.loadOverview(ADA, TODAY, 30)).accounts[0].balance).toBe(-110);
    const waiting = await store.listWaitingEmails(ADA);
    expect(waiting).toHaveLength(2);
    const other = waiting.find((w) => w.parsed?.last4 === "9999")!;
    await store.bookEmail(ADA, other.id, { accountId: card, day: TODAY, amount: -9, merchant: "Corner Stall", categoryId: food, note: null });
    // Its card is recognised from now on.
    expect((await store.listAccounts(ADA))[0].last4).toEqual(["1234", "9999"]);
    await expect(store.bookEmail(ADA, other.id, { accountId: card, day: TODAY, amount: -9, merchant: "x", categoryId: null, note: null })).rejects.toThrow(/already/);
    await store.dismissEmail(ADA, waiting.find((w) => w !== other)!.id);
    expect(await store.countToReview(ADA)).toBe(0);
  });

  it("gives a reversed UOB payment back once, under the category it had, and asks when the payment isn't here", async () => {
    const { token } = await ensureAddress(ADA);
    const before = await store.loadOverview(ADA, TODAY, 30);
    const day = (sep: string, month: string) => [DAY, month, YEAR.slice(2)].join(sep);
    const uob = (id: string, subject: string, text: string): InboundEmail => ({ ...alert(token, id, ""), from: "unialerts@uobgroup.com", subject, text });
    const paid = (id: string, shop: string) => uob(id, "UOB - Transaction Alert", `A transaction of SGD 14.70 was made with your UOB Card ending 1234 on ${day("/", MONTH)} at ${shop}. If unauthorised, call us.`);
    const back = (id: string, shop: string, at = "8:20PM") =>
      uob(id, "Your transaction has been reversed", `A transaction of 14.70 SGD made with your UOB card ending 1234 on ${day(" ", MONTHS[Number(MONTH) - 1])}, ${at} at ${shop} has been reversed.`);
    expect(await ingestEmail(paid("u1", "CORNER STALL"))).toBe("booked");
    expect(await ingestEmail(back("u2", "CORNER STALL"))).toBe("booked");
    const after = await store.loadOverview(ADA, TODAY, 30);
    expect(after.accounts[0].balance).toBe(before.accounts[0].balance);
    expect(after.spending.map((s) => [s.name, s.spent.toFixed(2)])).toEqual(before.spending.map((s) => [s.name, s.spent.toFixed(2)]));
    // There is one payment to give back, and it has been.
    expect(await ingestEmail(back("u3", "CORNER STALL", "9:45PM"))).toBe("waiting");
    expect(await ingestEmail(back("u4", "ELSEWHERE"))).toBe("waiting");
    expect((await store.loadOverview(ADA, TODAY, 30)).accounts[0].balance).toBe(before.accounts[0].balance);
    for (const w of await store.listWaitingEmails(ADA)) await store.dismissEmail(ADA, w.id);
  });

  it("doesn't guess what PayNow money is for when the bank doesn't say who sent it", async () => {
    const { token } = await ensureAddress(ADA);
    const mine = async () => (await store.listTransactions(ADA, { search: "paynow received" })).transactions;
    const got = (id: string, at: string): InboundEmail => ({
      ...alert(token, id, ""),
      from: "unialerts@uobgroup.com",
      subject: "UOB-PayNow transfer received",
      text: `You have received SGD 6.00 in your PayNow-linked account ending 1234 on ${DAY}-${MONTHS[Number(MONTH) - 1]}-${YEAR} ${at}.`,
    });
    expect(await ingestEmail(got("p1", "07:09AM"))).toBe("booked");
    const [first] = await mine();
    const income = (await store.listCategories(ADA)).find((c) => c.kind === "income")!.id;
    await store.setCategory(ADA, first.id, income);
    expect(await ingestEmail(got("p2", "08:15AM"))).toBe("booked");
    const both = await mine();
    expect(both.map((t) => t.categoryId).sort()).toEqual([income, null].sort());
    for (const t of both) await store.deleteTransaction(ADA, t.id);
  });

  it("doesn't count moving money between accounts as spending", async () => {
    const transfer = (await store.listCategories(ADA)).find((c) => c.kind === "transfer")!.id;
    const before = (await store.loadOverview(ADA, TODAY, 30)).months.at(-1);
    await store.addTransaction(ADA, { accountId: card, day: TODAY, amount: 50, merchant: "Card payment", categoryId: transfer, note: null });
    expect((await store.loadOverview(ADA, TODAY, 30)).months.at(-1)).toEqual(before);
  });

  it("setting the balance again corrects it from here on", async () => {
    await store.setBalance(ADA, card, -20, TODAY);
    expect((await store.loadOverview(ADA, TODAY, 30)).accounts[0].balance).toBe(-20);
  });

  it("counts a closed account until the day it was closed, and again once reopened", async () => {
    const before = (await store.loadOverview(ADA, TODAY, 30)).netWorth;
    const id = await store.createAccount(ADA, { name: "Old", kind: "cash", currency: "SGD", last4: [] }, 500, TODAY);
    const worth = async () => (await store.loadOverview(ADA, TODAY, 30)).netWorth.at(-1)!.value;
    expect(await worth()).toBeCloseTo(before.at(-1)!.value + 500);
    await store.updateAccount(ADA, id, { closed: true }, TODAY);
    expect(await worth()).toBeCloseTo(before.at(-1)!.value);
    const { accounts, closed } = await store.loadOverview(ADA, TODAY, 30);
    expect(accounts.some((a) => a.id === id)).toBe(false);
    expect(closed).toEqual([{ id, name: "Old" }]);
    // Saving it again later doesn't move the day, and the days before keep what it held.
    await store.updateAccount(ADA, id, { closed: true }, addDays(TODAY, 3));
    const later = (await store.balanceHistory(ADA, addDays(TODAY, -1), addDays(TODAY, 1))).get(id)!;
    expect(later.map((d) => d.balance)).toEqual([500, 0, 0]);
    await store.updateAccount(ADA, id, { closed: false }, TODAY);
    expect(await worth()).toBeCloseTo(before.at(-1)!.value + 500);
    await store.deleteAccount(ADA, id);
  });

  it("says which currency has no rate instead of guessing", async () => {
    const id = await store.createAccount(ADA, { name: "Odd", kind: "cash", currency: "XTS", last4: [] }, 5, TODAY);
    const o = await store.loadOverview(ADA, TODAY, 30);
    expect(o.unknownCurrencies).toEqual(["XTS"]);
    await store.deleteAccount(ADA, id);
  });
});

describe("a bank's file", () => {
  const [EVE, MAL] = [randomUUID(), randomUUID()];
  const CARD = "4111-1111-1111-4242";
  const [d1, d2, d3, d4] = [-20, -18, -12, -10].map((n) => addDays(TODAY, n));
  const words = (day: string) => `${day.slice(8)} ${MONTHS[Number(day.slice(5, 7)) - 1]} ${day.slice(0, 4)}`;
  const paid = (day: string) => words(day).slice(0, 6).replace(" ", "");
  const ride = (day: string, n: number) => `${words(addDays(day, 1))},UMC-S,"X SGP ${paid(day)} ${CARD} 00${n}",RIDES CO SINGAPORE SGP ${paid(day)},${CARD},${n},Settled,1,`;
  const file = (asAt: string, held: string, ...lines: string[]) =>
    readStatement(
      [
        "Account Details For:,Test Savings 100-20030-4",
        `Statement as at:,${words(asAt)}`,
        `Available Balance:,SGD ${held}`,
        "Transaction Date,Transaction Code,Description,Transaction Ref1,Transaction Ref2,Transaction Ref3,Status,Debit Amount,Credit Amount",
        ...lines,
      ].join("\n"),
    );
  const abroad = `${words(d2)},MST,X USA ${paid(d2)} ${CARD} USD9.00 7,HOSTING CO SOMEWHERE USA ${paid(d2)},${CARD} USD9.00,7,Settled,11.9,`;
  const pay = `${words(d3)},SAL,EMPLOYER,EMPLOYER,,,Settled,,"3,000"`;
  let account: string;

  beforeAll(async () => {
    await db.insert(profiles).values([{ id: EVE }, { id: MAL }]);
    account = await store.createAccount(EVE, { name: "Savings", kind: "cash", currency: "SGD", last4: ["0304"] }, 500, TODAY);
  });
  afterAll(async () => {
    await db.delete(profiles).where(inArray(profiles.id, [EVE, MAL]));
  });
  const all = async () => (await store.listTransactions(EVE, {})).transactions;

  it("adds what is missing, keeps what an alert or its owner had, and leaves today's balance alone", async () => {
    await store.addTransaction(EVE, { accountId: account, day: d1, amount: -1, merchant: "Rides Co", categoryId: null, note: "typed" });
    const [first] = await db
      .insert(transactions)
      .values({ userId: EVE, accountId: account, day: d2, amount: -11.62, originalAmount: -9, originalCurrency: "USD", description: "Hosting", merchant: "Hosting", source: "email", externalId: "email:e1", needsReview: true })
      .returning({ id: transactions.id });

    const done = await importStatement(EVE, account, file(d3, "3490", ride(d1, 1), ride(d3, 2), abroad, pay));
    expect(done).toMatchObject({ added: 2, here: 2, toReview: 1, endings: ["4242"], balance: { day: d3, amount: 3490 } });
    const rows = await all();
    expect(rows.map((t) => [t.day, t.amount, t.source].join(" ")).sort()).toEqual([
      `${d1} -1 manual`,
      `${d2} -11.9 email`,
      `${d3} -1 file`,
      `${d3} 3000 file`,
    ]);
    expect(rows.find((t) => t.id === first.id)).toMatchObject({ amount: -11.9, originalAmount: -9 });
    expect((await store.listCategories(EVE)).find((c) => c.name === "Salary")!.id).toBe(rows.find((t) => t.amount === 3000)!.categoryId);

    expect(await store.accountBalance(EVE, account, TODAY)).toBe(500);
    const past = (await store.balanceHistory(EVE, addDays(d3, -1), d3)).get(account)!;
    expect(past.map((p) => p.balance)).toEqual([491, 3490]);
    expect((await store.listAccounts(EVE))[0].last4).toEqual(["0304", "4242"]);
  });

  it("adds nothing twice from a file that overlaps, even one its owner has since changed", async () => {
    const mine = (await all()).find((t) => t.amount === -1 && t.source === "file")!;
    await store.updateTransaction(EVE, mine.id, { accountId: account, day: addDays(d3, 5), amount: -1, merchant: "Rides", categoryId: null, note: null });
    const again = await importStatement(EVE, account, file(d3, "3490", ride(d1, 1), ride(d3, 2), abroad, pay));
    expect(again).toMatchObject({ id: null, added: 0, here: 4, balance: null, endings: [] });
    // Two payments alike in one file are two payments.
    const more = await importStatement(EVE, account, file(d4, "3488", ride(d3, 2), ride(d4, 5), ride(d4, 5)));
    expect(more).toMatchObject({ added: 2, here: 1 });
    expect(await listImports(EVE)).toHaveLength(2);
  });

  it("won't put the same file into a second account", async () => {
    const second = await store.createAccount(EVE, { name: "Savings again", kind: "cash", currency: "SGD", last4: [] }, 0, TODAY);
    const same = file(d4, "3488", ride(d3, 2), ride(d4, 5), ride(d4, 5), pay);
    await expect(importStatement(EVE, second, same)).rejects.toThrow("already in Savings. Adding them to Savings again too would count them twice");
    // A line or two alike is two accounts with the same interest, not one file.
    expect(await importStatement(EVE, second, file(d3, "1", pay))).toMatchObject({ added: 1 });
    await store.deleteAccount(EVE, second);
  });

  it("files a whole place with one answer, and the next file by it", async () => {
    const category = (await store.listCategories(EVE)).find((c) => c.name === "Transport")!.id;
    const review = await store.listReview(EVE);
    expect(review.places).toHaveLength(1);
    await store.fileTransactions(MAL, review.places[0].ids, category).catch(() => {});
    expect((await store.listReview(EVE)).places).toHaveLength(1);
    await store.fileTransactions(EVE, review.places[0].ids, category);
    expect((await store.listReview(EVE)).places).toEqual([]);
    const next = await importStatement(EVE, account, file(addDays(d4, 3), "3487", ride(addDays(d4, 2), 9)));
    expect(next).toMatchObject({ added: 1, toReview: 0 });
  });

  it("can be taken back whole, by its owner only", async () => {
    const imports = await listImports(EVE);
    expect(imports).toHaveLength(3);
    await expect(undoImport(MAL, imports[0].id)).rejects.toThrow("already been removed");
    await expect(importStatement(MAL, account, file(d3, "1", pay))).rejects.toThrow("no longer exists");
    for (const i of imports) await undoImport(EVE, i.id);
    expect((await all()).map((t) => t.source).sort()).toEqual(["email", "manual"]);
    expect((await store.listAccounts(EVE))[0].last4).toEqual(["0304"]);
    expect(await store.accountBalance(EVE, account, TODAY)).toBe(500);
    const past = (await store.balanceHistory(EVE, d3, d3)).get(account)!;
    expect(past[0].balance).toBe(500);
  });

  it("goes only into an account in the same currency", async () => {
    const dollars = await store.createAccount(EVE, { name: "Dollars", kind: "cash", currency: "USD", last4: [] }, 0, TODAY);
    await expect(importStatement(EVE, dollars, file(d3, "1", pay))).rejects.toThrow("This file is in SGD");
  });

  it("clears an alert that was waiting for the payment it brings", async () => {
    const { token } = await ensureAddress(EVE);
    const mail = alert(token, "w1", "SGD7.70");
    expect(await ingestEmail({ ...mail, text: mail.text.replace("1234", "4242") })).toBe("waiting");
    const line = `${words(TODAY)},MST,X SGP ${paid(TODAY)} ${CARD} 8,CORNER STALL SINGAPORE SGP ${paid(TODAY)},${CARD},8,Settled,7.7,`;
    await importStatement(EVE, account, file(TODAY, "492.30", line));
    expect(await store.listWaitingEmails(EVE)).toEqual([]);
    // On the day of a balance already set, the bank's line was part of it.
    expect(await store.accountBalance(EVE, account, TODAY)).toBe(500);
  });

  it("gives the alert back when the file that settled it is taken back", async () => {
    await undoImport(EVE, (await listImports(EVE))[0].id);
    const waiting = await store.listWaitingEmails(EVE);
    expect(waiting).toHaveLength(1);
    expect(waiting[0]).toMatchObject({ twin: null, parsed: { amount: -7.7 } });
  });
});

describe("filing by itself", () => {
  const [IDA, JON] = [randomUUID(), randomUUID()];
  let bank: string;
  const add = (merchant: string, amount: number, more: Partial<typeof transactions.$inferInsert> = {}) =>
    db.insert(transactions).values({
      userId: IDA, accountId: bank, day: TODAY, amount, merchant, description: merchant, source: "file", needsReview: true, ...more,
    });
  const names = async () => {
    const cats = new Map((await store.listCategories(IDA)).map((c) => [c.id, c.name]));
    const { transactions: rows } = await store.listTransactions(IDA, {});
    return Object.fromEntries(rows.map((t) => [t.merchant, cats.get(t.categoryId ?? "") ?? null]));
  };

  beforeAll(async () => {
    await db.insert(profiles).values([{ id: IDA }, { id: JON }]);
    bank = await store.createAccount(IDA, { name: "Bank", kind: "cash", currency: "SGD", last4: [] }, 1000, TODAY);
    await add("Hillside Church", -300);
    await add("Happy Noodles", -6);
    await add("Happy Noodles", -7);
    await add("Dollar Noodles", -9, { source: "email", originalAmount: -7, originalCurrency: "USD" });
    await add("Mystery Shop", -5);
  });
  afterAll(async () => {
    await db.delete(profiles).where(inArray(profiles.id, [IDA, JON]));
  });

  it("files what it knows, and leaves estimates and the unknown to their owner", async () => {
    expect(await countFileable(IDA)).toBe(3);
    expect(await fileWaiting(JON)).toBe(0);
    expect(await fileWaiting(IDA)).toBe(3);
    expect(await names()).toEqual({
      "Hillside Church": "Tithes", "Happy Noodles": "Food & drink", "Dollar Noodles": null, "Mystery Shop": null,
    });
    expect(await store.countToReview(IDA)).toBe(2);
    expect((await listFiled(IDA)).map((c) => [c.name, c.count, c.places.length])).toEqual([["Food & drink", 2, 1], ["Tithes", 1, 1]]);
    expect(await listFiled(JON)).toEqual([]);
  });

  it("keeps tithes out of spending, with a total of their own", async () => {
    await store.addTransaction(IDA, { accountId: bank, day: TODAY, amount: 3000, merchant: "Pay", categoryId: (await store.listCategories(IDA)).find((c) => c.name === "Salary")!.id, note: null });
    const { months, spending, giving } = await store.loadOverview(IDA, TODAY, 30);
    // 6 + 7 for noodles, and 9 + 5 without a category.
    expect(months.at(-1)).toMatchObject({ into: 3000, out: 27, given: 300 });
    expect(spending.map((s) => s.name).sort()).toEqual(["Food & drink", "No category yet"]);
    expect(giving).toMatchObject({ yearInto: 3000, rows: [{ name: "Tithes", month: 300, year: 300 }] });
    expect((await store.loadDailyMoney(IDA, TODAY)).spending.days.at(-1)!.spent).toBe(27);
  });

  it("adds up what a day cost, and files one payment again for its owner only", async () => {
    const spent = async (filter = {}) => (await store.listDaySpending(IDA, filter))!;
    expect(await spent()).toMatchObject({ currency: "SGD", days: { [TODAY]: 27 } });
    const list = (await store.listTransactions(IDA, {}, 0)).transactions;
    const one = list.find((t) => t.day === TODAY && t.amount < 0 && !t.categoryId)!;
    const fun = (await store.listCategories(IDA)).find((c) => c.name === "Fun")!.id;
    await expect(store.setCategory(JON, one.id, fun)).rejects.toThrow();
    await store.setCategory(IDA, one.id, fun);
    expect(await store.findTransaction(IDA, one.id)).toMatchObject({ categoryId: fun, needsReview: false });
    expect(await spent({ categoryId: fun })).toMatchObject({ days: { [TODAY]: -one.amount } });
    // As it was, for what comes next.
    await db.update(transactions).set({ categoryId: null, needsReview: one.needsReview }).where(eq(transactions.id, one.id));
  });

  it("learns from a change, and only its owner can make one", async () => {
    const food = (await listFiled(IDA)).find((c) => c.name === "Food & drink")!;
    const fun = (await store.listCategories(IDA)).find((c) => c.name === "Fun")!.id;
    await expect(refile(JON, food.places[0].ids, fun)).rejects.toThrow();
    await refile(IDA, food.places[0].ids, fun);
    expect((await listFiled(IDA)).map((c) => c.name)).toEqual(["Tithes"]);
    expect(await classify(IDA, "Happy Noodles", -3)).toMatchObject({ categoryId: fun, guessed: false });
  });

  it("puts back only what it filed itself", async () => {
    await unfile(JON);
    expect(await countFiled(IDA)).toBe(1);
    await unfile(IDA);
    expect(await names()).toMatchObject({ "Hillside Church": null, "Happy Noodles": "Fun" });
    await fileWaiting(IDA);
    await acceptFiled(JON);
    expect(await countFiled(IDA)).toBe(1);
    await acceptFiled(IDA);
    expect(await countFiled(IDA)).toBe(0);
    expect(await names()).toMatchObject({ "Hillside Church": "Tithes" });
  });

  it("lets a rule overrule what it filed", async () => {
    await add("Rainbow Vending", -2);
    await fileWaiting(IDA);
    const fun = (await store.listCategories(IDA)).find((c) => c.name === "Fun")!.id;
    await store.saveRule(IDA, { contains: "rainbow", merchant: null, categoryId: fun });
    expect(await names()).toMatchObject({ "Rainbow Vending": "Fun" });
    expect(await countFiled(IDA)).toBe(0);
  });
});

describe("IBKR", () => {
  const report = (total: number, position: string) =>
    parseFlex(`<FlexQueryResponse><FlexStatements><FlexStatement accountId="U777"><AccountInformation currency="SGD"/>
      <EquitySummaryInBase><EquitySummaryByReportDateInBase reportDate="${addDays(TODAY, -2)}" total="1000"/><EquitySummaryByReportDateInBase reportDate="${addDays(TODAY, -1)}" total="${total}"/></EquitySummaryInBase>
      <OpenPositions>${position}</OpenPositions>
      <Trades><Trade tradeID="1" symbol="A" quantity="2" tradePrice="3" tradeDate="${TODAY}" currency="SGD"/></Trades>
      <CashTransactions><CashTransaction type="Deposits/Withdrawals" amount="200" transactionID="1" reportDate="${addDays(TODAY, -1)}"/></CashTransactions>
      </FlexStatement></FlexStatements></FlexQueryResponse>`)[0];
  const row = (conid: string) =>
    `<OpenPosition conid="${conid}" symbol="${conid}" position="1" markPrice="10" positionValue="10" costBasisMoney="8" reportDate="${TODAY}"/>`;

  it("replaces holdings, and adds trades and cash once", async () => {
    await storeStatement(ADA, "IBKR", report(1300, row("A") + row("B")));
    await storeStatement(ADA, "IBKR", report(1350, row("B")));
    const i = await store.loadInvestments(ADA, TODAY, 30);
    expect(i.holdings.map((h) => h.symbol)).toEqual(["B"]);
    expect(i.holdings[0]).toMatchObject({ gain: 2, gainShare: 0.25 });
    expect(i.purchases).toHaveLength(1);
    expect(i).toMatchObject({ value: 1350, added: 200, gain: 150 });
    expect(i.history).toHaveLength(3);
  });

  it("leaves what a closed account held out of the holdings and the search", async () => {
    const [a] = (await store.listAccounts(ADA)).filter((x) => x.fromBroker);
    expect((await searchMoney(ADA, "B")).some((h) => h.id.startsWith("holding:"))).toBe(true);
    await store.updateAccount(ADA, a.id, { closed: true }, TODAY);
    const i = await store.loadInvestments(ADA, TODAY, 30);
    expect([i.holdings, i.value]).toEqual([[], 0]);
    // Closing took the money out. It didn't lose it.
    expect(i.gain).toBeCloseTo(150);
    expect((await searchMoney(ADA, "B")).some((h) => h.id.startsWith("holding:"))).toBe(false);
    await store.updateAccount(ADA, a.id, { closed: false }, TODAY);
    expect((await store.loadInvestments(ADA, TODAY, 30)).value).toBe(1350);
  });

  it("never takes an unknown cost for nothing paid", async () => {
    // Stored as zero before the reader knew better; IBKR's zero means it has no figure.
    await db.update(holdings).set({ cost: 0 }).where(eq(holdings.externalId, "B"));
    const [h] = (await store.loadInvestments(ADA, TODAY, 30)).holdings;
    expect(h).toMatchObject({ symbol: "B", gain: null, gainShare: null });
    const [account, external] = h.id.split("_");
    expect(await store.loadHolding(ADA, account, external)).toMatchObject({ cost: null, averageCost: null, gain: null });

    await db.insert(trades).values({ userId: ADA, accountId: account, externalId: "c1", day: addDays(TODAY, -9), symbol: "B", name: "B", side: "buy", quantity: 1, price: 6, fee: 1, currency: "SGD" });
    expect(await store.loadHolding(ADA, account, external)).toMatchObject({ cost: 7, averageCost: 7, gain: 3 });
    expect((await store.loadInvestments(ADA, TODAY, 30)).holdings[0].gain).toBe(3);
    await db.delete(trades).where(and(eq(trades.userId, ADA), eq(trades.externalId, "c1")));
  });

  it("knows the return without deposits, what sales made, and dividends by holding", async () => {
    const day = (n: number) => addDays(TODAY, -n);
    const [s] = parseFlex(`<FlexQueryResponse><FlexStatements><FlexStatement accountId="U900"><AccountInformation currency="SGD"/>
      <EquitySummaryInBase>${[[9, 1000], [8, 1100], [6, 2100], [5, 1890], [1, 2079]].map(([n, v]) => `<EquitySummaryByReportDateInBase reportDate="${day(n)}" total="${v}"/>`).join("")}</EquitySummaryInBase>
      <OpenPositions><OpenPosition conid="7" symbol="WRLD" description="WORLD FUND" position="10" markPrice="100" positionValue="1000" costBasisMoney="800" currency="USD" fxRateToBase="1.3" reportDate="${day(1)}"/></OpenPositions>
      <Trades>
        <Trade tradeID="1" symbol="WRLD" quantity="10" tradePrice="80" tradeDate="${day(30)}" currency="USD" fifoPnlRealized="0"/>
        <Trade tradeID="2" symbol="CHIP" quantity="4" tradePrice="50" tradeDate="${day(30)}" currency="SGD"/>
        <Trade tradeID="3" symbol="CHIP" quantity="-2" tradePrice="65" tradeDate="${day(4)}" currency="SGD" buySell="SELL"/>
        <Trade tradeID="4" symbol="CHIP" quantity="-2" tradePrice="65" tradeDate="${day(3)}" currency="SGD" buySell="SELL" fifoPnlRealized="-7.5"/>
      </Trades>
      <CashTransactions>
        <CashTransaction type="Deposits/Withdrawals" amount="1000" transactionID="1" dateTime="${day(7)}"/>
        <CashTransaction type="Dividends" amount="20" transactionID="2" dateTime="${day(5)}" description="WRLD(XX0000000000) CASH DIVIDEND"/>
        <CashTransaction type="Withholding Tax" amount="-3" transactionID="3" dateTime="${day(5)}" description="WRLD(XX0000000000) CASH DIVIDEND - TAX"/>
      </CashTransactions></FlexStatement></FlexStatements></FlexQueryResponse>`);
    await storeStatement(PIA, "IBKR", s);
    const i = await store.loadInvestments(PIA, TODAY, 30);
    // Up 10%, a flat day with the deposit in it, down 10%, up 10%.
    expect(i.history.at(-1)!.return).toBeCloseTo(1.1 * 0.9 * 1.1 - 1);
    expect(i.moved).toEqual([{ day: day(6), amount: 1000 }]);
    expect(i.fall).toMatchObject({ from: day(8), to: day(5) });
    expect(i.holdings[0]).toMatchObject({ value: 1300, cost: 1040, gain: 260, dividends: 17, total: 277 });
    expect(i.rest).toEqual([{ name: "Cash", cash: true, currency: "SGD", value: 779 }]);
    expect(i.sales.map((x) => x.gain)).toEqual([-7.5, 30]);
    expect(i.purchases.map((p) => [p.symbol, p.since])).toEqual([["WRLD", 0.25], ["CHIP", null]]);
    expect(i.dividends.reduce((sum, m) => sum + m.amount, 0)).toBe(17);
    // The same report without the figure doesn't lose it.
    await storeStatement(PIA, "IBKR", { ...s, trades: s.trades.map((t) => ({ ...t, realised: null })) });
    expect((await store.loadInvestments(PIA, TODAY, 30)).sales[0].gain).toBe(-7.5);

    // Beside an index and past exchange rates, which both rise a tenth a year here.
    const asked: string[] = [];
    vi.stubGlobal("fetch", async (url: string | URL) => {
      asked.push(String(url));
      const at = new URL(url);
      const [status, body] = yahoo(new URL(`http://mock/yahoo${at.pathname}${at.search}`));
      return Response.json(body, { status });
    });
    const against = (await compareWithIndex(i))!;
    expect(against.returns).toHaveLength(i.history.length);
    expect(against.returns.at(-1)).toBeGreaterThan(0.003);
    // The same 2,000 in it would hardly have moved in nine days.
    expect(against.difference).toBeGreaterThan(60);
    expect(against.difference).toBeLessThan(79);
    const effect = await loadCurrencyEffect(i);
    expect(effect).toMatchObject({ unknown: [], by: [{ currency: "USD" }] });
    expect(effect.total).toBeCloseTo(1040 * (1 - (1.35 * (1 - (0.1 * 30) / 365)) / 1.3), 0);
    expect(await loadExpectedDividends(i, TODAY)).toEqual({ year: 0, next: null, unknown: ["WRLD"] });
    expect(allocationOf(i, await loadTypes(i, false)).type).toMatchObject([{ name: "Shares", value: 1300 }, { name: "Cash", value: 779 }]);
    // Yahoo only ever learns a symbol.
    expect(asked.join()).not.toMatch(/1300|2079|U900/);
    vi.unstubAllGlobals();

    await store.saveSettings(PIA, { allocation: { targets: { Shares: 60, Cash: 40 }, types: { "WRLD:USD": "Bonds" } } });
    expect((await store.loadInvestments(PIA, TODAY, 30)).allocation).toEqual({ targets: { Shares: 60, Cash: 40 }, types: { "WRLD:USD": "Bonds" } });
    expect((await store.loadInvestments(BOB, TODAY, 30)).allocation).toEqual({ targets: {}, types: {} });
    // Something kept that isn't what it should be counts as not set.
    await db.execute(sql`update app.money_settings set allocation = '{"targets": "x"}' where user_id = ${PIA}`);
    expect((await store.loadInvestments(PIA, TODAY, 30)).allocation).toEqual({ targets: {}, types: {} });
  });

  it("follows one holding through its reports, trades and dividends", async () => {
    const [account] = (await store.listAccounts(ADA)).filter((a) => a.kind === "investment");
    // Yesterday's report arrives late, and today's a second time: still one price a day.
    const own = { userId: ADA, accountId: account.id };
    await db.insert(holdingDays).values({ ...own, externalId: "B", day: addDays(TODAY, -1), quantity: 1, price: 9, fxToAccount: 1 });
    await storeStatement(ADA, "IBKR", report(1350, row("B")));
    await db.insert(trades).values({ ...own, externalId: "b1", day: addDays(TODAY, -30), symbol: "B", name: "B", side: "buy", quantity: 1, price: 8, fee: 1.5, currency: "SGD" });
    await db.insert(investmentFlows).values([
      { ...own, externalId: "d1", day: addDays(TODAY, -5), kind: "dividend", amount: 3, description: "B(IE01) CASH DIVIDEND SGD 3 PER SHARE" },
      { ...own, externalId: "d2", day: addDays(TODAY, -5), kind: "tax", amount: -0.5, description: "B(IE01) CASH DIVIDEND SGD 3 PER SHARE - US TAX" },
      { ...own, externalId: "d3", day: addDays(TODAY, -5), kind: "dividend", amount: 99, description: "BB(IE02) CASH DIVIDEND SGD 99 PER SHARE" },
    ]);
    const h = await store.loadHolding(ADA, account.id, "B");
    expect(h).toMatchObject({ value: 10, share: 1, cost: 8, averageCost: 8, gain: 2, dividends: 2.5, withDividends: 4.5, fees: 1.5 });
    expect(h!.change!.share).toBeCloseTo(1 / 9);
    expect(h!.change!.amount).toBeCloseTo(1);
    expect(h!.since).toBe(addDays(TODAY, -30));
    expect(h!.prices.map((p) => [p.date, p.value, p.marked])).toEqual([
      [addDays(TODAY, -30), 8, true],
      [addDays(TODAY, -1), 9, false],
      [TODAY, 10, false],
    ]);
    expect(h!.payments).toEqual([{ day: addDays(TODAY, -5), paid: 3, tax: -0.5 }]);
    // A was sold: it keeps its days, and no longer opens.
    expect(await store.loadHolding(ADA, account.id, "A")).toBeNull();
    // Only what this test added goes; the next ones count the trades and dividends.
    await db.delete(trades).where(and(eq(trades.userId, ADA), eq(trades.externalId, "b1")));
    await db.delete(investmentFlows).where(and(eq(investmentFlows.userId, ADA), inArray(investmentFlows.externalId, ["d1", "d2", "d3"])));
  });

  it("gives Home the day's result, without the money put in", async () => {
    const daily = await store.loadDailyMoney(ADA, TODAY);
    // 1000, then 1350 of which 200 was a deposit.
    expect(daily.investments.days).toEqual([{ day: addDays(TODAY, -1), change: 150, share: 0.15 }]);
    expect(daily.spending.days).toHaveLength(7);
    expect(daily.spending.days.at(-1)!.day).toBe(TODAY);
    expect(daily).toMatchObject({ hasAccounts: true, toSort: await store.countToReview(ADA) });
  });

  it("keeps the token sealed, and shows its owner what went wrong", async () => {
    await saveConnection(ADA, { token: "12345678901234", queryId: "42", expiresOn: TODAY });
    const [raw] = await db.select().from(brokerConnections);
    expect(raw.tokenEncrypted).not.toContain("12345678901234");
    const get = vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
      expect(String(url)).toContain("t=12345678901234&q=42");
      return new Response("<FlexStatementResponse><Status>Fail</Status><ErrorCode>1012</ErrorCode></FlexStatementResponse>");
    });
    expect((await syncBroker(ADA)).ok).toBe(false);
    get.mockRestore();
    expect((await store.getBroker(ADA))?.lastError).toMatch(/expired/);
    // Expiring today says more than the failure it leads to.
    const { investments, todos } = await store.loadDailyMoney(ADA, TODAY);
    expect(investments.connected).toBe(true);
    expect(todos.filter((t) => t.href === "/money/investments").map((t) => t.text)).toEqual(["Your IBKR token expires today"]);
  });
});

describe("two people", () => {
  it("never see or touch each other's money", async () => {
    const [card] = await store.listAccounts(ADA);
    const [food] = await store.listCategories(ADA);
    const { transactions } = await store.listTransactions(ADA, {});
    const [rule] = await store.listRules(ADA);
    const before = JSON.stringify([await store.loadOverview(ADA, TODAY, 30), await store.loadInvestments(ADA, TODAY, 30), transactions]);

    // Reading: Bob has nothing, even when he names Ada's rows.
    expect(await store.listAccounts(BOB)).toEqual([]);
    expect(await store.listCategories(BOB)).toEqual([]);
    expect(await store.listRules(BOB)).toEqual([]);
    expect(await store.listWaitingEmails(BOB)).toEqual([]);
    expect(await store.getBroker(BOB)).toBeNull();
    expect(await store.getAlerts(BOB)).toBeNull();
    expect((await store.listTransactions(BOB, { accountId: card.id })).transactions).toEqual([]);
    expect((await store.loadInsights(ADA, periodOf("year", TODAY), TODAY)).largest).not.toEqual([]);
    expect(await store.loadInsights(BOB, periodOf("year", TODAY), TODAY)).toMatchObject({ since: null, spent: 0, largest: [], places: [], names: {} });
    expect(await store.loadOverview(BOB, TODAY, 30)).toMatchObject({ accounts: [], netWorth: [], spending: [], review: 0 });
    const invested = (await store.listAccounts(ADA)).find((a) => a.kind === "investment")!;
    expect(await store.loadHolding(ADA, invested.id, "B")).not.toBeNull();
    expect(await store.loadHolding(BOB, invested.id, "B")).toBeNull();
    expect(await store.loadInvestments(BOB, TODAY, 30)).toMatchObject({ holdings: [], purchases: [], sales: [], moved: [], rest: [], fall: null, history: [], value: 0 });
    const daily = await store.loadDailyMoney(BOB, TODAY);
    expect(daily).toMatchObject({ hasAccounts: false, toSort: 0, todos: [], investments: { connected: false, days: [] } });
    expect(daily.spending).toMatchObject({ allowance: null, left: null, tight: [] });
    expect(daily.spending.days.every((d) => d.spent === 0)).toBe(true);

    // Writing: refused, or without effect.
    const input = { accountId: card.id, day: TODAY, amount: -1, merchant: "Bob", categoryId: null, note: null };
    await expect(store.addTransaction(BOB, input)).rejects.toThrow();
    await expect(store.updateTransaction(BOB, transactions[0].id, input)).rejects.toThrow();
    await expect(store.updateAccount(BOB, card.id, { name: "Mine" }, TODAY)).rejects.toThrow();
    await expect(store.setBalance(BOB, card.id, 0, TODAY)).rejects.toThrow();
    await expect(store.saveRule(BOB, { contains: "corner stall", merchant: null, categoryId: food.id })).rejects.toThrow();
    await store.deleteTransaction(BOB, transactions[0].id);
    await store.deleteAccount(BOB, card.id);
    await store.deleteCategory(BOB, food.id);
    await store.deleteRule(BOB, rule.id);
    await store.disconnectBroker(BOB);
    // Bob naming his own account still can't use Ada's category.
    const own = await store.createAccount(BOB, { name: "B", kind: "cash", currency: "SGD", last4: ["1234"] }, 0, TODAY);
    await expect(store.addTransaction(BOB, { ...input, accountId: own, categoryId: food.id })).rejects.toThrow();

    expect(JSON.stringify([await store.loadOverview(ADA, TODAY, 30), await store.loadInvestments(ADA, TODAY, 30), (await store.listTransactions(ADA, {})).transactions])).toBe(before);
    expect(await store.listRules(ADA)).toHaveLength(1);
    expect(await store.getBroker(ADA)).not.toBeNull();
  });

  it("get their own forwarding address, and mail to a wrong one goes nowhere", async () => {
    const [ada, bob] = [await ensureAddress(ADA), await ensureAddress(BOB)];
    expect(ada.token).not.toBe(bob.token);
    vi.stubEnv("INBOUND_EMAIL_ADDRESS", "hook@example.com");
    expect(forwardingAddress(bob.token)).toBe(`hook+${bob.token}@example.com`);
    vi.unstubAllEnvs();
    expect(await ingestEmail(alert("nobody", "z", "SGD1.00"))).toBe("unknown-address");
    // Bob's card has the same ending as Ada's; the address decides.
    expect(await ingestEmail(alert(bob.token, "b1", "SGD3.00"))).toBe("booked");
    expect((await store.listTransactions(ADA, { search: "corner stall" })).transactions.some((t) => t.amount === -3)).toBe(false);
    const code = { ...alert(bob.token, "g", ""), from: "forwarding-noreply@google.com", text: "Confirmation code: 987654321\nhttps://mail-settings.google.com/mail/vf-abc" };
    expect(await ingestEmail(code)).toBe("code");
    expect(await store.getAlerts(BOB)).toMatchObject({
      gmailCode: "987654321",
      gmailLink: "https://mail-settings.google.com/mail/vf-abc",
    });
  });
});

describe("the same payment, told more than once", () => {
  const [GIL, HAL] = [randomUUID(), randomUUID()];
  let bank: string;
  let token: string;
  beforeAll(async () => {
    await db.insert(profiles).values([{ id: GIL }, { id: HAL }]);
    bank = await store.createAccount(GIL, { name: "Bank", kind: "cash", currency: "SGD", last4: ["1234"] }, 100, TODAY);
    await store.createAccount(HAL, { name: "Bank", kind: "cash", currency: "SGD", last4: ["1234"] }, 100, TODAY);
    token = (await ensureAddress(GIL)).token;
  });
  afterAll(async () => {
    await db.delete(profiles).where(inArray(profiles.id, [GIL, HAL]));
  });
  const all = async () => (await store.listTransactions(GIL, {})).transactions;
  const typed = (amount: number, merchant: string, day = TODAY) => ({ accountId: bank, day, amount, merchant, categoryId: null, note: null });

  it("is booked once when the bank or Gmail sends it again under another ID", async () => {
    expect(await ingestEmail(alert(token, "g1", "SGD3.10"))).toBe("booked");
    const again = alert(token, "g1-again", "SGD3.10");
    expect(await ingestEmail({ ...again, text: again.text.replaceAll("\n", "\r\n ") })).toBe("here");
    expect(await all()).toHaveLength(1);
    // Another person's alert in the same words is theirs.
    expect(await ingestEmail(alert((await ensureAddress(HAL)).token, "h1", "SGD3.10"))).toBe("booked");
    // A minute later is another coffee.
    const later = alert(token, "g2", "SGD3.10");
    expect(await ingestEmail({ ...later, text: later.text.replace("00:01", "00:02") })).toBe("booked");
    expect(await all()).toHaveLength(2);
  });

  it("is booked once when two copies arrive at the same moment", async () => {
    const said = await Promise.all(["r1", "r2", "r3", "r4"].map((id) => ingestEmail(alert(token, id, "SGD6.60"))));
    expect(said.sort()).toEqual(["booked", "here", "here", "here"]);
  });

  it("stays as it was typed in, and each alert answers for one of them", async () => {
    await store.addTransaction(GIL, typed(-9.9, "lunch"));
    const before = (await all()).length;
    expect(await ingestEmail(alert(token, "g3", "SGD9.90"))).toBe("here");
    expect((await all()).length).toBe(before);
    const second = alert(token, "g4", "SGD9.90");
    expect(await ingestEmail({ ...second, text: second.text.replace("00:01", "00:09") })).toBe("booked");
  });

  it("waits for its owner when it may be another one, and is added only if they say so", async () => {
    await store.addTransaction(GIL, typed(-20, "Dinner", addDays(TODAY, -1)));
    expect(await ingestEmail(alert(token, "g5", "SGD20.00"))).toBe("waiting");
    const [asked] = await store.listWaitingEmails(GIL);
    expect(asked.twin).toEqual({ day: addDays(TODAY, -1), merchant: "Dinner" });
    // Nobody else can answer for them.
    await store.dismissEmail(HAL, asked.id);
    expect(await store.listWaitingEmails(GIL)).toHaveLength(1);
    const count = (await all()).length;
    await store.dismissEmail(GIL, asked.id);
    expect(await store.listWaitingEmails(GIL)).toEqual([]);
    expect((await all()).length).toBe(count);
  });

  it("is asked about when typed in twice, and can be added anyway", async () => {
    expect(await store.addTransaction(GIL, typed(-1.7, "Bus"))).toBeNull();
    expect(await store.addTransaction(GIL, typed(-1.7, "Bus"))).toMatchObject({ day: TODAY, merchant: "Bus", amount: -1.7 });
    expect(await store.addTransaction(GIL, typed(-1.7, "Bus", addDays(TODAY, -1)))).not.toBeNull();
    expect((await all()).filter((t) => t.amount === -1.7)).toHaveLength(1);
    expect(await store.addTransaction(GIL, typed(-1.7, "Bus"), { anyway: true })).toBeNull();
    expect((await all()).filter((t) => t.amount === -1.7)).toHaveLength(2);
  });

  it("forgets what old emails said, but not a payment that still waits", async () => {
    await ingestEmail({ ...alert(token, "g6", "SGD55.00"), text: alert(token, "", "SGD55.00").text.replace("1234", "7777") });
    await db.update(emailIngestLog).set({ receivedAt: sql`now() - make_interval(days => ${KEEP_EMAIL_DAYS + 1})` }).where(eq(emailIngestLog.userId, GIL));
    await forgetOldEmails();
    const rows = await db.select().from(emailIngestLog).where(eq(emailIngestLog.userId, GIL));
    expect(rows.every((r) => r.excerpt === null)).toBe(true);
    expect(rows.filter((r) => r.parsed).map((r) => r.status)).toEqual(["waiting"]);
    // It is still known when it comes again.
    expect(await ingestEmail(alert(token, "g1-late", "SGD3.10"))).toBe("here");
    // Someone else's recent ones are left alone.
    expect((await db.select().from(emailIngestLog).where(eq(emailIngestLog.userId, HAL)))[0].parsed).not.toBeNull();
  });
});

describe("trying out the forwarding", () => {
  const FAY = randomUUID();
  beforeAll(async () => {
    await db.insert(profiles).values({ id: FAY });
  });
  afterAll(async () => {
    await db.delete(profiles).where(inArray(profiles.id, [FAY]));
  });

  it("says what a test read and books nothing", async () => {
    const { token } = await ensureAddress(FAY);
    const real = alert(token, "f1", "SGD8.00");
    const byHand = { ...real, from: "fay@example.com", text: `Forwarded message\nFrom: <ibanking.alert@dbs.com>\nTo: <fay@example.com>\n\n${real.text}` };
    // Before a test, an email from anyone else waits for its owner.
    expect(await ingestEmail(byHand)).toBe("waiting");
    expect(await store.checkAlerts(FAY)).toMatchObject({ waiting: false, test: null, bankAt: null });

    await startTest(FAY);
    expect(await store.checkAlerts(FAY)).toMatchObject({ waiting: true, test: null });
    expect(await ingestEmail({ ...byHand, messageId: "f2" })).toBe("test");
    const check = await store.checkAlerts(FAY);
    expect(check).toMatchObject({ waiting: false, bankAt: null, test: { account: null, reading: { amount: -8, last4: "1234" } } });
    expect(check!.reachedAt).not.toBeNull();
    expect((await store.listTransactions(FAY, {})).transactions).toHaveLength(0);

    await store.createAccount(FAY, { name: "Card", kind: "card", currency: "SGD", last4: ["1234"] }, 0, TODAY);
    expect((await store.checkAlerts(FAY))!.test!.account).toBe("Card");
    // The bank's own mail is the proof that Gmail forwards, even during a test.
    await startTest(FAY);
    expect(await ingestEmail({ ...real, messageId: "f3" })).toBe("booked");
    expect((await store.checkAlerts(FAY))!.bankAt).not.toBeNull();
  });
});

describe("Tiger", () => {
  const tiger = createTiger();
  const EVE = randomUUID();
  beforeAll(async () => {
    vi.stubEnv("TIGER_SIGNIN_URL", "https://tiger.test");
    vi.stubEnv("TIGER_API_URL", "https://tiger.test/gateway");
    vi.stubEnv("APP_ENCRYPTION_KEY", "only-for-this-test-only-for-this-test");
    vi.stubGlobal("fetch", tigerFetch(tiger));
    await db.insert(profiles).values({ id: EVE });
    await db.insert(fxRates).values([["USD", 1.1], ["HKD", 8.8], ["SGD", 1.5]].map(([currency, perEuro]) => ({ currency: String(currency), perEuro: Number(perEuro), day: TODAY }))).onConflictDoNothing();
  });
  afterAll(async () => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    await db.delete(profiles).where(eq(profiles.id, EVE));
  });
  const saved = async () => (await db.select().from(tigerConnections).where(eq(tigerConnections.userId, EVE)))[0];

  it("signs in once it's approved, and keeps nothing readable", async () => {
    await startTiger(EVE);
    expect(await store.getTiger(EVE)).toMatchObject({ signedIn: false, waiting: { code: "TGR-4821", expired: false } });
    expect(await store.getBrokers(EVE)).toMatchObject({ connected: false });
    expect(await checkTiger(BOB)).toEqual({ state: "none" });
    expect(await checkTiger(EVE)).toEqual({ state: "waiting", every: 1 });
    expect(await checkTiger(EVE)).toEqual({ state: "in" });
    const row = await saved();
    expect(row.pendingEncrypted).toBeNull();
    expect(JSON.stringify(row)).not.toMatch(/access-1|refresh-1|device-1/);
  });

  it("reads the account, and reading it again adds nothing twice", async () => {
    expect(await syncTiger(EVE)).toEqual({ ok: true });
    expect(await syncTiger(EVE)).toEqual({ ok: true });
    const i = await store.loadInvestments(EVE, TODAY, 30);
    expect(i.holdings.map((h) => h.symbol).sort()).toEqual(["00700", "AAPL"]);
    expect(i.holdings.find((h) => h.symbol === "00700")!.gain).toBeNull();
    expect(i.purchases).toHaveLength(1);
    expect((await store.listAccounts(EVE)).map((a) => a.name)).toEqual(["Tiger 3456"]);
    const apple = i.holdings.find((h) => h.symbol === "AAPL")!;
    const [account, external] = apple.id.split("_");
    expect((await store.loadHolding(EVE, account, external))!.payments).toHaveLength(1);
    expect(await store.loadHolding(ADA, account, external)).toBeNull();
    expect(store.needsAttention(i.brokers, TODAY)).toBe(false);
  });

  it("takes an average cost from the person until the broker says it", async () => {
    const [h] = await db.select().from(holdings).where(eq(holdings.userId, EVE));
    const mine = and(eq(holdings.accountId, h.accountId), eq(holdings.externalId, h.externalId));
    const read = () => store.loadHolding(EVE, h.accountId, h.externalId);
    const set = (cost: number | null, quantity = h.quantity) => db.update(holdings).set({ cost, quantity, value: (h.value / h.quantity) * quantity }).where(mine);
    await set(0, h.quantity + 2);
    await store.setHoldingCost(EVE, h.accountId, h.externalId, 12.5);
    expect(await read()).toMatchObject({ averageCost: 12.5, costFrom: "person" });
    // Someone else's holding can't be reached.
    await expect(store.setHoldingCost(BOB, h.accountId, h.externalId, 1)).rejects.toThrow("no longer hold");
    // Two more bought later at 20 move the average on.
    const later = { userId: EVE, accountId: h.accountId, externalId: "later", day: addDays(h.day, 1) };
    await db.insert(trades).values({ ...later, symbol: h.symbol, name: h.name, side: "buy", quantity: 2, price: 20, currency: h.currency });
    await set(0, h.quantity + 4);
    const held = h.quantity + 2;
    expect((await read())!.averageCost).toBeCloseTo((held * 12.5 + 40) / (held + 2));
    // A figure from the broker wins, and without either there is none.
    await set(h.cost);
    expect((await read())!.costFrom).toBe("broker");
    await set(0, h.quantity + 1000);
    expect(await read()).toMatchObject({ averageCost: null, costFrom: null });
    await store.setHoldingCost(EVE, h.accountId, h.externalId, null);
    await db.delete(trades).where(eq(trades.externalId, "later"));
    await set(h.cost);
  });

  it("tells an AI totals and percentages, and nothing it could name", async () => {
    const bank = await store.createAccount(EVE, { name: "Rainy day 4821", kind: "cash", currency: "SGD", last4: ["4821"] }, 7777, TODAY);
    const cats = await store.listCategories(EVE);
    const [food, salary] = [cats.find((c) => c.name === "Food & drink")!, cats.find((c) => c.kind === "income")!];
    await db.update(categories).set({ monthlyLimit: 600 }).where(eq(categories.id, food.id));
    const lastMonth = `${addDays(`${TODAY.slice(0, 7)}-01`, -1).slice(0, 7)}-15`;
    const paid = { userId: EVE, accountId: bank, source: "manual" as const, description: "PAYNOW REF 90210" };
    await db.insert(transactions).values([
      { ...paid, day: TODAY, amount: -61.37, merchant: "Ya Kun Kaya Toast", categoryId: food.id, note: "with Sam" },
      { ...paid, day: TODAY, amount: -88.63, merchant: "Hawker Chan", categoryId: food.id },
      { ...paid, day: lastMonth, amount: 4000, merchant: "Acme Payroll", categoryId: salary.id },
      { ...paid, day: lastMonth, amount: -1000, merchant: "Landlord Lim", categoryId: food.id },
      { ...paid, day: lastMonth, amount: -400, merchant: "Hillside Church", categoryId: cats.find((c) => c.kind === "giving")!.id },
    ]);
    const said = (await aboutMoney(EVE)).flatMap((s) => [s.title, ...s.lines]).join("\n");

    expect(said).toContain("Food & drink: $150 of a $600 budget (25%)");
    expect(said).toMatch(/: in \$4,000, out \$1,000, given as tithes and the like \(not in "out"\) \$400, 65% of income kept\. Spent on: Food & drink \$1,000/);
    // In a month's last days, $150 is within a day's share of what's left.
    expect(said).toMatch(/(Over today's share of the budgets by|Left to spend today within the budgets:) \$/);
    expect(said).toMatch(/Investments: .*\n(?:- .*\n)*- Since .*: \+\d+\.\d%/);
    // Payments, shops, notes, accounts, balances and holdings all stay behind.
    for (const kept of ["PAYNOW", "90210", "Ya Kun", "Hawker", "Acme", "Landlord", "Hillside", "Sam", "61", "88", "Rainy", "4821", "7,777", "Tiger", "3456", "AAPL", "Apple", "TENCENT", "00700", "2,310", "3,000"]) {
      expect(said, kept).not.toContain(kept);
    }
    expect((await aboutMoney(BOB)).flatMap((s) => s.lines).join()).not.toMatch(/\$4,000|\$1,000/);
    await store.deleteAccount(EVE, bank);
  });

  it("renews a token that ran out, once, even when two updates start together", async () => {
    tiger.expire();
    const before = tiger.calls.filter(([m]) => m === "/token").length;
    expect(await Promise.all([syncTiger(EVE), syncTiger(EVE)])).toEqual([{ ok: true }, { ok: true }]);
    expect(tiger.calls.filter(([m]) => m === "/token").length - before).toBe(1);
  });

  it("asks to sign in again when Tiger ends the sign-in, and keeps the holdings", async () => {
    tiger.signOut();
    expect(await syncTiger(EVE)).toMatchObject({ ok: false, error: expect.stringContaining("Sign in again") });
    const brokers = await store.getBrokers(EVE);
    expect(brokers.tiger).toMatchObject({ signedIn: false, waiting: null });
    expect(store.needsAttention(brokers, TODAY)).toBe(true);
    expect((await store.loadDailyMoney(EVE, TODAY)).todos).toContainEqual({ id: "tiger", text: "Sign in to Tiger again", href: "/money/investments" });
    expect((await store.loadInvestments(EVE, TODAY, 30)).holdings).toHaveLength(2);
  });

  it("forgets the sign-in at both ends", async () => {
    await startTiger(EVE);
    await checkTiger(EVE);
    await checkTiger(EVE);
    await disconnectTiger(EVE);
    expect(tiger.calls.at(-1)![0]).toBe("/revoke");
    expect(await saved()).toBeUndefined();
  });
});

describe("Yahoo Finance", () => {
  const asked = { symbol: "VWRA", currency: "USD", day: TODAY, price: 150 };
  const calls = vi.fn();
  let down = false;
  const later = (hours: number) => vi.setSystemTime(Date.now() + hours * 3_600_000);
  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.stubGlobal("fetch", async (url: string) => {
      calls(url);
      if (down) return new Response("Too Many Requests", { status: 429 });
      const { pathname, search } = new URL(url);
      const [status, body] = yahoo(new URL(`http://mock/yahoo${pathname}${search}`));
      return new Response(JSON.stringify(body), { status });
    });
    await db.delete(marketData);
  });
  afterAll(async () => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    await db.delete(marketData);
  });

  it("asks once an hour, and goes on with what it had when there's no answer", async () => {
    expect(await loadMarket(asked)).toMatchObject({ state: "found", listing: { yahoo: "VWRA.L", price: 150 } });
    calls.mockClear();
    await loadMarket(asked);
    expect(calls).not.toHaveBeenCalled();
    later(2);
    await loadMarket(asked);
    expect(calls).toHaveBeenCalledTimes(2);
    down = true;
    later(2);
    expect(await loadMarket(asked)).toMatchObject({ state: "found", listing: { yahoo: "VWRA.L" } });
    expect(await loadMarket({ ...asked, symbol: "D05", currency: "SGD" })).toEqual({ state: "unreachable" });
    down = false;
  });

  it("remembers for a day that nothing matched", async () => {
    const other = { ...asked, symbol: "D05", currency: "SGD", price: 5 };
    expect(await loadMarket(other)).toEqual({ state: "unknown" });
    calls.mockClear();
    later(3);
    expect(await loadMarket(other)).toEqual({ state: "unknown" });
    expect(calls).not.toHaveBeenCalled();
    later(24);
    expect(await loadMarket({ ...other, price: 61 })).toMatchObject({ state: "found", listing: { yahoo: "D05.SI" } });
  });
});

describe("moomoo", () => {
  const moomoo = createMoomoo();
  const FAY = randomUUID();
  const BACK = "https://app.test/money/investments/moomoo";
  beforeAll(async () => {
    vi.stubEnv("MOOMOO_URL", "https://moomoo.test");
    vi.stubEnv("APP_ENCRYPTION_KEY", "only-for-this-test-only-for-this-test");
    vi.stubGlobal("fetch", moomooFetch(moomoo));
    await db.insert(profiles).values({ id: FAY });
    await db.insert(fxRates).values([["USD", 1.1], ["SGD", 1.5]].map(([currency, perEuro]) => ({ currency: String(currency), perEuro: Number(perEuro), day: TODAY }))).onConflictDoNothing();
  });
  afterAll(async () => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    await db.delete(profiles).where(eq(profiles.id, FAY));
  });
  const saved = async () => (await db.select().from(moomooConnections).where(eq(moomooConnections.userId, FAY)))[0];
  /** Opens the page the app links to, and comes back with what moomoo put in the address. */
  const approve = async (from = moomoo) => {
    const back = new URL(from.approve(new URL((await store.getMoomoo(FAY))!.waiting!.link).searchParams)).searchParams;
    return { state: back.get("state")!, code: back.get("code") };
  };

  it("finishes only the sign-in this person started, and keeps nothing readable", async () => {
    await startMoomoo(FAY, BACK);
    expect(await store.getBrokers(FAY)).toMatchObject({ connected: false, moomoo: { signedIn: false, waiting: { expired: false } } });
    expect(await checkMoomoo(FAY)).toBe("waiting");
    const back = await approve();
    // Someone else following the same link gets nothing, and neither does a made-up one.
    await expect(finishMoomoo(BOB, back)).rejects.toThrow("isn't the moomoo sign-in");
    await expect(finishMoomoo(FAY, { ...back, state: "other" })).rejects.toThrow("isn't the moomoo sign-in");
    expect(await checkMoomoo(FAY)).toBe("waiting");
    await finishMoomoo(FAY, back);
    expect(await checkMoomoo(FAY)).toBe("in");
    // Opening the page again after it worked changes nothing.
    await finishMoomoo(FAY, back);
    expect(JSON.stringify(await saved())).not.toMatch(/access-1|refresh-1/);
  });

  it("reads the account once for two tabs, and leaves the unused one out", async () => {
    moomoo.calls.length = 0;
    expect(await Promise.all([syncMoomoo(FAY), syncMoomoo(FAY)])).toEqual([{ ok: true }, { ok: true }]);
    expect(moomoo.calls.filter(([m]) => m === "authorized_trd_accs")).toHaveLength(1);
    expect(await syncMoomoo(FAY)).toEqual({ ok: true });
    const i = await store.loadInvestments(FAY, TODAY, 30);
    expect((await store.listAccounts(FAY)).map((a) => a.name)).toEqual(["moomoo 4455"]);
    expect(i.holdings.map((h) => h.symbol).sort()).toEqual(["D05", "VOO"]);
    expect([i.purchases.length, i.sales.length]).toEqual([1, 1]);
    const [account, external] = i.holdings.find((h) => h.symbol === "VOO")!.id.split("_");
    const holding = (await store.loadHolding(FAY, account, external))!;
    expect(holding).toMatchObject({ averageCost: 500, costFrom: "broker" });
    expect(holding.payments).toHaveLength(1);
    expect(await store.loadHolding(ADA, account, external)).toBeNull();
    expect(store.needsAttention(i.brokers, TODAY)).toBe(false);
  });

  it("renews a token that ran out, and keeps the holdings when the sign-in ends", async () => {
    moomoo.expire();
    expect(await syncMoomoo(FAY)).toEqual({ ok: true });
    moomoo.signOut();
    expect(await syncMoomoo(FAY)).toMatchObject({ ok: false, error: expect.stringContaining("Sign in again") });
    expect((await store.loadDailyMoney(FAY, TODAY)).todos).toContainEqual({ id: "moomoo", text: "Sign in to moomoo again", href: "/money/investments" });
    expect((await store.loadInvestments(FAY, TODAY, 30)).holdings).toHaveLength(2);
  });

  it("keeps no sign-in that was turned down, or that could trade", async () => {
    await startMoomoo(FAY, BACK);
    await expect(finishMoomoo(FAY, { ...(await approve()), code: null })).rejects.toThrow("turned down");
    expect(await store.getMoomoo(FAY)).toMatchObject({ signedIn: false, waiting: null, lastError: expect.stringContaining("turned down") });
    const trader = createMoomoo({ scope: "trade:read trade:write accid:1" });
    vi.stubGlobal("fetch", moomooFetch(trader));
    await startMoomoo(FAY, BACK);
    await expect(finishMoomoo(FAY, await approve(trader))).rejects.toThrow("Trading was allowed");
    expect((await saved()).tokensEncrypted).toBeNull();
    await startMoomoo(FAY, BACK);
    await cancelMoomoo(FAY);
    expect(await checkMoomoo(FAY)).toBe("none");
    await disconnectMoomoo(FAY);
    expect(await saved()).toBeUndefined();
  });
});

describe("budgets", () => {
  const PAM = randomUUID();
  // Late in a month, so that what is "this month" doesn't hang on when this runs.
  const NOW = "2026-11-20";
  const cat = async (name: string) => (await store.listCategories(PAM)).find((c) => c.name === name)!;
  const row = async (name: string) => (await store.loadBudgets(PAM, NOW)).rows.find((r) => r.name === name)!;
  beforeAll(async () => {
    await db.insert(profiles).values({ id: PAM });
    const accountId = await store.createAccount(PAM, { name: "Bank", kind: "cash", currency: "SGD", last4: [] }, 0, NOW);
    const [food, travel, friends, pay] = await Promise.all(["Food & drink", "Travel", "Split with friends", "Salary"].map(async (n) => (await cat(n)).id));
    const paid = (day: string, amount: number, categoryId: string | null) => ({ userId: PAM, accountId, source: "manual" as const, day, amount, merchant: "Shop", description: "", categoryId });
    await db.insert(transactions).values([
      // Begins halfway July, so July isn't a whole month.
      paid("2026-07-19", -90, food),
      ...["2026-08", "2026-09", "2026-10"].flatMap((m) => [paid(`${m}-03`, -300, food), paid(`${m}-25`, 4000, pay), paid(`${m}-09`, -50, friends)]),
      paid("2026-08-12", -80, food),
      paid("2026-09-12", -1900, food),
      paid("2026-10-12", -115, food),
      paid("2026-10-13", 20, food),
      paid("2026-09-02", -600, travel),
      paid("2026-10-14", -45, null),
      paid("2026-11-04", -120, food),
    ]);
  });
  afterAll(async () => {
    await db.delete(profiles).where(eq(profiles.id, PAM));
  });

  it("are suggested from the full months before this one", async () => {
    const all = await store.loadBudgets(PAM, NOW);
    expect(all).toMatchObject({ past: ["2026-08", "2026-09", "2026-10"], months: ["2026-11", "2026-12"], income: 4000, unsorted: 45 });
    // The middle month: September's one big payment doesn't count for more.
    expect(await row("Food & drink")).toMatchObject({ usual: null, spent: 120, past: [380, 2200, 395], costs: { amount: 395, occasional: false, budget: 400 } });
    expect((await row("Travel")).costs).toEqual({ amount: 200, occasional: true, budget: 200 });
    // What friends owe comes back.
    expect((await row("Split with friends")).costs).toBeNull();
    expect((await row("Fun")).costs).toBeNull();
  });

  it("can have more or less for one month, everywhere they count", async () => {
    const food = await cat("Food & drink");
    await expect(store.changeBudget(PAM, food.id, "2026-11-01", 50)).rejects.toThrow("monthly budget first");
    await store.setBudgets(PAM, [{ id: food.id, usual: 400 }]);
    await store.changeBudget(PAM, food.id, "2026-11-01", 50);
    await store.changeBudget(PAM, food.id, "2026-12-01", -30);
    expect((await row("Food & drink")).changes).toEqual([50, -30]);
    const limitOn = async (day: string) => [
      (await store.loadDailyMoney(PAM, day)).spending.budgets.map((b) => b.limit),
      (await store.loadOverview(PAM, day, 30)).spending.find((s) => s.name === "Food & drink")?.limit,
      (await store.loadTotals(PAM, day)).budgets.map((b) => b.limit),
    ];
    expect(await limitOn(NOW)).toEqual([[450], 450, [450]]);
    expect(await limitOn("2026-12-05")).toEqual([[370], 370, [370]]);
    // And back to usual after that.
    expect(await limitOn("2027-01-05")).toEqual([[400], 400, [400]]);

    // The usual one can move under it, and nothing goes below nought.
    await store.setBudgets(PAM, [{ id: food.id, usual: 420 }]);
    expect((await limitOn(NOW))[1]).toBe(470);
    await store.changeBudget(PAM, food.id, "2026-11-01", -9999);
    expect((await row("Food & drink")).changes[0]).toBe(-420);
    expect((await limitOn(NOW))[1]).toBe(0);
    await store.changeBudget(PAM, food.id, "2026-11-01", 0);
    expect((await row("Food & drink")).changes).toEqual([0, -30]);
  });

  it("lose their changes with the budget, and belong to one person", async () => {
    const food = await cat("Food & drink");
    await store.setBudgets(BOB, [{ id: food.id, usual: 1 }]);
    await expect(store.changeBudget(BOB, food.id, "2026-11-01", 5)).rejects.toThrow("no longer exists");
    expect((await row("Food & drink")).usual).toBe(420);
    await store.setBudgets(PAM, [{ id: food.id, usual: null }]);
    expect(await row("Food & drink")).toMatchObject({ usual: null, changes: [0, 0] });
  });

  it("could be lower where some months already were", async () => {
    const saving = await store.loadSaving(PAM, NOW);
    expect(saving).toMatchObject({ months: ["2026-08", "2026-09", "2026-10"], unsorted: 45, goals: [] });
    // September's 2,200 on food makes it the exception, and what friends owe is no one's to cut.
    expect(saving.cuts.map((c) => c.name)).toEqual([]);
    expect(saving.kept?.map((m) => m.month)).toEqual(["2026-08", "2026-09", "2026-10"]);
    expect(saving.kept?.[0].amount).toBe(4000 - 380 - 50);
    expect(await store.loadSaving(randomUUID(), NOW)).toMatchObject({ months: [], cuts: [], bills: [], kept: null, unsorted: 0 });
  });
});

describe("insights", () => {
  const GIL = randomUUID();
  beforeAll(() => db.insert(profiles).values({ id: GIL }));
  afterAll(() => db.delete(profiles).where(eq(profiles.id, GIL)));

  it("adds up a period in the person's own currency, and says which one it can't", async () => {
    await db.insert(fxRates).values([{ currency: "USD", day: TODAY, perEuro: 1 }, { currency: "SGD", day: TODAY, perEuro: 1.5 }]).onConflictDoUpdate({
      target: [fxRates.currency, fxRates.day],
      set: { perEuro: sql`excluded.per_euro` },
    });
    const home = await store.createAccount(GIL, { name: "Home", kind: "cash", currency: "SGD", last4: [] }, 0, "2025-01-01");
    const away = await store.createAccount(GIL, { name: "Away", kind: "cash", currency: "USD", last4: [] }, 0, "2025-01-01");
    const odd = await store.createAccount(GIL, { name: "Odd", kind: "cash", currency: "XTS", last4: [] }, 0, "2025-01-01");
    const cats = await store.listCategories(GIL);
    const food = cats.find((c) => c.name === "Groceries")!.id;
    const add = (accountId: string, day: string, amount: number, merchant: string) =>
      db.insert(transactions).values({ userId: GIL, accountId, day, amount, merchant, description: merchant, categoryId: food, source: "manual" });
    await add(home, "2025-04-01", -10, "Green Basket");
    await add(home, "2025-06-30", -30, "Green Basket");
    await add(home, "2025-07-01", -7, "Next Door");
    await add(away, "2025-05-05", -20, "Far Market");
    await add(odd, "2025-05-06", -99, "Odd Shop");
    await add(home, "2025-01-01", -5, "Green Basket");

    const spring = await store.loadInsights(GIL, periodOf("quarter", "2025-05-01"), TODAY);
    expect(spring).toMatchObject({ currency: "SGD", spent: 70, before: 5, since: "2025-01-01", unknownCurrencies: ["XTS"] });
    expect(spring.places.map((p) => p.merchant)).toEqual(["Green Basket", "Far Market"]);
    expect(spring.names[food]).toBe("Groceries");

    // The list behind it has the same days in it.
    const { transactions: rows } = await store.listTransactions(GIL, { from: spring.period.from, to: spring.period.to });
    expect(rows.map((r) => r.day)).toEqual(["2025-06-30", "2025-05-06", "2025-05-05", "2025-04-01"]);
  });

  it("adds up a year only when it knows anything about it", async () => {
    expect(await store.loadMoneyYear(GIL, 2025, TODAY)).toMatchObject({ currency: "SGD", from: null, most: { name: "Groceries" } });
    expect(await store.loadMoneyYear(GIL, 2024, TODAY)).toBeNull();
  });

  it("finds regular bills beside the period today is in, and leaves tithes and moves out", async () => {
    const [home] = await store.listAccounts(GIL);
    const cats = await store.listCategories(GIL);
    const kind = (name: string) => cats.find((c) => c.name === name)!.id;
    const monthly = (merchant: string, categoryId: string | null) =>
      [92, 61, 31, 0].map((ago) => ({ userId: GIL, accountId: home.id, day: addDays("2026-06-15", -ago), amount: -12, merchant, description: merchant, categoryId, source: "manual" as const }));
    await db.insert(transactions).values([...monthly("Cloudline", kind("Bills")), ...monthly("Unsorted plan", null), ...monthly("A church", kind("Tithes")), ...monthly("To savings", kind("Transfer"))]);
    const now = await store.loadInsights(GIL, periodOf("week", "2026-06-20"), "2026-06-20");
    expect(now.bills.map((b) => [b.merchant, b.every, b.amount, b.next]).sort()).toEqual([
      ["Cloudline", "month", 12, "2026-07-15"],
      ["Unsorted plan", "month", 12, "2026-07-15"],
    ]);
    // Looking further back for them changes nothing else, and an older period has none.
    expect(now.spent).toBe(24);
    expect((await store.loadInsights(GIL, periodOf("month", "2026-04-10"), "2026-06-20")).bills).toEqual([]);
    // Day by day, and only what counts as spending; nobody else's.
    expect([...(await store.spentByDay(GIL, "2026-05-01", "2026-06-20"))]).toEqual([["2026-05-15", 24], ["2026-06-15", 24]]);
    expect((await store.spentByDay(randomUUID(), "2026-05-01", "2026-06-20")).size).toBe(0);
  });
});

describe("a payment split with friends", () => {
  const [KIM, LEE] = [randomUUID(), randomUUID()];
  beforeAll(() => db.insert(profiles).values([{ id: KIM }, { id: LEE }]));
  afterAll(() => db.delete(profiles).where(inArray(profiles.id, [KIM, LEE])));

  it("counts the person's share where it was spent, and the rest until it's paid back", async () => {
    const card = await store.createAccount(KIM, { name: "Card", kind: "cash", currency: "SGD", last4: [] }, 500, addDays(TODAY, -1));
    const cats = await store.listCategories(KIM);
    const [food, friends] = ["Food & drink", "Split with friends"].map((name) => cats.find((c) => c.name === name)!.id);
    const dinner = { accountId: card, day: TODAY, amount: -100, merchant: "Dinner place", categoryId: food, note: null };
    await store.addTransaction(KIM, dinner);
    const [{ id }] = (await store.listTransactions(KIM, {})).transactions;
    const byCategory = async () =>
      Object.fromEntries((await store.loadOverview(KIM, TODAY, 30)).spending.filter((s) => s.spent).map((s) => [s.name, s.spent]));

    await expect(store.splitPayment(LEE, id, 25)).rejects.toThrow("isn't here");
    await expect(store.splitPayment(KIM, id, 100)).rejects.toThrow("less than");
    await expect(store.splitPayment(KIM, id, -1)).rejects.toThrow("less than");
    expect(await byCategory()).toEqual({ "Food & drink": 100 });

    await store.splitPayment(KIM, id, 25);
    expect(await store.findTransaction(KIM, id)).toMatchObject({ amount: -100, friendsPart: 75, categoryId: food });
    expect(await byCategory()).toEqual({ "Food & drink": 25, "Split with friends": 75 });
    const insights = await store.loadInsights(KIM, periodOf("month", TODAY), TODAY);
    expect(insights).toMatchObject({ spent: 100, places: [{ merchant: "Dinner place", spent: 25, count: 1 }] });
    expect(insights.largest.map((p) => p.amount)).toEqual([-25]);
    expect((await store.spentByDay(KIM, TODAY, TODAY)).get(TODAY)).toBe(100);
    // It's in both categories' lists, each with its own part, and the account paid all of it.
    for (const [categoryId, spent] of [[food, 25], [friends, 75]] as const) {
      expect((await store.listTransactions(KIM, { categoryId })).transactions).toHaveLength(1);
      expect((await store.listDaySpending(KIM, { categoryId })).days).toEqual({ [TODAY]: spent });
    }
    expect((await store.loadOverview(KIM, TODAY, 30)).accounts).toMatchObject([{ id: card, balance: 400 }]);

    // Paid back, only the share is left.
    await store.addTransaction(KIM, { ...dinner, amount: 75, merchant: "A friend", categoryId: friends });
    expect(await byCategory()).toEqual({ "Food & drink": 25 });

    // A new amount keeps the split while it still fits, and one that doesn't ends it.
    await store.updateTransaction(KIM, id, { ...dinner, amount: -120 });
    expect(await store.findTransaction(KIM, id)).toMatchObject({ friendsPart: 75 });
    await store.updateTransaction(KIM, id, { ...dinner, amount: -60 });
    expect(await store.findTransaction(KIM, id)).toMatchObject({ friendsPart: null });
    expect((await store.listTransactions(KIM, { categoryId: friends })).transactions.map((t) => t.merchant)).toEqual(["A friend"]);

    await store.splitPayment(KIM, id, 0);
    await store.splitPayment(KIM, id, null);
    expect(await store.findTransaction(KIM, id)).toMatchObject({ friendsPart: null });
    const friend = (await store.listTransactions(KIM, { search: "A friend" })).transactions[0];
    await expect(store.splitPayment(KIM, friend.id, 5)).rejects.toThrow("you paid");

    // Without its category, the friends' part still counts, as not sorted yet.
    await store.splitPayment(KIM, id, 20);
    await store.deleteCategory(KIM, friends);
    expect(await byCategory()).toEqual({ "Food & drink": 20, "No category yet": 40 });
  });
});

describe("undoing a change to payments", () => {
  const [MAY, NED] = [randomUUID(), randomUUID()];
  beforeAll(() => db.insert(profiles).values([{ id: MAY }, { id: NED }]));
  afterAll(() => db.delete(profiles).where(inArray(profiles.id, [MAY, NED])));

  it("brings back everything about them, and only for their owner", async () => {
    vi.stubEnv("APP_ENCRYPTION_KEY", "only-for-this-test-only-for-this-test");
    const card = await store.createAccount(MAY, { name: "Card", kind: "cash", currency: "SGD", last4: [] }, 500, addDays(TODAY, -1));
    const [food, fun] = ["Food & drink", "Fun"].map((name) => ({ name, id: "" }));
    for (const c of await store.listCategories(MAY)) for (const mine of [food, fun]) if (c.name === mine.name) mine.id = c.id;
    const [id, other] = [randomUUID(), randomUUID()];
    const lunch = { accountId: card, day: TODAY, amount: -40, merchant: "Lunch place", categoryId: food.id, note: "with friends" };
    expect(await store.addTransaction(MAY, lunch, { id })).toBeNull();
    await store.addTransaction(MAY, { ...lunch, amount: -9, merchant: "Kiosk" }, { id: other });
    await store.splitPayment(MAY, id, 10);
    await db.update(transactions).set({ needsReview: true, filedByApp: true, externalId: "file:1" }).where(eq(transactions.id, id));
    const [email] = await db
      .insert(emailIngestLog)
      .values({ userId: MAY, messageId: "m1", sender: "bank", subject: "Alert", status: "booked", transactionId: id })
      .returning({ id: emailIngestLog.id });
    const row = async () => (await db.select().from(transactions).where(eq(transactions.id, id)))[0];
    const before = await row();

    // Filed elsewhere, then back, review and all.
    let note = (await writeDown(MAY, [id]))!;
    await store.setCategory(MAY, id, fun.id);
    expect(await row()).toMatchObject({ categoryId: fun.id, needsReview: false });
    expect(await putBack(MAY, note)).toEqual([id]);
    expect(await row()).toEqual(before);

    // Deleted, then back, with the email it came from.
    note = (await writeDown(MAY, [id]))!;
    await store.deleteTransaction(MAY, id);
    await expect(putBack(NED, note)).rejects.toThrow("can't be undone");
    await expect(putBack(MAY, `${note.slice(0, -4)}AAAA`)).rejects.toThrow("can't be undone");
    expect(await row()).toBeUndefined();
    await putBack(MAY, note);
    // Twice is the same as once.
    await putBack(MAY, note);
    expect(await row()).toEqual(before);
    expect((await db.select().from(emailIngestLog).where(eq(emailIngestLog.id, email.id)))[0].transactionId).toBe(id);
    expect((await store.listTransactions(MAY, {})).transactions).toHaveLength(2);

    // Someone else's payments are never written down.
    expect(await writeDown(NED, [id])).toBeNull();

    // Without its category it comes back unsorted; without its account it can't.
    note = (await writeDown(MAY, [id]))!;
    await store.deleteTransaction(MAY, id);
    await store.deleteCategory(MAY, food.id);
    await putBack(MAY, note);
    expect(await row()).toMatchObject({ categoryId: null, amount: -40 });
    await store.deleteAccount(MAY, card);
    await expect(putBack(MAY, note)).rejects.toThrow("can't be undone");
  });
});

describe("savings goals", () => {
  const [HAL, IDA] = [randomUUID(), randomUUID()];
  beforeAll(() => db.insert(profiles).values([{ id: HAL }, { id: IDA }]));
  afterAll(() => db.delete(profiles).where(inArray(profiles.id, [HAL, IDA])));
  const trip = { name: "Trip", target: 3000, due: "2027-06-01", accountId: null, saved: 500 };

  it("follow an amount kept by hand, or what an account holds", async () => {
    await store.addGoal(HAL, trip);
    const pot = await store.createAccount(HAL, { name: "Pot", kind: "cash", currency: "USD", last4: [] }, 1200, TODAY);
    await store.addGoal(HAL, { ...trip, name: "Deposit", due: null, accountId: pot, saved: 77 });
    const [byHand, held] = await store.listGoals(HAL, TODAY);
    expect(byHand).toMatchObject({ name: "Trip", saved: 500, currency: "SGD", due: "2027-06-01" });
    expect(held).toMatchObject({ name: "Deposit", saved: 1200, currency: "USD", accountId: pot });
    expect((await store.loadOverview(HAL, TODAY, 30)).goals).toEqual([byHand, held]);

    await store.updateGoal(HAL, byHand.id, { ...trip, saved: 800 });
    // An account that goes leaves its goal behind, to be filled in by hand.
    await store.deleteAccount(HAL, pot);
    expect(await store.listGoals(HAL, TODAY)).toMatchObject([{ saved: 800 }, { name: "Deposit", accountId: null, saved: 0 }]);
  });

  it("belong to one person", async () => {
    const [goal] = await store.listGoals(HAL, TODAY);
    const mine = await store.createAccount(HAL, { name: "Mine", kind: "cash", currency: "SGD", last4: [] }, 5, TODAY);
    expect(await store.listGoals(IDA, TODAY)).toEqual([]);
    await expect(store.addGoal(IDA, { ...trip, accountId: mine })).rejects.toThrow("no longer exists");
    await expect(store.updateGoal(IDA, goal.id, trip)).rejects.toThrow("no longer exists");
    await store.deleteGoal(IDA, goal.id);
    expect(await store.listGoals(HAL, TODAY)).toHaveLength(2);
    await store.deleteGoal(HAL, goal.id);
    expect(await store.listGoals(HAL, TODAY)).toHaveLength(1);
  });
});

describe("finding a payment", () => {
  const [JO, KAI] = [randomUUID(), randomUUID()];
  beforeAll(() => db.insert(profiles).values([{ id: JO }, { id: KAI }]));
  afterAll(() => db.delete(profiles).where(inArray(profiles.id, [JO, KAI])));

  it("goes by place, note or amount, and is one person's own", async () => {
    const account = await store.createAccount(JO, { name: "Card", kind: "card", currency: "SGD", last4: [] }, 0, TODAY);
    const pay = (merchant: string, amount: number) => store.addTransaction(JO, { accountId: account, day: TODAY, amount, merchant, categoryId: null, note: null });
    await pay("Noodle Corner", -23.6);
    await pay("Bookshop", -23.05);
    await pay("Employer", 1450);
    const places = async (search: string) => (await store.listTransactions(JO, { search })).transactions.map((t) => t.merchant).sort();
    expect(await places("noodle")).toEqual(["Noodle Corner"]);
    expect(await places("23.60")).toEqual(["Noodle Corner"]);
    expect(await places("$23")).toEqual(["Bookshop", "Noodle Corner"]);
    expect(await places("1,450")).toEqual(["Employer"]);
    expect(await places("2")).toEqual([]);
    expect((await searchMoney(JO, "noodle")).map((h) => h.title)).toEqual(["Noodle Corner"]);
    expect(await searchMoney(KAI, "noodle")).toEqual([]);
  });

  it("starts a new one in the account used most, not the newest or the first", async () => {
    const daily = await store.createAccount(JO, { name: "Daily", kind: "cash", currency: "SGD", last4: [] }, 0, TODAY);
    for (const n of [1, 2, 3, 4]) await store.addTransaction(JO, { accountId: daily, day: TODAY, amount: -n, merchant: `Shop ${n}`, categoryId: null, note: null });
    await store.createAccount(JO, { name: "Newest", kind: "cash", currency: "SGD", last4: [] }, 0, TODAY);
    expect((await store.usualAccount(JO, TODAY))?.name).toBe("Daily");
  });
});

describe("what an IBKR report leaves out", () => {
  const LEE = randomUUID();
  beforeAll(() => db.insert(profiles).values([{ id: LEE }]));
  afterAll(() => db.delete(profiles).where(eq(profiles.id, LEE)));

  const held = `<OpenPosition conid="7" symbol="FUND" position="10" markPrice="12" positionValue="120" costBasisMoney="0" reportDate="${addDays(TODAY, -1)}" currency="USD"/>`;
  const answer = (trades: string, positions = held, total = "120") =>
    `<FlexQueryResponse><FlexStatements><FlexStatement accountId="U888"><AccountInformation currency="USD"/>
      <EquitySummaryInBase><EquitySummaryByReportDateInBase reportDate="${addDays(TODAY, -1)}" total="${total}"/></EquitySummaryInBase>
      <OpenPositions>${positions}</OpenPositions><Trades>${trades}</Trades><CashTransactions/>
      </FlexStatement></FlexStatements></FlexQueryResponse>`;
  const bought = (id: string, quantity: number, price: number, day: string) =>
    `<Trade tradeID="${id}" symbol="FUND" quantity="${quantity}" tradePrice="${price}" tradeDate="${day}" currency="USD"/>`;
  const accepted = "<FlexStatementResponse><Status>Success</Status><ReferenceCode>5</ReferenceCode></FlexStatementResponse>";
  /** Answers with a year's trades each time it's asked for one, and notes which days were asked for. */
  const ibkr = (years: string[]) => {
    const asked: (string | null)[] = [];
    const get = vi.fn(async (url: string) => {
      const query = new URL(url).searchParams;
      if (!url.includes("SendRequest")) return new Response(years[asked.length - 1] ?? "");
      asked.push(query.get("fd"));
      return new Response(accepted);
    });
    return { asked, options: { get: get as unknown as typeof fetch, pause: 0 } };
  };
  const cost = async () => (await store.loadInvestments(LEE, TODAY, 30)).holdings[0].gainShare;

  it("is found in earlier years, going back only as far as it takes", async () => {
    await saveConnection(LEE, { token: "12345678901234", queryId: "42", expiresOn: addDays(TODAY, 90) });
    await storeStatement(LEE, "IBKR", parseFlex(answer(bought("3", 4, 11, addDays(TODAY, -30))))[0]);
    expect(await cost()).toBeNull();
    const lastYear = answer(bought("3", 4, 11, addDays(TODAY, -30)));
    const before = answer(bought("1", 6, 10, addDays(TODAY, -500)), "", "60");
    const { asked, options } = ibkr([lastYear, before]);
    await findOlderTrades(LEE, ["U888"], TODAY, options);
    expect(asked).toEqual([365, 730].map((n) => addDays(TODAY, -n).replaceAll("-", "")));
    // 6 at 10 and 4 at 11, now worth 120.
    expect(await cost()).toBeCloseTo(16 / 104);
    // What is held now didn't change with a report from back then.
    expect((await store.loadInvestments(LEE, TODAY, 30)).holdings).toHaveLength(1);

    const again = ibkr([]);
    await findOlderTrades(LEE, ["U888"], TODAY, again.options);
    expect(again.asked).toEqual([]);
  });

  it("stays unknown when no year has it, and isn't asked for again", async () => {
    await db.delete(trades).where(eq(trades.userId, LEE));
    await saveConnection(LEE, { token: "12345678901234", queryId: "42", expiresOn: addDays(TODAY, 90) });
    const { asked, options } = ibkr([answer(""), answer("", "", "0")]);
    await findOlderTrades(LEE, ["U888"], TODAY, options);
    expect(asked).toHaveLength(2);
    expect(await cost()).toBeNull();
    const again = ibkr([]);
    await findOlderTrades(LEE, ["U888"], TODAY, again.options);
    expect(again.asked).toEqual([]);
  });
});
