import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq, inArray, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { profiles } from "@/lib/db/schema";
import { addDays, dayIn } from "@/lib/days";
import { seal } from "@/lib/secrets";
import { accounts, brokerConnections, categories, holdings, moneySettings, rules, tigerConnections, transactions } from "@/modules/money/db/schema";
import { importStatement } from "@/modules/money/lib/bank-file/import";
import type { Statement } from "@/modules/money/lib/bank-file/read";
import { findOlderTrades, saveConnection, syncBroker } from "@/modules/money/lib/ibkr/sync";
import { keepSignins } from "@/modules/money/lib/signins";
import { deleteWithMove, joinPayments, linkTransfers } from "@/modules/money/lib/transfers/link";
import * as store from "@/modules/money/store";

// One person on two devices, or many people, at the same moment.
// Each of these went wrong before it was fixed: see docs/many-people.md.

const ADA = randomUUID();
const CROWD = Array.from({ length: 14 }, () => randomUUID());
const TODAY = dayIn("Asia/Singapore");
const ago = (n: number) => addDays(TODAY, -n);

const account = (name: string, last4: string[] = []) => store.createAccount(ADA, { name, kind: "cash", currency: "SGD", last4 }, 0, TODAY);
const row = (day: string, amount: number, place: string) => ({ day, posted: day, amount, original: null, code: "", description: place, place, line: `${day} ${place} ${amount}` });
const file = (endings: string[], rows: Statement["rows"]): Statement => ({ name: null, endings, currency: "SGD", balance: null, rows, pending: 0, unread: 0 });
const pay = async (accountId: string, amount: number, merchant = "Someone") => {
  const id = randomUUID();
  await store.addTransaction(ADA, { accountId, day: TODAY, amount, merchant, categoryId: null, note: null }, { id, anyway: true });
  return id;
};
const payments = () => db.select().from(transactions).where(eq(transactions.userId, ADA));
/** What the database itself said, if anything went wrong there. */
const faults = (answers: PromiseSettledResult<unknown>[]) =>
  answers.flatMap((a) => (a.status === "rejected" && !(a.reason instanceof store.MoneyError) ? [String(a.reason.cause ?? a.reason)] : []));

beforeAll(async () => {
  vi.stubEnv("APP_ENCRYPTION_KEY", Buffer.alloc(32, 7).toString("base64"));
  await db.insert(profiles).values([ADA, ...CROWD].map((id) => ({ id })));
});
beforeEach(async () => {
  for (const table of [accounts, rules, categories, moneySettings]) await db.delete(table).where(eq(table.userId, ADA));
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await db.delete(profiles).where(inArray(profiles.id, [ADA, ...CROWD]));
});

describe("bank files", () => {
  it("teach an account every card ending, also two files at once", async () => {
    const id = await account("Everyday", ["1111"]);
    await Promise.all([
      importStatement(ADA, id, file(["2222"], [row(ago(3), -4, "Stall")])),
      importStatement(ADA, id, file(["3333"], [row(ago(2), -5, "Shop")])),
    ]);
    expect((await store.listAccounts(ADA))[0].last4.sort()).toEqual(["1111", "2222", "3333"]);
  });

  it("aren't counted twice when one goes into two accounts at once", async () => {
    const [a, b] = [await account("One"), await account("Two")];
    const same = file([], [1, 2, 3, 4].map((n) => row(ago(n), -n, `Shop ${n}`)));
    const answers = await Promise.allSettled([importStatement(ADA, a, same), importStatement(ADA, b, same)]);
    expect(faults(answers)).toEqual([]);
    expect(await payments()).toHaveLength(4);
  });
});

describe("the same thing said twice at once", () => {
  it("leaves one rule", async () => {
    await account("Everyday");
    const [first] = await store.listCategories(ADA);
    const answers = await Promise.allSettled([1, 2, 3, 4].map(() => store.saveRule(ADA, { contains: "Corner Stall", merchant: null, categoryId: first.id })));
    expect(faults(answers)).toEqual([]);
    expect(await store.listRules(ADA)).toHaveLength(1);
  });

  it("leaves one category, and says so in words", async () => {
    const answers = await Promise.allSettled([1, 2, 3, 4].map(() => store.addCategory(ADA, { name: "Climbing", kind: "expense" })));
    expect(faults(answers)).toEqual([]);
    expect(answers.filter((a) => a.status === "fulfilled")).toHaveLength(1);
  });
});

it("remembers every step that was skipped at once", async () => {
  await Promise.all((["import", "alerts", "broker"] as const).map((step) => store.skipStep(ADA, step)));
  expect((await store.getSettings(ADA)).skipped.sort()).toEqual(["alerts", "broker", "import"]);
});

