import type { StudyTime } from "@/modules/mind";
import { isKind } from "./activities";

export const DAILY_CAP = 480;

export type Sources = { activities: string[]; tagIds: string[] };

/**
 * What a day's minutes come to over several skills. Skills that count the same
 * sport or tag got the same hour each, so of those only the longest counts.
 */
export function dayTotal(skills: { id: string; sources: Sources }[]): (minutes: Map<string, number>) => number {
  const groups: { keys: Set<string>; ids: string[] }[] = [];
  for (const s of skills) {
    const keys = [...s.sources.activities.map((a) => `sport:${a}`), ...s.sources.tagIds.map((t) => `tag:${t}`)];
    const shared = groups.filter((g) => keys.some((k) => g.keys.has(k)));
    for (const g of shared) groups.splice(groups.indexOf(g), 1);
    groups.push({ keys: new Set([...keys, ...shared.flatMap((g) => [...g.keys])]), ids: [s.id, ...shared.flatMap((g) => g.ids)] });
  }
  return (minutes) => groups.reduce((sum, g) => sum + Math.max(0, ...g.ids.map((id) => minutes.get(id) ?? 0)), 0);
}

/**
 * Minutes per day one skill earned. An item with two of the skill's tags, or an
 * activity matching two of its sports, still counts once.
 */
export function detect(
  sources: Sources,
  activities: { date: string; type: string; seconds: number }[],
  study: StudyTime[],
): Map<string, number> {
  const seconds = new Map<string, number>();
  const add = (day: string, s: number) => seconds.set(day, (seconds.get(day) ?? 0) + s);
  for (const a of activities) {
    if (sources.activities.some((id) => isKind(id, a.type))) add(a.date, a.seconds);
  }
  for (const s of study) {
    if (sources.tagIds.some((id) => s.tagIds.includes(id))) add(s.day, s.seconds);
  }
  return new Map([...seconds].map(([day, s]) => [day, Math.min(DAILY_CAP, Math.round(s / 60))]));
}
