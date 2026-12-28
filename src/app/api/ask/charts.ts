import "server-only";
import { addDays, monthOf } from "@/lib/days";
import { trendsSchema } from "@/lib/vitals/types";
import { vitals, vitalsConfigured } from "@/lib/vitals/client";
import { duration } from "@/modules/home/format";
import * as home from "@/modules/home/store";
import { getMindWeek } from "@/modules/mind";
import { CHARTS, type AnswerChart, type ChartId } from "@/modules/mind/lib/ai/ask/charts";
import { getTimezone } from "@/lib/profile/timezone";
import { money, monthLabel } from "@/modules/money/format";
import { loadTotals } from "@/modules/money/store";

const WEEKS = 8;
const BODY_DAYS = 90;
const TREND: Partial<Record<ChartId, string>> = { resting_heart_rate: "resting_hr" };

const short = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
type Bar = AnswerChart["points"][number];
/** Values by week, the last one ending today. */
const byWeek = (today: string, values: number[], label: (n: number) => string): Bar[] =>
  values.map((value, i) => {
    const day = addDays(today, -7 * (values.length - 1 - i) - 6);
    return { day, value, name: i === values.length - 1 ? "Last 7 days" : `Week from ${short(day)}`, tick: short(day), label: label(value) };
  });

/** The figures behind one chart, or null when there is too little to draw. `of` names a skill or a budget category. */
export async function loadChart(userId: string, today: string, chart: ChartId, of?: string): Promise<Omit<AnswerChart, "id"> | null> {
  const built = await build(userId, today, chart, of?.trim().toLowerCase());
  return built && built.points.filter((p) => p.value > 0).length > 1 ? { ...built, area: CHARTS[chart] } : null;
}

async function build(userId: string, today: string, chart: ChartId, of?: string): Promise<Omit<AnswerChart, "id" | "area"> | null> {
  switch (CHARTS[chart]) {
    case "body": {
      if (!vitalsConfigured()) return null;
      const { training, trends } = await vitals(`/trends?days=${BODY_DAYS}`, { schema: trendsSchema });
      if (chart === "training") {
        if (!training) return null;
        const points = training.weeks.map((w) => ({
          day: w.start,
          value: w.kinds.reduce((sum, k) => sum + k.hours, 0),
          name: `Week from ${short(w.start)}`,
          tick: short(w.start),
          label: w.total,
        }));
        return { title: "Training by week", bars: true, points };
      }
      const trend = trends.find((t) => t.key === (TREND[chart] ?? chart));
      if (!trend) return null;
      const points = trend.points.map((p) => ({ day: p.date, value: p.value, name: short(p.date), tick: short(p.date), label: p.text }));
      return { title: `${trend.label}, last 3 months`, bars: false, points };
    }
    case "skills": {
      const skill = of ? (await home.listSkills(userId)).find((s) => s.name.toLowerCase() === of) : undefined;
      if (of && !skill) return null;
      const weeks = await home.minutesByWeek(userId, today, WEEKS, skill?.id);
      return { title: `${skill?.name ?? "Practice"} by week`, bars: true, points: byWeek(today, weeks, duration) };
    }
    case "study": {
      const timezone = await getTimezone(userId);
      const weeks = await Promise.all(Array.from({ length: WEEKS }, (_, i) => getMindWeek(userId, addDays(today, -7 * (WEEKS - 1 - i)), timezone)));
      return chart === "reading"
        ? { title: "Reading by week", bars: true, points: byWeek(today, weeks.map((w) => w.readingMinutes), duration) }
        : { title: "Flashcards reviewed by week", bars: true, points: byWeek(today, weeks.map((w) => w.cardsReviewed), (n) => `${n} ${n === 1 ? "card" : "cards"}`) };
    }
    case "money": {
      const { months, byCategory, currency } = await loadTotals(userId, today);
      const category = of ? byCategory.find((c) => c.name.toLowerCase() === of)?.name : undefined;
      if (of && !category) return null;
      const points = months.map((m) => {
        const value = chart === "income" ? m.into : category ? (byCategory.find((c) => c.month === m.month && c.name === category)?.spent ?? 0) : m.out;
        const name = monthLabel(m.month);
        return { day: `${m.month}-01`, value: Math.max(0, value), name: m.month === monthOf(today) ? `${name} so far` : name, tick: name, label: money(value, currency, true) };
      });
      return { title: `${chart === "income" ? "Money in" : (category ?? "Spending")} by month`, bars: true, points };
    }
  }
}
