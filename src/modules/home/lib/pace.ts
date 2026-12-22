import { daysBetween } from "@/lib/days";

/** How far back a skill's recent pace looks. */
export const PACE_DAYS = 28;
/** A newer skill is judged on the days since it started, but on a week at least. */
const LEAST_DAYS = 7;

/** Days to put in `left` more minutes at the recent pace. Null when there is no recent pace. */
export function daysToGo(left: number, recentMinutes: number, firstDay: string, today: string): number | null {
  if (recentMinutes <= 0) return null;
  const days = Math.min(PACE_DAYS, Math.max(LEAST_DAYS, daysBetween(firstDay, today) + 1));
  return Math.ceil(left / (recentMinutes / days));
}

const about = (n: number, unit: string) => `about ${n} ${unit}${n === 1 ? "" : "s"}`;

/** 5 → "about 5 days", 30 → "about 4 weeks" */
export function roughly(days: number): string {
  if (days < 14) return about(days, "day");
  if (days < 60) return about(Math.round(days / 7), "week");
  if (days < 365) return about(Math.round(days / 30), "month");
  return days < 550 ? "about a year" : days > 365 * 10 ? "over 10 years" : about(Math.round(days / 365), "year");
}
