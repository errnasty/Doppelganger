import "server-only";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { addDays, daysBetween, monthOf, monthStart } from "@/lib/days";
import {
  accountBalances,
  accounts,
  categories,
  holdingDays,
  holdings,
  investmentFlows,
  savingsGoals,
  trades,
  transactions,
} from "@/modules/money/db/schema";
import { ensureCategories, saveSettings } from "./store";

const HISTORY_DAYS = 130;
const cents = (n: number) => Math.round(n * 100) / 100;

const LIMITS: Record<string, number> = { "Food & drink": 420, Groceries: 340, Transport: 120, Shopping: 200, Fun: 150 };

/** Paid by card on some days: who, what for, around how much, and how many days apart. */
const HABITS: [merchant: string, category: string, amount: number, every: number, from: number][] = [
  ["Harbour Lane Café", "Food & drink", 6.4, 2, 0],
  ["Noodle Corner", "Food & drink", 9.8, 3, 1],
  ["Green Basket", "Groceries", 46, 6, 2],
  ["City Metro", "Transport", 3.1, 2, 1],
  ["Nightcab", "Transport", 14.5, 17, 5],
  ["Paper Kite Books", "Shopping", 27, 23, 9],
  ["Oak & Thread", "Shopping", 64, 41, 14],
  ["Riverside Cinema", "Fun", 15, 15, 6],
  ["Two Friends Pizzeria", "Food & drink", 38, 13, 4],
  ["Corner Pharmacy", "Health", 18.5, 39, 11],
];
/** On the same day each month, from the everyday account. */
const MONTHLY: [day: number, merchant: string, category: string, amount: number][] = [
  [1, "Maple Street rent", "Home", -1450],
  [5, "Bright Energy", "Bills", -82.4],
  [8, "Cloudline Mobile", "Bills", -25],
  [25, "Fernway Studio salary", "Salary", 5200],
];

const FUNDS = [
  { symbol: "WRLD", name: "Whole World Index Fund (made up)", start: 88, growth: 0.00065, sway: 0.021, first: 62, monthly: 4 },
  { symbol: "ASIA", name: "Asia Dividend Fund (made up)", start: 21.5, growth: 0.0002, sway: 0.028, first: 140, monthly: 6 },
  { symbol: "BOND", name: "Short Bond Fund (made up)", start: 10.2, growth: 0.0001, sway: 0.004, first: 250, monthly: 0 },
];
const priceOf = (f: (typeof FUNDS)[number], n: number) =>
  cents(f.start * (1 + f.growth * n) * (1 + f.sway * Math.sin(n / 9 + f.start) + (f.sway / 3) * Math.sin(n * 1.7)));