describe("a move between accounts", () => {
  it("can be deleted from both sides at once", async () => {
    const [a, b] = [await account("One"), await account("Two")];
    const all: PromiseSettledResult<unknown>[] = [];
    for (let round = 0; round < 15; round++) {
      const [out, into] = [await pay(a, -50), await pay(b, 50)];
      await joinPayments(ADA, out, into);
      all.push(...(await Promise.allSettled([deleteWithMove(ADA, out), deleteWithMove(ADA, into)])));
    }
    expect(faults(all)).toEqual([]);
    expect(await payments()).toEqual([]);
  }, 30_000);

  it("isn't made of a payment that is being changed", async () => {
    const [a, b] = [await account("One", ["1111"]), await account("Two", ["2222"])];
    const transfer = (await store.listCategories(ADA)).find((c) => c.kind === "transfer")!.id;
    for (let round = 0; round < 25; round++) {
      const [out] = [await pay(a, -50, "To Two"), await pay(b, 50, "From One")];
      await db.update(transactions).set({ categoryId: transfer }).where(eq(transactions.userId, ADA));
      const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
      await Promise.all([
        linkTransfers(ADA),
        wait(round % 8).then(() => store.updateTransaction(ADA, out, { accountId: a, day: TODAY, amount: -60, merchant: "To Two", categoryId: transfer, note: null })),
      ]);
      const now = await payments();
      const broken = now.filter((t) => t.pairId && now.find((o) => o.id === t.pairId)?.amount !== -t.amount);
      expect(broken.map((t) => t.amount), `round ${round}`).toEqual([]);
      await db.delete(transactions).where(eq(transactions.userId, ADA));
    }
  }, 30_000);
});

describe("a broker that's slow to renew sign-ins", () => {
  const SLOW = 1500;
  let renewed: string[] = [];
  const signins = keepSignins<{ clientId: string }>({
    broker: "Tiger",
    table: tigerConnections,
    renew: async (_, tokens) => {
      renewed.push(tokens.refresh ?? "");
      await new Promise((done) => setTimeout(done, SLOW));
      return { access: `new-${tokens.access}`, refresh: `new-${tokens.refresh}`, expiresAt: Date.now() + 3_600_000 };
    },
  });
  beforeEach(async () => {
    renewed = [];
    await db.delete(tigerConnections).where(inArray(tigerConnections.userId, CROWD));
    for (const userId of CROWD) {
      const old = { access: userId, refresh: userId, expiresAt: Date.now() - 1000 };
      await db.insert(tigerConnections).values({ userId, clientId: "c", tokensEncrypted: seal(JSON.stringify(old), `tiger:${userId}`) });
    }
  });

  it("doesn't keep everyone else from the database", async () => {
    const all = Promise.all(CROWD.map((userId) => signins.asking(userId, async (access) => access)()));
    await new Promise((done) => setTimeout(done, 200));
    const asked = Date.now();
    await db.execute(sql`select 1`);
    const waited = Date.now() - asked;
    // And each got their own.
    expect(await all).toEqual(CROWD.map((userId) => `new-${userId}`));
    expect(waited).toBeLessThan(500);
  }, 30_000);

  it("is asked once for a person, however many updates want a token", async () => {
    const [userId] = CROWD;
    const got = await Promise.all([1, 2, 3, 4, 5].map(() => signins.asking(userId, async (access) => access)()));
    expect(renewed).toEqual([userId]);
    expect(new Set(got)).toEqual(new Set([`new-${userId}`]));
  }, 30_000);
});

describe("IBKR, connected again while the old report is on its way", () => {
  const again = () => saveConnection(ADA, { token: "99999999999999", queryId: "2", expiresOn: addDays(TODAY, 300) });
  const connection = async () => (await db.select().from(brokerConnections).where(eq(brokerConnections.userId, ADA)))[0];
  const refusing = vi.fn(async () => {
    await again();
    return new Response("<FlexStatementResponse><Status>Fail</Status><ErrorCode>1012</ErrorCode></FlexStatementResponse>");
  });

  it("doesn't show what was wrong with the old one", async () => {
    await saveConnection(ADA, { token: "11111111111111", queryId: "1", expiresOn: TODAY });
    vi.stubGlobal("fetch", refusing);
    await syncBroker(ADA).finally(() => vi.unstubAllGlobals());
    expect(await connection()).toMatchObject({ queryId: "2", lastError: null });
  });

  it("looks through all its years, however far the old one got", async () => {
    const id = await account("IBKR");
    await db.update(accounts).set({ brokerAccountId: "U1" }).where(eq(accounts.id, id));
    await db.insert(holdings).values({ userId: ADA, accountId: id, externalId: "1", symbol: "FUND", name: "Fund", quantity: 1, price: 1, currency: "USD", value: 1, fxToAccount: 1, day: TODAY });
    await saveConnection(ADA, { token: "11111111111111", queryId: "1", expiresOn: TODAY });
    await findOlderTrades(ADA, ["U1"], TODAY, { get: refusing as unknown as typeof fetch, pause: 0 });
    expect(refusing).toHaveBeenCalled();
    expect(await connection()).toMatchObject({ queryId: "2", tradesFrom: null });
  });
});
