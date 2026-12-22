import { requireUser } from "@/lib/auth";
import { attempt, BodyProblem, loadNewWorkout, WorkoutEditor } from "@/modules/body";

export const metadata = { title: "Log a workout" };

export default async function NewWorkoutPage() {
  const { user } = await requireUser();
  const { data, error } = await attempt(loadNewWorkout);
  return data ? <WorkoutEditor workout={null} draftFor={user.id} {...data} /> : <BodyProblem message={error} />;
}
