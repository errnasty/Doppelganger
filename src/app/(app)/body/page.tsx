import { requireUser } from "@/lib/auth";
import { attempt, BodyProblem, loadToday, TodayScreen } from "@/modules/body";

export const metadata = { title: "Body" };

export default async function BodyPage() {
  await requireUser();
  const { data, error } = await attempt(loadToday);
  return data ? <TodayScreen data={data} /> : <BodyProblem message={error} />;
}
