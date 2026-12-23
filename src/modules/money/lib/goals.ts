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
