import { requireUser } from "@/lib/auth";
import { isDay } from "@/lib/days";
import { attempt, BodyProblem, loadNewWorkout, loadPlannedSets, WorkoutEditor } from "@/modules/body";

export const metadata = { title: "Log a workout" };

export default async function NewWorkoutPage({ searchParams }: { searchParams: Promise<{ plan?: string | string[] }> }) {
  await requireUser();
  const { plan } = await searchParams;
  const [{ data, error }, planned] = await Promise.all([attempt(loadNewWorkout), typeof plan === "string" && isDay(plan) ? loadPlannedSets(plan) : null]);
  return data ? <WorkoutEditor workout={null} planned={planned?.sets} rests={planned?.rests} {...data} /> : <BodyProblem message={error} />;
}
