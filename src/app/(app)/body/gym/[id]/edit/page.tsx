import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { attempt, BodyProblem, loadExercises, loadWorkout, WorkoutEditor } from "@/modules/body";

export const metadata = { title: "Edit workout" };

export default async function EditWorkoutPage({ params }: { params: Promise<{ id: string }> }) {
  await requireUser();
  const { id } = await params;
  const { data, error } = await attempt(() => Promise.all([loadWorkout(id), loadExercises()]));
  if (!data) return <BodyProblem message={error} />;
  const [workout, exercises] = data;
  if (!workout) notFound();
  return <WorkoutEditor key={id} workout={workout} exercises={exercises} />;
}
