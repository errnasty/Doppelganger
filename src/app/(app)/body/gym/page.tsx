import { requireUser } from "@/lib/auth";
import { attempt, BodyProblem, GymScreen, loadNextSession, loadWorkouts } from "@/modules/body";

export const metadata = { title: "Gym log" };

export default async function GymPage({
  searchParams,
}: {
  searchParams: Promise<{ before?: string | string[] }>;
}) {
  await requireUser();
  const { before } = await searchParams;
  const valid = typeof before === "string" && /^\d{4}-\d{2}-\d{2}$/.test(before) ? before : undefined;
  const [{ data, error }, next] = await Promise.all([attempt(() => loadWorkouts(valid)), valid ? null : loadNextSession()]);
  return data ? <GymScreen {...data} next={next} /> : <BodyProblem message={error} />;
}
