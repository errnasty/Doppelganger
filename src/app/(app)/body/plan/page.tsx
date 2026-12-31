import { requireUser } from "@/lib/auth";
import { WakingError } from "@/lib/vitals/memory";
import { attempt, BodyProblem, BodyWaking, loadPlan, PlanScreen } from "@/modules/body";

export const metadata = { title: "Training plan" };

export default async function PlanPage() {
  await requireUser();
  const loaded = await attempt(loadPlan).catch((err) => {
    if (err instanceof WakingError) return null;
    throw err;
  });
  if (!loaded) return <BodyWaking asked={Date.now()} />;
  const { data, error } = loaded;
  // Left open overnight, it opens on the new one.
  return data ? <PlanScreen key={data.today} data={data} late={data.late ? Date.now() : null} /> : <BodyProblem message={error} />;
}
