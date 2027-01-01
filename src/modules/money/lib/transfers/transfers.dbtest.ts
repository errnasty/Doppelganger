import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { profiles } from "@/lib/db/schema";
import { addDays, dayIn } from "@/lib/days";
import { accountBalances, accounts, emailIngestLog, investmentFlows, transactions } from "@/modules/money/db/schema";
import { importStatement, listImports, undoImport } from "@/modules/money/lib/bank-file/import";
import { readStatement } from "@/modules/money/lib/bank-file/read";
import { ensureAddress, ingestEmail, rereadMoves } from "@/modules/money/lib/email/ingest";
import { putBack, writeDown } from "@/modules/money/lib/undo";
import * as store from "@/modules/money/store";
import { joinPayments, keepApart, linkAllTransfers, linkNew, linkTransfers, listHalfMoves, listMaybe, separate, setOtherAccount } from "./link";

const [ANA, BEN] = [randomUUID(), randomUUID()];
const TODAY = dayIn("Asia/Singapore");
const ago = (n: number) => addDays(TODAY, -n);
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** As DBS writes it, with no space between the day and the time. */
const dbsDay = (day: string) => `${Number(day.slice(8))} ${MONTHS[Number(day.slice(5, 7)) - 1]}`;

let bank: string;
let savings: string;
let token: string;
const all = async (accountId?: string) => (await store.listTransactions(ANA, { accountId })).transactions;
const holds = (id: string) => store.accountBalance(ANA, id, TODAY);
const category = async (name: string) => (await store.listCategories(ANA)).find((c) => c.name === name)!.id;
const pay = async (accountId: string, amount: number, more: { day?: string; merchant?: string; category?: string } = {}) => {
  const id = randomUUID();
  await store.addTransaction(
    ANA,
    { accountId, day: more.day ?? TODAY, amount, merchant: more.merchant ?? "Someone", categoryId: more.category ? await category(more.category) : null, note: null },
    { id, anyway: true },
  );
  // Typed in without a category, as a bank's would be.
  if (!more.category) await db.update(transactions).set({ needsReview: true }).where(eq(transactions.id, id));
  return id;
};
const own = (id: string, amount: string, from: string, to: string, day = TODAY) => ({
  to: [`hook+${token}@example.com`],
  from: "ibanking.alert@dbs.com",
  subject: "iBanking Alerts",
  messageId: id,
  sent: day,
  text: `| Transaction Ref: ${id.replace("-again", "")} Dear Customer, Your Funds Transfer to own account dated ${dbsDay(day)} has been completed. |\n| Date & Time: | ${dbsDay(day)}19:21(SGT) |\n| Amount: | SGD ${amount} |\n| From: | Everyday Account A/C ending ${from} |\n| To: | Rainy Day Account (A/C ending ${to}) |\n\nIf unauthorised, please call DBS hotline.`,
});
const file = (rows: string[]) => readStatement(["Date,Description,Withdrawal (SGD),Deposit (SGD)", ...rows].join("\n"));
const row = (day: string, text: string, out: string, into: string) => `${day.slice(8)}/${day.slice(5, 7)}/${day.slice(0, 4)},${text},${out},${into}`;

beforeAll(async () => {
  vi.stubEnv("APP_ENCRYPTION_KEY", Buffer.alloc(32, 7).toString("base64"));
  await db.insert(profiles).values([{ id: ANA }, { id: BEN }]);
  token = (await ensureAddress(ANA)).token;
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await db.delete(profiles).where(inArray(profiles.id, [ANA, BEN]));
});
beforeEach(async () => {
  await db.delete(accounts).where(eq(accounts.userId, ANA));
  bank = await store.createAccount(ANA, { name: "Everyday", kind: "cash", currency: "SGD", last4: ["1111"] }, 1000, ago(30));
  savings = await store.createAccount(ANA, { name: "Rainy day", kind: "cash", currency: "SGD", last4: ["2222"] }, 5000, ago(30));
});

