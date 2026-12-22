import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { attempt, BodyProblem, loadExercises, loadWorkout, WorkoutEditor } from "@/modules/body";

export const metadata = { title: "Workout" };

/** /body/gym/new logs a workout; /body/gym/<id> opens a saved one. */
export default async function WorkoutPage({ params }: { params: Promise<{ id: string }> }) {
  await requireUser();
  const { id } = await params;
  const { data, error } = await attempt(() =>
    Promise.all([id === "new" ? null : loadWorkout(id), loadExercises()]),
  );
  if (!data) return <BodyProblem message={error} />;
  const [workout, exercises] = data;
  if (id !== "new" && !workout) notFound();
  return <WorkoutEditor key={id} workout={workout} exercises={exercises} />;
}
