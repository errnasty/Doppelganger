import { eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  accountBalances,
  accounts,
  holdingDays,
  holdings,
  investmentFlows,
  trades,
  type FlowKind,
} from "@/modules/money/db/schema";

// What a broker says about one account, in one shape whoever the broker is.

export type BrokerName = "IBKR" | "Tiger" | "moomoo";

export type Statement = {
  accountId: string;
  /** What the person knows the account by, when that isn't the end of its ID. */
  ending?: string;
  currency: string;
  /** What the account was worth at the end of each day, in its own currency. */
  values: { day: string; value: number }[];
  /** Null when the broker leaves them out, which isn't the same as none. */
  positions: Position[] | null;
  trades: Trade[];
  /** In the account's own currency. */
  flows: Flow[];
};
export type Position = {
  externalId: string;
  symbol: string;
  name: string;
  currency: string;
  quantity: number;
  price: number;
  value: number;
  cost: number | null;
  fxToAccount: number;
  day: string;
};
export type Trade = {
  externalId: string;
  day: string;
  symbol: string;
  name: string;
  side: "buy" | "sell";
  quantity: number;
  price: number;
  fee: number;
  currency: string;
  /** What a sale made after fees, where the broker says so. */
  realised?: number | null;
};
export type Flow = { externalId: string; day: string; kind: FlowKind; amount: number; description: string };

/** Holdings are replaced, and kept by day; trades and cash are kept once each. */
export async function storeStatement(userId: string, broker: BrokerName, s: Statement) {
  await db.transaction(async (tx) => {
    const [account] = await tx
      .insert(accounts)
      .values({
        userId,
        name: `${broker} ${s.ending ?? s.accountId.slice(-4)}`,
        kind: "investment",
        currency: s.currency,
        brokerAccountId: s.accountId,
      })
      .onConflictDoUpdate({
        target: [accounts.userId, accounts.brokerAccountId],
        set: { currency: s.currency },
      })
      .returning({ id: accounts.id });
    const own = { userId, accountId: account.id };

    if (s.values.length) {
      // A day can only be written once per statement.
      const byDay = new Map(s.values.map((v) => [v.day, v.value]));
      await tx
        .insert(accountBalances)
        .values([...byDay].map(([day, balance]) => ({ ...own, day, balance })))
        .onConflictDoUpdate({
          target: [accountBalances.accountId, accountBalances.day],
          set: { balance: sql`excluded.balance`, setAt: sql`now()` },
        });
    }
    if (s.positions) {
      await tx.delete(holdings).where(eq(holdings.accountId, account.id));
      if (s.positions.length) {
        await tx.insert(holdings).values(s.positions.map((p) => ({ ...own, ...p })));
        await tx
          .insert(holdingDays)
          .values(
            s.positions.map(({ externalId, day, quantity, price, fxToAccount }) => ({
              ...own,
              externalId,
              day,
              quantity,
              price,
              fxToAccount,
            })),
          )
          .onConflictDoUpdate({
            target: [holdingDays.accountId, holdingDays.externalId, holdingDays.day],
            set: {
              quantity: sql`excluded.quantity`,
              price: sql`excluded.price`,
              fxToAccount: sql`excluded.fx_to_account`,
            },
          });
      }
    }
    // An order that filled further, or a payment put right, arrives again under the same ID.
    const bought = once(s.trades);
    if (bought.length) {
      await tx
        .insert(trades)
        .values(bought.map((t) => ({ ...own, ...t })))
        .onConflictDoUpdate({
          target: [trades.accountId, trades.externalId],
          set: {
            day: sql`excluded.day`,
            quantity: sql`excluded.quantity`,
            price: sql`excluded.price`,
            fee: sql`excluded.fee`,
            realised: sql`coalesce(excluded.realised, trades.realised)`,
          },
        });
    }
    const paid = once(s.flows);
    if (paid.length) {
      await tx
        .insert(investmentFlows)
        .values(paid.map((f) => ({ ...own, ...f })))
        .onConflictDoUpdate({
          target: [investmentFlows.accountId, investmentFlows.externalId],
          set: { day: sql`excluded.day`, amount: sql`excluded.amount`, description: sql`excluded.description` },
        });
    }
  });
}

/** A row can only be written once per statement; the last one said wins. */
const once = <T extends { externalId: string }>(rows: T[]) => [...new Map(rows.map((r) => [r.externalId, r])).values()];
