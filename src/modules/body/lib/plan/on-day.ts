import "server-only";
import type { TrainingPlan } from "@/lib/vitals/types";
import { kindOf } from "@/modules/body/lib/activity-kind";
import type { Session } from "./schema";
import { getGoals, isWaiting, sessionOn } from "./store";
import { lasting } from "./words";

export type OnDay = { name: string; size: string | null };
type Theirs = TrainingPlan["workouts"];

/** Whether an activity was this session. Anything but a run will do for one at home. */
const was = (type: string, kind: Session["kind"]) => (kind === "run" ? kindOf(type) === "run" : kind === "gym" ? kindOf(type) === "lift" : kindOf(type) !== "run");

/**
 * What a day still asks for: Garmin's workout and the plan's own session, as
 * one. `did` are the kinds of activity done that day, asked for only when there
 * is something they could be.
 */
export async function plannedOn(userId: string, day: string, garmin: Theirs, did: () => Promise<string[]>): Promise<OnDay | null> {
  const [own, { sent }] = await Promise.all([sessionOn(userId, day), getGoals(userId)]);
  const theirs = garmin.filter((w) => w.date === day && !w.rest && !w.activity_id && !(w.workout_id && sent.includes(w.workout_id)));
  const left = own && !(await did()).some((type) => was(type, own.kind)) ? own : null;
  const all = [...theirs.map((w) => ({ name: w.name ?? "a workout", size: w.distance ?? w.duration })), ...(left ? [{ name: left.title, size: lasting(left.minutes) }] : [])];
  if (all.length < 2) return all[0] ?? null;
  return { name: all.map((w) => w.name).join(" and "), size: null };
}

export { isWaiting as planIsWaiting };
