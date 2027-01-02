import { requireUser } from "@/lib/auth";
import { WakingError } from "@/lib/vitals/memory";
import { attempt, BodyProblem, BodyWaking, loadToday, TodayScreen } from "@/modules/body";
import { loadBodyStats } from "@/modules/home";

export const metadata = { title: "Body" };

export default async function BodyPage() {
  const { user } = await requireUser();
  const [loaded, stats] = await Promise.all([
    attempt(loadToday).catch((err) => {
      if (err instanceof WakingError) return null;
      throw err;
    }),
    loadBodyStats(user.id),
  ]);
  if (!loaded) return <BodyWaking asked={Date.now()} />;
  const { data, error } = loaded;
  return data ? <TodayScreen data={data} stats={stats} /> : <BodyProblem message={error} />;
}
