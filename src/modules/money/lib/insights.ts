import { addDays, daysBetween, fullDay, monthOf, monthStart } from "@/lib/days";
import { monthLabel } from "@/modules/money/format";
import { flowOf, type Flow } from "@/modules/money/lib/flow";

// What a stretch of payments adds up to: over time, by category, by place and by
// day of the week, against the stretch before it. No database in here.

export const STRETCHES = ["week", "month", "quarter", "year"] as const;
export type Stretch = (typeof STRETCHES)[number];
export const isStretch = (v: unknown): v is Stretch => STRETCHES.includes(v as Stretch);

export type Period = { by: Stretch; from: string; /** The last day in it. */ to: string };

const MONTHS = { month: 1, quarter: 3, year: 12 };
/** Monday is 0. */
const weekday = (day: string) => (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7;

/** The week (from Monday), month, quarter or year that `day` is in, or the one `n` later. */
export function periodOf(by: Stretch, day: string, n = 0): Period {
  if (by === "week") {
    const from = addDays(day, -weekday(day) + n * 7);
    return { by, from, to: addDays(from, 6) };
  }
  const long = MONTHS[by];
  const into = (Number(day.slice(5, 7)) - 1) % long;
  const from = monthStart(day, n * long - into);
  return { by, from, to: addDays(monthStart(from, long), -1) };
}

/** "Dec 2026", "Oct to Dec 2026", "2026", or "21 Dec 2026 to 27 Dec 2026". */
export function periodLabel({ by, from, to }: Period): string {
  if (by === "year") return from.slice(0, 4);
  if (by === "month") return monthLabel(monthOf(from));
  if (by === "quarter") return `${monthLabel(monthOf(from)).split(" ")[0]} to ${monthLabel(monthOf(to))}`;
  return `${fullDay(from)} to ${fullDay(to)}`;
}

/** What a payment counts as; undefined when nobody has sorted it yet. */
export type Kind = "expense" | "income" | "transfer" | "giving" | undefined;

/** A payment in the person's own currency. Money out is negative. */
export type Payment = {
  id: string;
  day: string;
  amount: number;
  merchant: string;
  categoryId: string | null;
  kind: Kind;
  /** The part of a split payment that friends owe. */
  friends?: boolean;
};

export type Slice = { from: string; to: string; spent: number; /** The part of it that was regular bills. */ bills: number };
export type CategorySum = { id: string | null; spent: number; /** Null when there's nothing to compare with. */ before: number | null };
export type PlaceSum = { merchant: string; spent: number; count: number };

export type Insights = {
  spent: number;
  /** Spent in the stretch before, up to the same day of it. Null when the records don't go back that far. */
  before: number | null;
  into: number;
  given: number;
  /** The part of `spent` that was regular bills. */
  bills: number;
  /** Money in and what became of it, or null when nothing moved. */
  flow: Flow | null;
  /** Days of the period that have been. */
  days: number;
  slices: Slice[];
  categories: CategorySum[];
  /** The category that moved the total the most, in the direction it moved. */
  driver: { id: string | null; change: number } | null;
  places: PlaceSum[];
  largest: Payment[];
  /** A usual Monday to Sunday, or null when there are too few of each to say. */
  weekdays: number[] | null;
};

const MOST = 5;
/** Fewer of each weekday than this and one odd day would decide it. */
const ENOUGH_WEEKS = 3;

/** What one payment adds to spending: a refund lowers it, and money in that nobody sorted isn't spending. */
const spending = (p: Payment) =>
  p.kind === "expense" ? -p.amount : p.kind === undefined ? Math.max(0, -p.amount) : 0;

/** Each category on the side it ended up on. What nobody sorted is on both. */
function flowIn(payments: Payment[]): Flow | null {
  const net = new Map<string, { amount: number; kind: Kind }>();
  const loose = { in: 0, out: 0 };
  for (const p of payments) {
    if (p.kind === "transfer") continue;
    if (p.categoryId === null || p.kind === undefined) loose[p.amount > 0 ? "in" : "out"] += Math.abs(p.amount);
    else net.set(p.categoryId, { kind: p.kind, amount: (net.get(p.categoryId)?.amount ?? 0) + p.amount });
  }
  const all = [...net].map(([id, n]) => ({ id: id as string | null, amount: n.amount, refund: n.kind !== "income" }));
  all.push({ id: null, amount: loose.in, refund: false }, { id: null, amount: -loose.out, refund: false });
  return flowOf(
    all.filter((s) => s.amount > 0),
    all.filter((s) => s.amount < 0).map((s) => ({ id: s.id, amount: -s.amount })),
  );
}

const sum = (numbers: number[]) => numbers.reduce((a, b) => a + b, 0);
const between = (byDay: Map<string, number>, { from, to }: { from: string; to: string }) =>
  sum([...byDay].filter(([day]) => day >= from && day <= to).map(([, n]) => n));

export function median(numbers: number[]): number {
  const sorted = [...numbers].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** The days of a week or month, the weeks of a quarter, the months of a year. None in the future. */
function slicesOf(period: Period, end: string): { from: string; to: string }[] {
  const slices: { from: string; to: string }[] = [];
  for (let from = period.from; from <= end; from = addDays(slices.at(-1)!.to, 1)) {
    const to =
      period.by === "year"
        ? addDays(monthStart(from, 1), -1)
        : period.by === "quarter"
          ? addDays(from, 6 - weekday(from))
          : from;
    slices.push({ from, to: to < end ? to : end });
  }
  return slices;
}

/**
 * `payments` cover the period and the one before it. `since` is the first day
 * anything is known about, so a first month isn't compared with an empty one.
 */
export function insightsFor(period: Period, payments: Payment[], today: string, since: string | null, isBill: (p: Payment) => boolean = () => false): Insights {
  const end = period.to < today ? period.to : today;
  const days = Math.max(0, daysBetween(period.from, end) + 1);
  const prior = periodOf(period.by, period.from, -1);
  // Half a month against half a month. Months differ in length, so stop at the end.
  const sameDay = addDays(prior.from, days - 1);
  const priorEnd = end === period.to || sameDay > prior.to ? prior.to : sameDay;
  const comparable = since !== null && since <= prior.from;

  const now = payments.filter((p) => p.day >= period.from && p.day <= end);
  const then = comparable ? payments.filter((p) => p.day >= prior.from && p.day <= priorEnd) : [];

  const byDay = new Map<string, number>();
  const billsByDay = new Map<string, number>();
  const byCategory = new Map<string | null, { now: number; then: number }>();
  const byPlace = new Map<string, PlaceSum>();
  for (const p of now) {
    const spent = spending(p);
    if (!spent) continue;
    byDay.set(p.day, (byDay.get(p.day) ?? 0) + spent);
    if (isBill(p)) billsByDay.set(p.day, (billsByDay.get(p.day) ?? 0) + spent);
    const category = byCategory.get(p.categoryId) ?? { now: 0, then: 0 };
    byCategory.set(p.categoryId, { ...category, now: category.now + spent });
    // By place, only the person's own share.
    if (p.friends) continue;
    const place = byPlace.get(p.merchant) ?? { merchant: p.merchant, spent: 0, count: 0 };
    byPlace.set(p.merchant, { ...place, spent: place.spent + spent, count: place.count + (spent > 0 ? 1 : 0) });
  }
  for (const p of then) {
    const spent = spending(p);
    if (!spent) continue;
    const category = byCategory.get(p.categoryId) ?? { now: 0, then: 0 };
    byCategory.set(p.categoryId, { ...category, then: category.then + spent });
  }

  const spent = sum(now.map(spending));
  const before = comparable ? sum(then.map(spending)) : null;
  const moved = before === null ? 0 : spent - before;
  const driver = [...byCategory]
    .map(([id, c]) => ({ id, change: c.now - c.then }))
    .filter((c) => c.change * moved > 0)
    .sort((a, b) => Math.abs(b.change) - Math.abs(a.change))[0];

  const each = Array.from({ length: days }, (_, i) => addDays(period.from, i));
  const usual = Array.from({ length: 7 }, (_, d) => each.filter((day) => weekday(day) === d).map((day) => byDay.get(day) ?? 0));
  const weekdays = usual.every((w) => w.length >= ENOUGH_WEEKS) ? usual.map((w) => Math.max(0, median(w))) : null;

  return {
    spent,
    before,
    into: sum(now.map((p) => (p.kind === "income" ? p.amount : p.kind === undefined ? Math.max(0, p.amount) : 0))),
    given: sum(now.map((p) => (p.kind === "giving" ? -p.amount : 0))),
    bills: sum([...billsByDay.values()]),
    flow: flowIn(now),
    // Days before the first payment on record aren't days without spending.
    days: since && since > period.from ? Math.max(0, daysBetween(since, end) + 1) : days,
    slices: slicesOf(period, end).map((s) => ({
      ...s,
      spent: between(byDay, s),
      bills: between(billsByDay, s),
    })),
    categories: [...byCategory]
      .filter(([, c]) => c.now > 0)
      .map(([id, c]) => ({ id, spent: c.now, before: comparable ? c.then : null }))
      .sort((a, b) => b.spent - a.spent),
    driver: driver ?? null,
    places: [...byPlace.values()]
      .filter((p) => p.spent > 0)
      .sort((a, b) => b.spent - a.spent || a.merchant.localeCompare(b.merchant))
      .slice(0, MOST),
    largest: now
      .filter((p) => !p.friends && spending(p) > 0)
      .sort((a, b) => a.amount - b.amount || b.day.localeCompare(a.day))
      .slice(0, MOST),
    weekdays: weekdays?.some((n) => n > 0) ? weekdays : null,
  };
}
