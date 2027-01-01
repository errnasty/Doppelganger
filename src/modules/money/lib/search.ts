import "server-only";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { fullDay } from "@/lib/days";
import { named, type FoundHit } from "@/lib/search/hit";
import { accounts, holdings } from "@/modules/money/db/schema";
import { money } from "@/modules/money/format";
import { holdingId, listTransactions } from "@/modules/money/store";

const MOST = 4;

/** Payments by place, note or amount, and what is held by name. */
export async function searchMoney(userId: string, typed: string): Promise<FoundHit[]> {
  const [{ transactions, more }, held] = await Promise.all([
    listTransactions(userId, { search: typed }),
    db
      .select({ accountId: holdings.accountId, externalId: holdings.externalId, symbol: holdings.symbol, name: holdings.name })
      .from(holdings)
      .innerJoin(accounts, and(eq(accounts.id, holdings.accountId), eq(accounts.closed, false)))
      .where(eq(holdings.userId, userId)),
  ]);
  const found = transactions.slice(0, MOST).map((t) => ({
    id: `payment:${t.id}`,
    tab: "money" as const,
    title: t.merchant || t.description,
    note: `${fullDay(t.day)}, ${money(Math.abs(t.amount), t.currency)}`,
    href: `/money/transactions/${t.id}`,
  }));
  return [
    ...named(held, typed, (h) => `${h.symbol} ${h.name}`).map((h) => ({
      id: `holding:${holdingId(h)}`,
      tab: "money" as const,
      title: h.symbol,
      note: h.name,
      href: `/money/investments/${holdingId(h)}`,
    })),
    ...found,
    ...(more || transactions.length > MOST
      ? [{ id: "payments", tab: "money" as const, title: `All payments with “${typed}”`, note: null, href: `/money/transactions?q=${encodeURIComponent(typed)}` }]
      : []),
  ];
}