describe("a bank's email about a move between own accounts", () => {
  it("moves both balances, once, and is no spending", async () => {
    const id = randomUUID();
    expect(await ingestEmail(own(id, "650.00", "1111", "2222"))).toBe("booked");
    expect(await ingestEmail(own(`${id}-again`, "650.00", "1111", "2222"))).toBe("here");
    expect([await holds(bank), await holds(savings)]).toEqual([350, 5650]);
    const [out] = await all(bank);
    const [into] = await all(savings);
    expect(out).toMatchObject({ amount: -650, pairId: into.id, otherAccount: "Rainy day", needsReview: false });
    expect(into).toMatchObject({ amount: 650, pairId: out.id, otherAccount: "Everyday", source: "transfer", merchant: "From Everyday" });
    const seen = await store.loadOverview(ANA, TODAY, 40);
    expect(seen.months.at(-1)).toMatchObject({ into: 0, out: 0 });
    expect(new Set(seen.netWorth.map((p) => p.value))).toEqual(new Set([6000]));
    expect(await store.countToReview(ANA)).toBe(0);
  });

  it("counts for the account it knows, asks for the other, and remembers the answer", async () => {
    expect(await ingestEmail(own(randomUUID(), "50.00", "1111", "9999"))).toBe("booked");
    expect(await store.countToReview(ANA)).toBe(1);
    const [asked] = await listHalfMoves(ANA);
    expect(asked).toMatchObject({ amount: -50, ending: "9999" });
    await setOtherAccount(ANA, asked.id, savings);
    expect(await store.countToReview(ANA)).toBe(0);
    expect(await holds(savings)).toBe(5050);
    await ingestEmail(own(randomUUID(), "60.00", "1111", "9999"));
    expect(await holds(savings)).toBe(5110);
    // From an account that isn't here, it's money in for the one that is.
    expect(await ingestEmail(own(randomUUID(), "7.00", "8888", "1111"))).toBe("booked");
    expect((await all(bank)).some((t) => t.amount === 7)).toBe(true);
    const [other] = await listHalfMoves(ANA);
    await keepApart(ANA, [other.id]);
    expect(await listHalfMoves(ANA)).toEqual([]);
  });

  it("is read again once the app can, and not counted twice by a balance set since", async () => {
    const early = own(randomUUID(), "75.00", "4444", "5555");
    expect(await ingestEmail(early)).toBe("waiting");
    expect(await rereadMoves()).toBe(0);
    await db.update(emailIngestLog).set({ parsed: null }).where(eq(emailIngestLog.messageId, early.messageId));
    await store.updateAccount(ANA, bank, { last4: ["1111", "4444"] }, TODAY);
    await store.updateAccount(ANA, savings, { last4: ["2222", "5555"] }, TODAY);
    await store.setBalance(ANA, bank, 925, TODAY);
    expect(await rereadMoves()).toBe(1);
    expect([await holds(bank), await holds(savings)]).toEqual([925, 5075]);
    expect(await rereadMoves()).toBe(0);
  });

  it("isn't added again by either account's file", async () => {
    await ingestEmail(own(randomUUID(), "650.00", "1111", "2222", ago(5)));
    const seen = await importStatement(ANA, savings, file([row(ago(4), "Incoming transfer", "", "650.00"), row(ago(3), "Interest", "", "1.20")]));
    expect(seen).toMatchObject({ added: 1, here: 1 });
    expect(await importStatement(ANA, bank, file([row(ago(5), "222-2-222222 : I-BANK", "650.00", "")]))).toMatchObject({ added: 0, here: 1 });
    expect([await holds(bank), await holds(savings)]).toEqual([350, 5651.2]);
  });
});

