import "server-only";
import type { AboutSection } from "@/lib/about/areas";
import { addDays, daysBetween, fullDay, monthStart } from "@/lib/days";
import { todayFor } from "@/lib/profile/timezone";
import { duration } from "@/modules/home/format";
import { progress, rankOf } from "@/modules/home/lib/levels";
import { daysToGo, PACE_DAYS, roughly } from "@/modules/home/lib/pace";
import * as store from "@/modules/home/store";

/** Skills, the hours behind them and the check-in, as sentences. */
export async function aboutSkills(userId: string): Promise<AboutSection[]> {
  const today = await todayFor(userId);
  const [skills, practice, week, weekBefore, months, levels, confirmed] = await Promise.all([
    store.listSkills(userId),
    store.practiceSince(userId, addDays(today, 1 - PACE_DAYS)),
    store.minutesBetween(userId, addDays(today, -6), today),
    store.minutesBetween(userId, addDays(today, -13), addDays(today, -7)),
    store.minutesByMonth(userId, monthStart(today, -11)),
    store.levelsBetween(userId, addDays(today, -90), today),
    store.isConfirmed(userId, today),
  ]);
  if (!skills.length) return [{ title: "Skills", lines: ["No skills set up yet. They are added on Home."] }];

  const lines = skills.map((s) => {
    const { level, left } = progress(s.minutes);
    const done = practice.get(s.id);
    const days = done && left ? daysToGo(left, done.minutes, done.first, today) : null;
    const byMonth = months.filter((m) => m.skillId === s.id).map((m) => `${m.month} ${duration(m.minutes)}`);
    return [
      `- ${s.name}: level ${level} (${rankOf(level)}), ${duration(s.minutes)} in total`,
      `last 7 days ${duration(week.get(s.id) ?? 0)}, the 7 before ${duration(weekBefore.get(s.id) ?? 0)}`,
      done ? `last practised ${fullDay(done.last)} (${daysBetween(done.last, today)} days ago)` : "never practised yet",
      left ? `${duration(left)} to level ${level + 1}${days ? `, ${roughly(days)} at the pace of the last 4 weeks` : ""}` : "the highest level",
      ...(byMonth.length ? [`by month: ${byMonth.join(", ")}`] : []),
    ].join("; ");
  });
  return [
    { title: "Skills, by hours practised (a level is the square root of the hours, up to 100)", lines },
    ...(levels.length
      ? [{ title: "Levels reached in the last 90 days", lines: levels.map((l) => `- ${l.name} level ${l.level} on ${fullDay(l.day)}`) }]
      : []),
    { title: "Today's check-in", lines: [confirmed ? "Done." : "Not done yet."] },
  ];
}
