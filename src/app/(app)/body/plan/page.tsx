import { requireUser } from "@/lib/auth";
import { WakingError } from "@/lib/vitals/memory";
import { attempt, BodyProblem, BodyWaking, loadPlan, PlanScreen } from "@/modules/body";

export const metadata = { title: "Training plan" };

export default async function PlanPage({ searchParams }: { searchParams: Promise<{ goals?: string | string[] }> }) {
  await requireUser();
  const { goals } = await searchParams;
  const loaded = await attempt(loadPlan).catch((err) => {
    if (err instanceof WakingError) return null;
    throw err;
  });
  if (!loaded) return <BodyWaking asked={Date.now()} />;
  const { data, error } = loaded;
  // Left open overnight, it opens on the new one.
  return data ? <PlanScreen key={data.today} data={data} late={data.late ? Date.now() : null} goalsSaved={goals === "saved"} /> : <BodyProblem message={error} />;
}
