import type { StudyTime } from "@/modules/mind";
import { isKind } from "./activities";

export const DAILY_CAP = 480;

export type Sources = { activities: string[]; tagIds: string[] };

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
