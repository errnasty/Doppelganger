import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { attempt, BodyProblem, loadSession, SessionScreen } from "@/modules/body";

export const metadata = { title: "Workout" };

export default async function WorkoutPage({ params }: { params: Promise<{ id: string }> }) {
  await requireUser();
  const { id } = await params;
  const { data, error } = await attempt(() => loadSession({ workout: id }));
  if (!data) return <BodyProblem message={error} />;
  if (!data.workout) notFound();
  return <SessionScreen activity={data.activity} workout={data.workout} />;
}
