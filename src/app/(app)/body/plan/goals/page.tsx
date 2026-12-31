import { requireUser } from "@/lib/auth";
import { attempt, BodyProblem, GoalsScreen, loadGoals } from "@/modules/body";

export const metadata = { title: "Training goals" };

export default async function GoalsPage() {
  await requireUser();
  const { data, error } = await attempt(loadGoals);
  return data ? <GoalsScreen {...data} /> : <BodyProblem message={error} />;
}
