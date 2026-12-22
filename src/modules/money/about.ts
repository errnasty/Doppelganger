import "server-only";
import type { AboutSection } from "@/lib/about/areas";
import { fullDay, monthOf } from "@/lib/days";
import { todayFor } from "@/lib/profile/timezone";
import { money, monthLabel, percent } from "@/modules/money/format";
import { loadDailyMoney, loadInvestments, loadOverview, loadTotals } from "@/modules/money/store";

/**
 * Money for an AI to read: monthly totals, budgets and percentages, and nothing
 * else. Never a single payment, a merchant, an account's name or balance, or what
 * is held. Only totals are asked for by name here, so a new column elsewhere
 * can't slip in. store.dbtest.ts checks the wording for all of these.
 */
export async function aboutMoney(userId: string): Promise<AboutSection[]> {
  const today = await todayFor(userId);
  const [totals, overview, daily, month, year] = await Promise.all([
    loadTotals(userId, today),
    loadOverview(userId, today, 90),
    loadDailyMoney(userId, today),
    loadInvestments(userId, today, 30),
    loadInvestments(userId, today, 365),
  ]);
  const { currency } = totals;
  const whole = (n: number) => money(n, currency, true);
  const gave = (n: number) => (n ? `, given as tithes and the like (not in "out") ${whole(n)}` : "");
  const known = totals.months.filter((m) => m.into || m.out || m.given);

  const now = totals.months.at(-1)!;
  const { left } = daily.spending;
  const thisMonth = [
    `Money in ${whole(now.into)}, money out ${whole(now.out)}${gave(now.given)}`,
    ...totals.budgets.map(
      (b) => `- ${b.name}: ${whole(b.spent)} of a ${whole(b.limit)} budget (${Math.round((b.spent / b.limit) * 100)}%)`,
    ),
    ...(left === null ? [] : [left < 0 ? `Over today's share of the budgets by ${whole(-left)}` : `Left to spend today within the budgets: ${whole(left)}`]),
  ];
  const byMonth = [...known].reverse().map((m) => {
    const saved = m.into > 0 ? `, ${Math.round(((m.into - m.out - m.given) / m.into) * 100)}% of income kept` : "";
    const parts = totals.byCategory.filter((c) => c.month === m.month && c.spent > 0).map((c) => `${c.name} ${whole(c.spent)}`);
    const sofar = m.month === monthOf(today) ? " so far" : "";
    return `- ${monthLabel(m.month)}${sofar}: in ${whole(m.into)}, out ${whole(m.out)}${gave(m.given)}${saved}${parts.length ? `. Spent on: ${parts.join(", ")}` : ""}`;
  });

  const lastDay = daily.investments.days.at(-1);
  const investments = [
    ...(lastDay?.share != null ? [`- ${fullDay(lastDay.day)}, the last day reported: ${percent(lastDay.share)}`] : []),
    ...[month, year].flatMap((i) => {
      const result = shareOf(i);
      return result === null ? [] : [`- Since ${fullDay(i.history[0].date)}: ${percent(result)}`];
    }),
  ].filter((line, i, all) => all.indexOf(line) === i);
  const [first, last] = [overview.netWorth[0], overview.netWorth.at(-1)];
  const worth = first && last && first.value > 0 && first.date !== last.date
    ? [`- Net worth since ${fullDay(first.date)}: ${percent(last.value / first.value - 1)}`]
    : [];

  return [
    {
      title: "What is and isn't here",
      lines: [
        "Monthly totals, budgets and percentages only. Single payments, shops, account names, balances and holdings are kept from you on purpose; they are on the Money tab.",
      ],
    },
    ...(known.length ? [{ title: `This month so far, in ${currency}`, lines: thisMonth }] : []),
    ...(byMonth.length ? [{ title: "By month", lines: byMonth }] : [{ title: "By month", lines: ["No money in or out recorded in the last 6 months."] }]),
    ...(investments.length ? [{ title: "Investments: gain or loss as a share of what was there and what was added", lines: investments }] : []),
    ...(worth.length ? [{ title: "Change in net worth", lines: worth }] : []),
  ];
}

/** Gain over the period against the starting value and anything added since. */
function shareOf(i: { history: { value: number }[]; added: number; gain: number }): number | null {
  const base = (i.history[0]?.value ?? 0) + Math.max(0, i.added);
  return i.history.length > 1 && base > 0 ? i.gain / base : null;
}
