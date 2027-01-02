import "server-only";
import { addDays } from "@/lib/days";
import { getStudyHabit } from "@/modules/mind";
import * as store from "@/modules/home/store";
import type { Part, Person } from "./compare";
import { ageIn } from "./person";

/** How far back reading and studying count towards the rank and Knowledge. */
const HABIT_DAYS = 28;

/** Who to compare someone with on a day. Null until they say. */
export const personOn = ({ birthYear, sex }: Pick<store.Settings, "birthYear" | "sex">, day: string): Person | null =>
  birthYear && sex ? { age: ageIn(birthYear, day), sex } : null;

/** What reading and studying came to in the weeks up to `day`, in the app or logged on a skill. */
export const studyOn = async (userId: string, day: string, timezone: string) =>
  getStudyHabit(userId, { from: addDays(day, 1 - HABIT_DAYS), to: day, timezone, logged: await store.studyByDay(userId) });

/** The three numbers out of 100. */
export const valuesOf = (parts: Part[]): store.StatValues => {
  const points = (id: Part["id"]) => parts.find((p) => p.id === id)?.points ?? null;
  return { strength: points("strength"), stamina: points("stamina"), knowledge: points("mind") };
};
