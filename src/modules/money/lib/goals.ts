import { daysBetween } from "@/lib/days";

/** What a savings goal still asks for. */
export type Pace = {
  /** 0 to 100, and never 100 until it's all there. */
  percent: number;
  left: number;
  /** To put aside each month from now until it's due, or null without a day to aim for. */
  aMonth: number | null;
  /** Its day has passed with something still missing. */
  late: boolean;
};

type Sharing = { accountId: string | null; target: number; saved: number; due: string | null };

/**
 * What each goal has. Goals that follow the same account share what's in it, so
 * no money counts twice: the one due first is filled first, then the next, and
 * the last keeps whatever is over.
 */
export function shareOut<G extends Sharing>(goals: G[], held: (accountId: string) => number): G[] {
  const saved = new Map<G, number>();
  for (const [accountId, sharing] of Map.groupBy(goals, (g) => g.accountId)) {
    if (!accountId) continue;
    let left = Math.max(0, held(accountId));
    const inTurn = [...sharing].sort((a, b) => ((a.due ?? "9999") < (b.due ?? "9999") ? -1 : (a.due ?? "9999") > (b.due ?? "9999") ? 1 : 0));
    inTurn.forEach((g, i) => {
      const part = i === inTurn.length - 1 ? left : Math.min(left, g.target);
      saved.set(g, part);
      left = Math.round((left - part) * 100) / 100;
    });
  }
  return goals.map((g) => (saved.has(g) ? { ...g, saved: saved.get(g)! } : g));
}

const DAYS_A_MONTH = 365.25 / 12;

export function paceOf({ target, saved, due }: { target: number; saved: number; due: string | null }, today: string): Pace {
  const left = Math.max(0, target - saved);
  const days = due === null ? null : daysBetween(today, due);
  return {
    percent: left ? Math.min(99, Math.floor((Math.max(0, saved) / target) * 100)) : 100,
    left,
    // Less than a month to go is one last month, not a fraction of one.
    aMonth: left && days !== null && days >= 0 ? left / Math.max(1, days / DAYS_A_MONTH) : null,
    late: left > 0 && days !== null && days < 0,
  };
}
