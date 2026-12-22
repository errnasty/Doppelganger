import { requireUser } from "@/lib/auth";
import { attempt, BodyProblem, loadExercises, WorkoutEditor } from "@/modules/body";

export const metadata = { title: "Log a workout" };

export default async function NewWorkoutPage() {
  await requireUser();
  const { data, error } = await attempt(loadExercises);
  return data ? <WorkoutEditor workout={null} exercises={data} /> : <BodyProblem message={error} />;
}
