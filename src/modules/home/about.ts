import "server-only";
import type { AboutSection } from "@/lib/about/areas";
import { addDays, daysBetween, fullDay, monthStart } from "@/lib/days";
import { todayFor } from "@/lib/profile/timezone";
import { duration } from "@/modules/home/format";
import { progress, rankOf } from "@/modules/home/lib/levels";
import { daysToGo, PACE_DAYS, roughly } from "@/modules/home/lib/pace";
import { topAdults } from "@/modules/home/lib/world/ranks";
import { labelOf, missing, PARTS } from "@/modules/home/lib/world/words";
import { loadRank, type StatId } from "@/modules/home/queries";
import * as store from "@/modules/home/store";

const HISTORY_DAYS = 90;

/** The numbers out of 100 and where they stand, each with what it is made of. What someone is compared by stays out of it. */
export async function aboutPoints(userId: string, ids: StatId[]): Promise<AboutSection[]> {
  const [{ rank }, before] = await Promise.all([loadRank(userId), todayFor(userId).then((today) => store.snapshotAt(userId, addDays(today, -HISTORY_DAYS)))]);
  if (!rank) return [];
  const was = before && { strength: before.strength, stamina: before.stamina, mind: before.knowledge };
  const lines = rank.parts
    .filter((p) => ids.includes(p.id === "mind" ? "knowledge" : p.id))
    .map((p) => {
      const { name } = PARTS[p.id];
      if (p.points === null) return `- ${name}: no number yet. ${missing(p.id, rank.body).text}`;
      const made = p.measures.filter((m) => m.counts).map((m) => `${labelOf(m.id)} ${m.points}`);
      return [
        `- ${name}${p.id === "mind" ? " (how steadily they read and study, not intelligence)" : ""}: ${p.points} of 100`,
        `${topAdults(p.share!).toLowerCase()} (${p.rank!.name})`,
        ...(was?.[p.id] != null ? [`${was[p.id]} of 100 ${HISTORY_DAYS} days ago`] : []),
        `from ${made.join(", ")}`,
      ].join("; ");
    });
  return lines.length ? [{ title: "Numbers out of 100, where the middle adult has 50", lines }] : [];
}

/** The rank over all three. */
async function aboutRank(userId: string): Promise<AboutSection[]> {
  const { rank } = await loadRank(userId);
  return rank?.rank ? [{ title: "World rank, estimated from published studies of adults", lines: [`- Overall: ${rank.rank.name}, ${topAdults(rank.share!).toLowerCase()}`] }] : [];
}

/** Skills, the hours behind them and the check-in, as sentences. */
export async function aboutSkills(userId: string): Promise<AboutSection[]> {
  const today = await todayFor(userId);
  const [ranked, skills, practice, week, weekBefore, months, levels, confirmed] = await Promise.all([
    aboutRank(userId),
    store.listSkills(userId),
    store.practiceSince(userId, addDays(today, 1 - PACE_DAYS)),
    store.minutesBetween(userId, addDays(today, -6), today),
    store.minutesBetween(userId, addDays(today, -13), addDays(today, -7)),
    store.minutesByMonth(userId, monthStart(today, -11)),
    store.levelsBetween(userId, addDays(today, -90), today),
    store.isConfirmed(userId, today),
  ]);
  if (!skills.length) return [{ title: "Skills", lines: ["No skills set up yet. They are added on Home."] }, ...ranked];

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
    ...ranked,
  ];
}
