import "server-only";
import { fullDay } from "@/lib/days";
import { named, type FoundHit } from "@/lib/search/hit";
import { vitals, vitalsConfigured } from "@/lib/vitals/client";
import { activityLogSchema, workoutsSchema } from "@/lib/vitals/types";

/** Activities and exercises by name, among the latest of each. Doesn't wait for a server that's asleep. */
export async function searchBody(typed: string): Promise<FoundHit[]> {
  if (!vitalsConfigured()) return [];
  const [log, gym] = await Promise.all([
    vitals("/activities/log?limit=50", { schema: activityLogSchema, patient: false }),
    vitals("/gym/workouts?limit=20", { schema: workoutsSchema, patient: false }),
  ]);
  // An exercise opens the last session it was in, newest first.
  const lifts = new Map(gym.workouts.flatMap((w) => w.sets.map((s) => [s.label, w] as const)).reverse());
  return [
    ...named([...lifts], typed, ([label]) => label).map(([label, w]) => ({
      id: `lift:${label}`,
      tab: "body" as const,
      title: label,
      note: `Last done ${fullDay(w.date)}`,
      href: `/body/gym/${w.id}`,
    })),
    ...named(log.activities, typed, (a) => a.name).map((a) => ({
      id: `activity:${a.id}`,
      tab: "body" as const,
      title: a.name,
      note: [fullDay(a.date), a.distance ?? a.duration].join(", "),
      href: `/body/activities/${a.id}`,
    })),
  ];
}
