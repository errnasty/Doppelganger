import { addDays } from "@/lib/days";

/** A known balance at the end of `day`, whoever set it. */
export type Anchor = { day: string; balance: number };
/** Everything that moved on one day, added up. */
export type DayFlow = { day: string; amount: number };

const cents = (n: number) => Math.round(n * 100) / 100;

/**
 * The balance at the end of each day from `from` to `to`.
 *
 * Forward from the latest known balance by adding what moved since; before the
 * first known balance, backward by taking it off. With none, from zero.
 */
export function dailyBalances(anchors: Anchor[], flows: DayFlow[], from: string, to: string): Anchor[] {
  const known = new Map(anchors.map((a) => [a.day, a.balance]));
  const moved = new Map<string, number>();
  for (const f of flows) moved.set(f.day, (moved.get(f.day) ?? 0) + f.amount);

  const first = anchors.reduce<Anchor | null>((min, a) => (!min || a.day < min.day ? a : min), null);
  const start = [from, first?.day ?? from, ...moved.keys()].reduce((a, b) => (a < b ? a : b));
  // The balance on the eve of `start`, wound back from the first known one.
  let balance = first ? first.balance : 0;
  if (first) for (const [day, amount] of moved) if (day <= first.day) balance -= amount;

  const out: Anchor[] = [];
  for (let day = start; day <= to; day = addDays(day, 1)) {
    balance = known.get(day) ?? balance + (moved.get(day) ?? 0);
    if (day >= from) out.push({ day, balance: cents(balance) });
  }
  return out;
}
