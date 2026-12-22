import { daysBetween } from "@/lib/days";
import { money, percent, signed, type DailyMoney } from "@/modules/money";
import type { DailyBar } from "@/modules/home/components/daily-chart";

const read = (day: string, options: Intl.DateTimeFormatOptions) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { ...options, timeZone: "UTC" });
const weekday = (day: string) => read(day, { weekday: "long" });
/** "23 September" */
export const longDay = (day: string) => read(day, { day: "numeric", month: "long" });
const names = (day: string) => ({ day, name: `${weekday(day)} ${longDay(day)}`, tick: read(day, { weekday: "narrow" }) });

/** What went out each day, as a chart and its words. */
export function spendingBars({ currency, spending }: DailyMoney, today: string): DailyBar[] {
  const { left } = spending;
  return spending.days.map(({ day, spent }) => {
    const bar = { ...names(day), value: spent, amount: spent ? money(-spent, currency) : money(0, currency) };
    if (day !== today) return { ...bar, note: weekday(day) };
    if (left === null) return { ...bar, note: "Today" };
    return left >= 0
      ? { ...bar, note: `${money(left, currency)} to spare today`, privateNote: "Within today’s amount" }
      : { ...bar, note: `${money(-left, currency)} over for today`, privateNote: "Over today’s amount" };
  });
}

/** What the investments did at each day's close. */
export function gainBars({ currency, investments }: DailyMoney, today: string): DailyBar[] {
  return investments.days.map(({ day, change, share }) => {
    const close = daysBetween(day, today) < 7 ? `at ${weekday(day)}’s close` : `at the close on ${longDay(day)}`;
    return {
      ...names(day),
      value: change,
      amount: signed(change, currency),
      note: share === null ? close[0].toUpperCase() + close.slice(1) : `${percent(share)} ${close}`,
    };
  });
}