describe("a bank's file", () => {
  it("that names the other account records that side, and undoing it takes both back", async () => {
    const done = await importStatement(ANA, bank, file([row(ago(6), "333-3-332222 : I-BANK", "300.00", ""), row(ago(5), "SOME SHOP", "10.00", "")]));
    expect(done).toMatchObject({ added: 2, moves: 1, toReview: 1 });
    expect(await holds(savings)).toBe(5300);
    expect(await listImports(ANA)).toMatchObject([{ added: 2 }]);
    await undoImport(ANA, done.id!);
    expect(await all()).toEqual([]);
    expect(await holds(savings)).toBe(5000);
  });

  it("doesn't make up a side that the other account's own file would have had", async () => {
    await importStatement(ANA, savings, file([row(ago(20), "Interest", "", "1.00"), row(ago(1), "Interest", "", "2.00")]));
    await importStatement(ANA, bank, file([row(ago(10), "333-3-332222 : I-BANK", "300.00", "")]));
    expect(await holds(savings)).toBe(5003);
  });

  it("links what both files have, days apart, and the chart stays level in between", async () => {
    await importStatement(ANA, bank, file([row(ago(6), "333-3-332222 : I-BANK", "300.00", "")]));
    await db.delete(transactions).where(eq(transactions.accountId, savings));
    await importStatement(ANA, savings, file([row(ago(4), "FAST from me", "", "300.00")]));
    const [out] = await all(bank);
    expect(out.otherAccount).toBe("Rainy day");
    const { netWorth, onTheWay } = await store.loadOverview(ANA, TODAY, 20);
    expect(new Set(netWorth.map((p) => p.value))).toEqual(new Set([6000]));
    expect(onTheWay).toBe(0);
  });
});

describe("payments with nothing but the amount in common", () => {
  it("are asked about, and a no is remembered", async () => {
    const [a, b] = [await pay(bank, -40), await pay(savings, 40, { day: ago(1) })];
    await linkTransfers(ANA);
    expect(await listMaybe(ANA)).toMatchObject([{ out: { id: a }, into: { id: b } }]);
    await keepApart(ANA, [a, b]);
    expect(await listMaybe(ANA)).toEqual([]);

    const [c, d] = [await pay(bank, -41), await pay(savings, 41)];
    await joinPayments(ANA, c, d);
    expect((await store.findTransaction(ANA, c))?.pairId).toBe(d);
    // It turns out not to be one: both want a category again, and aren't matched again.
    await separate(ANA, c);
    expect(await store.findTransaction(ANA, d)).toMatchObject({ pairId: null, categoryId: null, needsReview: true });
    await linkTransfers(ANA);
    expect(await listMaybe(ANA)).toEqual([]);
  });

  it("stay what their owner filed them as", async () => {
    const [a, b] = [await pay(bank, -40, { category: "Food & drink" }), await pay(savings, 40, { category: "Transfer" })];
    await linkTransfers(ANA);
    expect((await store.findTransaction(ANA, a))?.pairId).toBeNull();
    expect((await store.findTransaction(ANA, b))?.pairId).toBeNull();
  });
});

