// Calendar days as "YYYY-MM-DD" strings, with no time or timezone attached.

const at = (day: string) => Date.parse(`${day}T00:00:00Z`);
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export const isDay = (text: string) => /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(at(text)) && iso(at(text)) === text;
export const addDays = (day: string, n: number) => iso(at(day) + n * 86_400_000);
export const daysBetween = (from: string, to: string) => Math.round((at(to) - at(from)) / 86_400_000);

/** 0 for Monday to 6 for Sunday. */
export const weekdayOf = (day: string) => (new Date(at(day)).getUTCDay() + 6) % 7;
export const mondayOf = (day: string) => addDays(day, -weekdayOf(day));

/** The day it is in `timezone` at `now`. */
export function dayIn(timezone: string, now = new Date()): string {
  return now.toLocaleDateString("en-CA", { timeZone: timezone });
}

/** The hour it is in `timezone` at `now`, from 0 to 23. */
export function hourIn(timezone: string, now = new Date()): number {
  return Number(now.toLocaleTimeString("en-GB", { timeZone: timezone, hour: "2-digit", hourCycle: "h23" }).slice(0, 2));
}

export const monthOf = (day: string) => day.slice(0, 7);
/** First day of the month `n` months from the one `day` is in. */
export function monthStart(day: string, n = 0): string {
  const [y, m] = day.split("-").map(Number);
  return iso(Date.UTC(y, m - 1 + n, 1));
}

/** "Mon 22 Dec" */
export const dayLabel = (day: string) =>
  new Date(at(day)).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });

/** "22 Dec" */
export const shortDay = (day: string) =>
  new Date(at(day)).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

/** "22 Dec 2026" */
export const fullDay = (day: string) =>
  new Date(at(day)).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export function isTimezone(name: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: name });
    return true;
  } catch {
    return false;
  }
}