/** Four months of a made-up person's money: two bank accounts, a card and a broker. */
export async function seedSample(userId: string, today: string) {
  const first = addDays(today, -HISTORY_DAYS);
  const days = Array.from({ length: HISTORY_DAYS }, (_, i) => addDays(first, i + 1));
  await saveSettings(userId, { currency: "SGD", skipped: ["alerts", "broker"], allocation: { targets: { Shares: 75, Bonds: 20, Cash: 5 }, types: {} } });
  await ensureCategories(userId);
  await db.transaction(async (tx) => {
    const cats = await tx.select().from(categories).where(eq(categories.userId, userId));
    const mine = new Map(cats.map((c) => [c.name, c.id]));
    for (const [name, monthlyLimit] of Object.entries(LIMITS)) {
      await tx.update(categories).set({ monthlyLimit }).where(eq(categories.id, mine.get(name)!));
    }
    const [everyday, savings, card, broker] = await tx
      .insert(accounts)
      .values([
        { userId, name: "Everyday account", kind: "cash", currency: "SGD", createdAt: new Date(Date.now() - 4000) },
        { userId, name: "Savings", kind: "cash", currency: "SGD", createdAt: new Date(Date.now() - 3000) },
        { userId, name: "Credit card", kind: "card", currency: "SGD", createdAt: new Date(Date.now() - 2000) },
        { userId, name: "Investments", kind: "investment", currency: "SGD", brokerAccountId: "SAMPLE", createdAt: new Date(Date.now() - 1000) },
      ])
      .returning({ id: accounts.id });

    type Row = typeof transactions.$inferInsert;
    const rows: Row[] = [];
    const add = (accountId: string, day: string, merchant: string, category: string | null, amount: number) =>
      rows.push({
        id: randomUUID(),
        userId,
        accountId,
        day,
        amount: cents(amount),
        merchant,
        description: merchant,
        categoryId: category === null ? null : mine.get(category)!,
        needsReview: category === null,
        source: "file",
      });
    /** The last two are the two sides of one move. */
    const pair = () => {
      const [a, b] = rows.slice(-2);
      a.pairId = b.id;
      b.pairId = a.id;
    };

    // They ate out less in one of the months, so there is something to learn from it.
    const thrifty = monthOf(monthStart(today, -2));
    let owed = 0;
    for (const [i, day] of days.entries()) {
      const date = Number(day.slice(8));
      for (const [on, merchant, category, amount] of MONTHLY) if (date === on) add(everyday.id, day, merchant, category, amount);
      if (date === 26) {
        add(everyday.id, day, "To savings", "Transfer", -900);
        add(savings.id, day, "From everyday account", "Transfer", 900);
        pair();
        add(everyday.id, day, "To investments", "Transfer", -500);
      }
      if (date === 20 && owed) {
        add(everyday.id, day, "Card payment", "Transfer", -owed);
        add(card.id, day, "Payment received", "Transfer", owed);
        pair();
        owed = 0;
      }
      for (const [merchant, category, about, every, from] of HABITS) {
        if ((i + from) % every) continue;
        const less = category === "Food & drink" && monthOf(day) === thrifty ? 0.6 : 1;
        const amount = cents(about * less * (0.85 + (((i * 7) % 11) / 11) * 0.35));
        add(card.id, day, merchant, category, -amount);
        owed = cents(owed + amount);
      }
    }
    // Three that nobody has sorted yet, so there is something to try.
    add(card.id, addDays(today, -1), "Lantern Market", null, -23.6);
    add(card.id, addDays(today, -2), "Pedal & Co", null, -41);
    add(card.id, addDays(today, -3), "Blue Door Bakery", null, -12.8);
    await tx.insert(transactions).values(rows);

    const balances: (typeof accountBalances.$inferInsert)[] = [
      { userId, accountId: everyday.id, day: first, balance: 3180 },
      { userId, accountId: savings.id, day: first, balance: 11400 },
      { userId, accountId: card.id, day: first, balance: 0 },
    ];
    const owned = FUNDS.map((f) => f.first);
    const cost = FUNDS.map((f) => f.first * priceOf(f, 0));
    const history: (typeof holdingDays.$inferInsert)[] = [];
    const bought: (typeof trades.$inferInsert)[] = FUNDS.map((f, i) => ({
      userId, accountId: broker.id, externalId: `first-${i}`, day: first, symbol: f.symbol, name: f.name, side: "buy", quantity: f.first, price: priceOf(f, 0), currency: "SGD",
    }));
    const flows: (typeof investmentFlows.$inferInsert)[] = [];
    let cash = 180;
    let month = monthOf(first);
    // Reports come after a market closes, so there are none for weekends or today.
    for (const day of [first, ...days].filter((d) => ![0, 6].includes(new Date(`${d}T00:00:00Z`).getUTCDay()) && d < today)) {
      const n = daysBetween(first, day);
      if (monthOf(day) !== month && Number(day.slice(8)) >= 3) {
        month = monthOf(day);
        flows.push({ userId, accountId: broker.id, externalId: `in-${month}`, day, kind: "deposit", amount: 500, description: "Deposit" });
        cash += 500;
        for (const [i, f] of FUNDS.entries()) {
          if (!f.monthly) continue;
          const price = priceOf(f, n);
          owned[i] += f.monthly;
          cost[i] += f.monthly * price;
          cash -= f.monthly * price;
          bought.push({ userId, accountId: broker.id, externalId: `${month}-${i}`, day, symbol: f.symbol, name: f.name, side: "buy", quantity: f.monthly, price, currency: "SGD" });
        }
        const dividend = cents(owned[1] * 0.09);
        flows.push({ userId, accountId: broker.id, externalId: `div-${month}`, day, kind: "dividend", amount: dividend, description: "ASIA(SAMPLE) CASH DIVIDEND" });
        cash += dividend;
      }
      for (const [i, f] of FUNDS.entries()) {
        history.push({ userId, accountId: broker.id, externalId: f.symbol, day, quantity: owned[i], price: priceOf(f, n), fxToAccount: 1 });
      }
      balances.push({ userId, accountId: broker.id, day, balance: cents(cash + FUNDS.reduce((sum, f, i) => sum + owned[i] * priceOf(f, n), 0)) });
    }
    await tx.insert(savingsGoals).values([
      { userId, name: "A month in the mountains", currency: "SGD", target: 20000, due: monthStart(today, 9), accountId: savings.id, createdAt: new Date(Date.now() - 2000) },
      { userId, name: "New bicycle", currency: "SGD", target: 1800, saved: 1150, createdAt: new Date(Date.now() - 1000) },
    ]);
    const last = history.at(-1)!.day;
    await tx.insert(accountBalances).values(balances);
    await tx.insert(holdingDays).values(history);
    await tx.insert(trades).values(bought);
    if (flows.length) await tx.insert(investmentFlows).values(flows);
    await tx.insert(holdings).values(
      FUNDS.map((f, i) => {
        const price = priceOf(f, daysBetween(first, last));
        return { userId, accountId: broker.id, externalId: f.symbol, symbol: f.symbol, name: f.name, currency: "SGD", quantity: owned[i], price, value: cents(owned[i] * price), cost: cents(cost[i]), fxToAccount: 1, day: last };
      }),
    );
  });
}