describe("a move that is changed", () => {
  const move = async (amount = 100) => {
    const id = await pay(bank, -amount, { category: "Transfer", merchant: "My savings" });
    await setOtherAccount(ANA, id, savings);
    return id;
  };

  it("takes the side the app wrote down along", async () => {
    const id = await move();
    const t = (await store.findTransaction(ANA, id))!;
    await store.updateTransaction(ANA, id, { ...t, amount: -120, day: ago(1) });
    expect(await all(savings)).toMatchObject([{ amount: 120, day: ago(1) }]);
    await store.deleteTransaction(ANA, id);
    expect(await all()).toEqual([]);
  });

  it("is no move once it's filed as something else, and undo brings it all back", async () => {
    const id = await move();
    const note = (await writeDown(ANA, [id]))!;
    await store.setCategory(ANA, id, await category("Fun"));
    expect(await all(savings)).toEqual([]);
    expect(await store.findTransaction(ANA, id)).toMatchObject({ pairId: null });
    await putBack(ANA, note);
    expect(await all(savings)).toMatchObject([{ amount: 100, pairId: id }]);
    expect(await holds(savings)).toBe(5100);
  });

  it("can be undone, which takes away the side that was written down", async () => {
    const id = await pay(bank, -30);
    const note = (await writeDown(ANA, [id]))!;
    await setOtherAccount(ANA, id, savings);
    expect(await holds(savings)).toBe(5030);
    await putBack(ANA, note);
    expect(await store.findTransaction(ANA, id)).toMatchObject({ pairId: null, categoryId: null });
    expect(await holds(savings)).toBe(5000);
  });

  it("teaches where the next one by that name goes", async () => {
    await move();
    const next = await pay(bank, -70, { category: "Transfer", merchant: "My savings", day: ago(1) });
    await linkNew(ANA, [next]);
    expect((await store.findTransaction(ANA, next))?.otherAccount).toBe("Rainy day");
    // Deleting the written-down side means it: it doesn't come back.
    await store.deleteTransaction(ANA, (await store.findTransaction(ANA, next))!.pairId!);
    await linkAllTransfers();
    expect(await holds(savings)).toBe(5100);
  });

  it("can't be made with another person's payment or account", async () => {
    const id = await pay(bank, -30);
    const theirs = await store.createAccount(BEN, { name: "Ben's", kind: "cash", currency: "SGD", last4: ["2222"] }, 0, TODAY);
    await expect(setOtherAccount(ANA, id, theirs)).rejects.toThrow("Pick another");
    await expect(setOtherAccount(BEN, id, theirs)).rejects.toThrow("has changed");
    await expect(joinPayments(BEN, id, await pay(savings, 30))).rejects.toThrow("have changed");
    await expect(separate(BEN, id)).rejects.toThrow("has changed");
    await keepApart(BEN, [id]);
    const [mine] = await db.select().from(transactions).where(eq(transactions.id, id));
    expect(mine).toMatchObject({ apart: false, pairId: null });
  });

  it("between two currencies is left to its owner", async () => {
    const usd = await store.createAccount(ANA, { name: "Dollars", kind: "cash", currency: "USD", last4: [] }, 0, TODAY);
    await expect(setOtherAccount(ANA, await pay(bank, -30), usd)).rejects.toThrow("is in USD");
  });
});

it("counts money on its way to a broker until its report has it", async () => {
  const [broker] = await db.insert(accounts).values({ userId: ANA, name: "Broker", kind: "investment", currency: "SGD", brokerAccountId: "U1" }).returning({ id: accounts.id });
  await db.insert(accountBalances).values([
    { userId: ANA, accountId: broker.id, day: ago(20), balance: 2000 },
    { userId: ANA, accountId: broker.id, day: ago(7), balance: 2500 },
  ]);
  await db.insert(investmentFlows).values({ userId: ANA, accountId: broker.id, externalId: "d1", day: ago(8), kind: "deposit", amount: 500, description: "Deposit" });
  await pay(bank, -500, { category: "Transfer", merchant: "Interactive Br Sg", day: ago(10) });
  const level = await store.loadOverview(ANA, TODAY, 15);
  expect(new Set(level.netWorth.map((p) => p.value))).toEqual(new Set([8000]));
  await pay(bank, -200, { category: "Transfer", merchant: "Interactive Br Sg", day: ago(1) });
  const moving = await store.loadOverview(ANA, TODAY, 15);
  expect(moving.netWorth.at(-1)!.value).toBe(8000);
  expect(moving.onTheWay).toBe(200);
});

it("shares one account between the goals that follow it", async () => {
  const goal = { due: null, accountId: savings, saved: 0 };
  await store.addGoal(ANA, { ...goal, name: "Someday", target: 9000 });
  await store.addGoal(ANA, { ...goal, name: "Trip", target: 3000, due: addDays(TODAY, 90) });
  expect(await store.listGoals(ANA, TODAY)).toMatchObject([
    { name: "Someday", saved: 2000, account: "Rainy day" },
    { name: "Trip", saved: 3000, account: "Rainy day" },
  ]);
  await ingestEmail(own(randomUUID(), "650.00", "1111", "2222"));
  expect((await store.listGoals(ANA, TODAY))[0].saved).toBe(2650);
});
