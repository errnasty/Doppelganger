import { addDays, daysBetween, monthOf, monthStart } from "@/lib/days";
import type { CategoryKind } from "@/modules/money/db/schema";

const cents = (n: number) => Math.round(n * 100) / 100;

/** How many days a daily chart shows. */
export const DAILY_DAYS = 7;

/** What moved in one category on one day, already in the person's currency. */
export type DayRow = { day: string; categoryId: string | null; into: number; out: number };
type Budgeted = { id: string; name: string; kind: CategoryKind; monthlyLimit: number | null };

export type DailySpending = {
  days: { day: string; spent: number }[];
  /** What the budgets leave for today: what was left this morning, spread over the days to go. Null without budgets. */
  allowance: number | null;
  left: number | null;
  /** Budgets with a tenth or less to go. */
  tight: { name: string; over: boolean }[];
  /** Every budget this month, the fullest first. */
  budgets: { id: string; name: string; spent: number; limit: number }[];
};

/** What of it was spending. `kind` is undefined for what hasn't been sorted yet. */
export function netSpent({ into, out }: { into: number; out: number }, kind: CategoryKind | undefined): number {
  if (kind && kind !== "expense") return 0;
  // A refund lowers what was spent. Money in without a category may be anything.
  return kind === "expense" ? out - into : out;
}

/**
 * Spending for each of the last seven days, and what is left for today.
 *
 * The chart counts everything spent. The allowance counts only what has a
 * budget, plus what hasn't been sorted yet: rent paid from a category without
 * a budget shouldn't use up the food money.
 */
export function dailySpending(rows: DayRow[], categories: Budgeted[], today: string): DailySpending {
  const byId = new Map(categories.map((c) => [c.id, c]));
  const net = (r: DayRow) => netSpent(r, r.categoryId ? byId.get(r.categoryId)?.kind : undefined);
  const total = (some: DayRow[]) => some.reduce((sum, r) => sum + net(r), 0);

  const first = addDays(today, 1 - DAILY_DAYS);
  const days = Array.from({ length: DAILY_DAYS }, (_, i) => {
    const day = addDays(first, i);
    return { day, spent: cents(Math.max(0, total(rows.filter((r) => r.day === day)))) };
  });

  const budgets = categories.filter((c) => c.kind === "expense" && c.monthlyLimit !== null);
  if (!budgets.length) return { days, allowance: null, left: null, tight: [], budgets: [] };

  const month = rows.filter((r) => monthOf(r.day) === monthOf(today));
  const counted = month.filter((r) => r.categoryId === null || budgets.some((b) => b.id === r.categoryId));
  const limit = budgets.reduce((sum, b) => sum + b.monthlyLimit!, 0);
  const leftThisMorning = limit - total(counted.filter((r) => r.day < today));
  const allowance = cents(Math.max(0, leftThisMorning) / daysBetween(today, monthStart(today, 1)));
  const used = budgets.map((b) => ({
    id: b.id,
    name: b.name,
    spent: cents(Math.max(0, total(month.filter((r) => r.categoryId === b.id)))),
    limit: b.monthlyLimit!,
  }));
  const share = (b: { spent: number; limit: number }) => (b.limit > 0 ? b.spent / b.limit : b.spent > 0 ? Infinity : 0);
  return {
    days,
    allowance,
    left: cents(allowance - total(counted.filter((r) => r.day === today))),
    tight: used.filter((b) => b.spent > 0 && b.spent >= b.limit * 0.9).map((b) => ({ name: b.name, over: b.spent > b.limit })),
    budgets: used.sort((a, b) => (share(b) === share(a) ? a.name.localeCompare(b.name) : share(b) - share(a))),
  };
}

/** What one account was worth at the end of a day, as its broker reported it. */
export type Mark = { accountId: string; day: string; value: number };
export type Deposit = { accountId: string; day: string; amount: number };
export type DailyGain = { day: string; change: number; /** Of what was invested the day before. */ share: number | null };

/** What the investments gained or lost on each reported day. Money put in or taken out isn't a gain or a loss. */
export function dailyGains(marks: Mark[], deposits: Deposit[]): DailyGain[] {
  const days = new Map<string, { change: number; from: number }>();
  for (const id of new Set(marks.map((m) => m.accountId))) {
    const own = marks.filter((m) => m.accountId === id).sort((a, b) => a.day.localeCompare(b.day));
    for (let i = 1; i < own.length; i++) {
      const [was, now] = [own[i - 1], own[i]];
      const added = deposits
        .filter((d) => d.accountId === id && d.day > was.day && d.day <= now.day)
        .reduce((sum, d) => sum + d.amount, 0);
      const sofar = days.get(now.day) ?? { change: 0, from: 0 };
      days.set(now.day, { change: sofar.change + now.value - was.value - added, from: sofar.from + was.value });
    }
  }
  return [...days]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, { change, from }]) => ({ day, change: cents(change), share: from > 0 ? change / from : null }))
    .slice(-DAILY_DAYS);
}
