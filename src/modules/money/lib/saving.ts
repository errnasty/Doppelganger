import { monthOf } from "@/lib/days";
import { roundUp, usualOf } from "@/modules/money/lib/baseline";
import { monthly, type Bill } from "@/modules/money/lib/bills";
import { median, type Payment } from "@/modules/money/lib/insights";

// What someone keeps each month, and where they could keep more. It goes by
// months they have already lived through, not by what others spend, and it
// only suggests. No database in here.

/** Fewer full months than this and a good one could be luck. */
export const ENOUGH_MONTHS = 3;
/** A gap smaller than this share of the category is just how months differ. */
const WORTH_IT = 0.1;
/** Nor is it worth a line when it's less than this share of all spending. */
const NOTICEABLE = 0.01;
/** Somewhere paid this often a month is a habit, and going once less a week is something to try. */
const HABIT = 4;
const PLACES = 3;
/** A bill that's a bigger part of the month than this is the rent or a loan, not something to cancel. */
const BIG_BILL = 0.1;
const WEEKS_A_MONTH = 52 / 12;

export type Place = {
  merchant: string;
  /** Times a month. */
  times: number;
  each: number;
  /** What going once less a week keeps in a month; null for somewhere not gone to weekly. */
  onceLess: number | null;
};
export type Cut = {
  id: string;
  name: string;
  /** What a usual month costs, bills included. */
  usual: number;
  /** A round budget close to their own better months. */
  target: number;
  saves: number;
  /** The better months: which, and what they came to. */
  best: { months: string[]; spent: number };
  places: Place[];
  /** What it gets every month now, if anything. */
  budget: number | null;
  /** That is already this low. */
  set: boolean;
};
export type Dropped = Pick<Bill, "merchant" | "every" | "amount" | "was"> & { aMonth: number };

const sum = (numbers: number[]) => numbers.reduce((a, b) => a + b, 0);
const mean = (numbers: number[]) => sum(numbers) / numbers.length;
const spentIn = (p: Payment) => (p.kind === "expense" ? -p.amount : p.kind === undefined ? Math.max(0, -p.amount) : 0);

export function waysToSave({
  months,
  payments,
  categories,
  bills,
  isBill,
}: {
  /** The full months gone by, oldest first. */
  months: string[];
  payments: Payment[];
  /** The kinds of spending someone can do something about. */
  categories: { id: string; name: string; budget: number | null }[];
  bills: Bill[];
  isBill: (p: Payment) => boolean;
}) {
  const inMonths = payments.filter((p) => months.includes(monthOf(p.day)));
  const each = (of: (p: Payment) => number, from = inMonths) => {
    const sums = new Map(months.map((m) => [m, 0]));
    for (const p of from) sums.set(monthOf(p.day), sums.get(monthOf(p.day))! + of(p));
    return [...sums.values()];
  };
  const spending = months.length ? median(each(spentIn)) : 0;

  const cuts = months.length < ENOUGH_MONTHS ? [] : categories.flatMap((c) => cutIn(c, inMonths.filter((p) => p.categoryId === c.id)) ?? []);

  function cutIn(c: (typeof categories)[number], own: Payment[]): Cut | null {
    const byHand = own.filter((p) => !isBill(p));
    const [all, chosen] = [each(spentIn, own), each(spentIn, byHand)];
    // Something bought now and then has no better month, only one without it.
    const real = chosen.flatMap((n, i) => (n > 0 ? [i] : []));
    const usual = usualOf(all);
    if (!usual || usual.occasional || real.length < ENOUGH_MONTHS) return null;
    const best = real.sort((a, b) => chosen[a] - chosen[b]).slice(0, Math.floor(real.length / ENOUGH_MONTHS)).sort((a, b) => a - b);
    const middle = median(real.map((i) => chosen[i]));
    const target = roundUp(Math.max(0, usual.amount - (middle - mean(best.map((i) => chosen[i])))));
    const saves = usual.amount - target;
    if (saves < WORTH_IT * middle || saves < NOTICEABLE * spending || saves <= 0) return null;
    return {
      id: c.id,
      name: c.name,
      usual: usual.amount,
      target,
      saves,
      best: { months: best.map((i) => months[i]), spent: mean(best.map((i) => all[i])) },
      places: placesIn(byHand, months.length),
      budget: c.budget,
      set: c.budget !== null && c.budget <= target,
    };
  }

  const into = each((p) => (p.kind === "income" ? p.amount : p.kind === undefined ? Math.max(0, p.amount) : 0));
  const out = each((p) => spentIn(p) + (p.kind === "giving" ? -p.amount : 0));
  return {
    // Without a salary on record, everything would look spent.
    kept: months.length && into.filter((n) => n > 0).length * 2 > months.length ? months.map((month, i) => ({ month, amount: into[i] - out[i] })) : null,
    cuts: cuts.sort((a, b) => b.saves - a.saves),
    bills: bills
      .filter((b) => !b.varies && (!spending || monthly(b) <= BIG_BILL * spending))
      .map(({ merchant, every, amount, was }): Dropped => ({ merchant, every, amount, was, aMonth: monthly({ every, amount }) }))
      .sort((a, b) => b.aMonth - a.aMonth),
  };
}

/** Where most of it went, with how often and how much. */
function placesIn(payments: Payment[], months: number): Place[] {
  const places = new Map<string, { merchant: string; spent: number; count: number }>();
  for (const p of payments) {
    const spent = spentIn(p);
    if (spent <= 0) continue;
    const key = p.merchant.trim().toLowerCase();
    const place = places.get(key) ?? { merchant: p.merchant, spent: 0, count: 0 };
    places.set(key, { ...place, spent: place.spent + spent, count: place.count + 1 });
  }
  return [...places.values()]
    .sort((a, b) => b.spent - a.spent || a.merchant.localeCompare(b.merchant))
    .slice(0, PLACES)
    .map(({ merchant, spent, count }) => {
      const [times, each] = [count / months, spent / count];
      return { merchant, times, each, onceLess: times >= HABIT ? each * WEEKS_A_MONTH : null };
    });
}
