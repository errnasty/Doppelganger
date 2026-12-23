import { requireUser } from "@/lib/auth";
import { attempt, BodyProblem, loadNewWorkout, loadNextSession, WorkoutEditor } from "@/modules/body";

export const metadata = { title: "Log a workout" };

export default async function NewWorkoutPage({ searchParams }: { searchParams: Promise<{ from?: string | string[] }> }) {
  await requireUser();
  const { from } = await searchParams;
  const [{ data, error }, next] = await Promise.all([attempt(loadNewWorkout), from === "next" ? loadNextSession() : null]);
  return data ? <WorkoutEditor workout={null} planned={next?.exercises.flatMap((e) => e.sets)} {...data} /> : <BodyProblem message={error} />;
}
