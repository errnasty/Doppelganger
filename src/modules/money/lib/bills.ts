import { addDays, daysBetween, monthStart } from "@/lib/days";

// Finds the payments that come back by themselves: rent, a phone plan, a
// subscription. Going by the dates and amounts only, so it says nothing until a
// payment has come round often enough to be sure. No database in here.

export type Paid = { day: string; /** Money out is positive here. */ amount: number; merchant: string; accountId: string };

export type Every = "month" | "quarter" | "year";
export type Bill = {
  merchant: string;
  every: Every;
  /** The latest one, or for a bill that varies, what the last three were on average. */
  amount: number;
  /** A phone plan is the same each time; electricity isn't. */
  varies: boolean;
  last: string;
  /** When the next one is expected. A little in the past when it's late. */
  next: string;
  /** What it cost before it last went up. */
  was: { amount: number; until: string } | null;
};

/** Days from one to the next, and how many it takes to call it regular. */
const RHYTHMS: { every: Every; months: number; gap: [number, number]; least: number; late: number }[] = [
  { every: "month", months: 1, gap: [25, 36], least: 3, late: 10 },
  { every: "quarter", months: 3, gap: [83, 99], least: 3, late: 20 },
  { every: "year", months: 12, gap: [350, 381], least: 2, late: 30 },
];
/** Exchange rates move a foreign subscription by this much without its price changing. */
const SAME = 0.03;
/** A price that moves by more than this isn't the same bill any more. */
const RISE = 0.4;
/** Around the same date each time, give or take a weekend. */
const SPREAD = 4;
/** One that varies has only its dates to go by, so it takes one more to be sure. */
const LEAST_VARYING = 4;
/** Somewhere paid more often than this is a place someone goes, not a company that bills them. */
const VISITS_A_MONTH = 4;
/** How far back to look: a yearly one has to come round. */
export const BILL_DAYS = 400;

const same = (a: number, b: number) => Math.abs(a - b) <= SAME * Math.max(a, b);

/** The same day `n` months on, or that month's last day when it's shorter. */
function addMonths(day: string, n: number): string {
  const start = monthStart(day, n);
  const end = addDays(monthStart(start, 1), -1);
  const same = addDays(start, Number(day.slice(8)) - 1);
  return same < end ? same : end;
}

/** On the same date each month, or exactly as many days apart, as a 30-day plan is. */
function keepsTime(days: string[]): boolean {
  const gaps = days.slice(1).map((d, i) => daysBetween(days[i], d));
  if (Math.max(...gaps) - Math.min(...gaps) <= (gaps.length > 3 ? 1 : 0)) return true;
  const dates = days.map((d) => Number(d.slice(8))).sort((a, b) => a - b);
  // The widest empty stretch of the month, going round the end of it.
  const empty = Math.max(...dates.map((d, i) => (i ? d - dates[i - 1] : d + 30.4 - dates[dates.length - 1])));
  return 30.4 - empty <= SPREAD;
}

/** The bill a list of payments to one place makes, or null. Oldest first, one a day. */
function billIn(paid: Paid[], knownTo: string, today: string): Bill | null {
  for (const { every, months, gap, least, late } of RHYTHMS) {
    let start = paid.length - 1;
    while (start > 0) {
      const days = daysBetween(paid[start - 1].day, paid[start].day);
      if (days < gap[0] || days > gap[1]) break;
      start--;
    }
    const run = paid.slice(start);
    if (run.length < least || !keepsTime(run.map((p) => p.day))) continue;

    const amounts = run.map((p) => p.amount);
    const changes = amounts.slice(1).filter((a, i) => !same(a, amounts[i])).length;
    const varies = changes > Math.max(1, Math.floor(run.length / 6));
    if (varies) {
      if (every !== "month" || run.length < LEAST_VARYING || Math.max(...amounts) > 3 * Math.min(...amounts)) continue;
    } else if (amounts.slice(1).some((a, i) => Math.abs(a - amounts[i]) > RISE * Math.max(a, amounts[i]))) continue;

    const last = run[run.length - 1];
    let next = addMonths(last.day, months);
    // It didn't come when it was due, though later payments are known: it stopped.
    if (knownTo > addDays(next, late)) return null;
    for (let n = 2; addDays(next, late) < today; n++) next = addMonths(last.day, months * n);

    const lately = amounts.slice(-3);
    const rise = varies ? -1 : amounts.findLastIndex((a, i) => i > 0 && a > amounts[i - 1] && !same(a, amounts[i - 1]));
    return {
      merchant: last.merchant,
      every,
      varies,
      amount: varies ? lately.reduce((a, b) => a + b, 0) / lately.length : last.amount,
      last: last.day,
      next,
      was: rise > 0 ? { amount: amounts[rise - 1], until: run[rise].day } : null,
    };
  }
  return null;
}

/** Every regular bill in these payments, the next one due first. */
export function findBills(payments: Paid[], today: string): Bill[] {
  const places = new Map<string, Paid[]>();
  const knownTo = new Map<string, string>();
  for (const p of [...payments].sort((a, b) => a.day.localeCompare(b.day))) {
    knownTo.set(p.accountId, p.day);
    if (p.amount <= 0) continue;
    const key = p.merchant.trim().toLowerCase();
    places.set(key, [...(places.get(key) ?? []), p]);
  }
  const find = (paid: Paid[]) => {
    const byDay: Paid[] = [];
    for (const p of paid) {
      const before = byDay.at(-1);
      if (before?.day === p.day) byDay[byDay.length - 1] = { ...p, amount: before.amount + p.amount };
      else byDay.push(p);
    }
    return billIn(byDay, knownTo.get(paid.at(-1)!.accountId)!, today);
  };
  return [...places.values()]
    .flatMap((paid) => {
      const whole = find(paid);
      if (whole) return [whole];
      // At a café the same few prices are bound to come round a month apart.
      const months = Math.max(1, daysBetween(paid[0].day, paid[paid.length - 1].day) / 30.4);
      if (paid.length / months > VISITS_A_MONTH) return [];
      // Two plans with one company, or a plan with a shop that sells other things too.
      const prices: Paid[][] = [];
      for (const p of paid) {
        const group = prices.find((g) => same(g[g.length - 1].amount, p.amount));
        if (group) group.push(p);
        else prices.push([p]);
      }
      return prices.length > 1 ? prices.map(find).filter((b) => b !== null) : [];
    })
    .sort((a, b) => a.next.localeCompare(b.next) || b.amount - a.amount);
}

/** Whether a payment is one of these bills coming round, at today's price or an earlier one. */
export function billMatcher(bills: Bill[]): (p: Pick<Paid, "merchant" | "amount">) => boolean {
  return (p) =>
    p.amount > 0 &&
    bills.some(
      (b) =>
        b.merchant.trim().toLowerCase() === p.merchant.trim().toLowerCase() &&
        (b.varies || Math.abs(b.amount - p.amount) <= RISE * Math.max(b.amount, p.amount)),
    );
}

const MONTHS = { month: 1, quarter: 3, year: 12 };
/** What it comes to in a month. */
export const monthly = (bill: Pick<Bill, "amount" | "every">) => bill.amount / MONTHS[bill.every];
