import { requireUser } from "@/lib/auth";
import { WakingError } from "@/lib/vitals/memory";
import { attempt, BodyProblem, BodyWaking, loadToday, TodayScreen } from "@/modules/body";

export const metadata = { title: "Body" };

export default async function BodyPage() {
  await requireUser();
  const loaded = await attempt(loadToday).catch((err) => {
    if (err instanceof WakingError) return null;
    throw err;
  });
  if (!loaded) return <BodyWaking asked={Date.now()} />;
  const { data, error } = loaded;
  return data ? <TodayScreen data={data} /> : <BodyProblem message={error} />;
}
