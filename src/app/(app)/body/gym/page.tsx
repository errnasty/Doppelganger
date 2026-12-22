import { requireUser } from "@/lib/auth";
import { attempt, BodyProblem, GymScreen, loadWorkouts } from "@/modules/body";

export const metadata = { title: "Gym log" };

export default async function GymPage({
  searchParams,
}: {
  searchParams: Promise<{ before?: string | string[] }>;
}) {
  await requireUser();
  const { before } = await searchParams;
  const valid = typeof before === "string" && /^\d{4}-\d{2}-\d{2}$/.test(before) ? before : undefined;
  const { data, error } = await attempt(() => loadWorkouts(valid));
  return data ? <GymScreen {...data} /> : <BodyProblem message={error} />;
}
