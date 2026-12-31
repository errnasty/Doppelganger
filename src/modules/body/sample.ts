import "server-only";
import { addDays } from "@/lib/days";
import { db } from "@/lib/db";
import { trainingGoals, trainingSessions } from "./db/schema";
import { minutesOf, mondayOf, PLAN_DAYS } from "./lib/plan/rules";
import { restFor } from "./lib/plan/rest";
import type { Exercise, Session } from "./lib/plan/schema";

const lift = (category: string, exercise: string, label: string, part: Exercise["part"], sets: number, reps: number, weight_kg: number | null): Exercise => ({
  category,
  exercise,
  label,
  part,
  sets,
  reps,
  seconds: null,
  weight_kg,
  rest_s: restFor({ category, exercise, reps, weight_kg }),
});
const timed = (category: string, exercise: string, label: string, part: Exercise["part"], sets: number, seconds: number): Exercise => ({
  ...lift(category, exercise, label, part, sets, 0, null),
  reps: null,
  seconds,
});
const made = (kind: Session["kind"], title: string, exercises: Exercise[]): Session => ({ kind, title, exercises, minutes: minutesOf(kind, exercises) });

/** By weekday, from Monday: around the runs of the sample's Garmin plan. */
const WEEK: Record<number, Session> = {
  1: made("gym", "Push and legs", [
    lift("BENCH_PRESS", "BARBELL_BENCH_PRESS", "Bench press", "chest", 3, 6, 62.5),
    lift("SQUAT", "BARBELL_BACK_SQUAT", "Back squat", "legs", 3, 5, 85),
    lift("SHOULDER_PRESS", "OVERHEAD_BARBELL_PRESS", "Overhead press", "shoulders", 3, 6, 37.5),
    timed("SIT_UP", "SIT_UP", "Sit-up", "core", 2, 60),
  ]),
  4: made("gym", "Pull", [
    lift("DEADLIFT", "BARBELL_DEADLIFT", "Deadlift", "legs", 2, 5, 105),
    lift("ROW", "BARBELL_ROW", "Barbell row", "back", 3, 8, 52.5),
    timed("PLANK", "PLANK", "Plank", "core", 3, 60),
  ]),
  6: made("home", "IPPT practice", [timed("PUSH_UP", "PUSH_UP", "Push-up", "chest", 4, 45), timed("SIT_UP", "SIT_UP", "Sit-up", "core", 4, 45), timed("PLANK", "PLANK", "Plank", "core", 3, 60)]),
};

/** Two weeks of plan, and what it's for. */
export async function seedSample(userId: string, today: string) {
  const start = mondayOf(today);
  await db.insert(trainingGoals).values({
    userId,
    ipptTarget: 85,
    ipptDate: addDays(today, 68),
    ipptAge: 28,
    pushUps: 44,
    sitUps: 42,
    runS: 660,
    notes: "",
    days: [0, 1, 2, 3, 4, 5, 6],
    longestMinutes: 75,
    equipment: "Pull-up bar",
    savedAt: new Date(),
  });
  await db.insert(trainingSessions).values(
    Array.from({ length: PLAN_DAYS }, (_, i) => i).flatMap((i) => (WEEK[i % 7] ? [{ userId, day: addDays(start, i), ...WEEK[i % 7] }] : [])),
  );
}
