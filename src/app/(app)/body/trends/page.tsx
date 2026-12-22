import { requireUser } from "@/lib/auth";
import { attempt, BodyProblem, loadTrends, TrendsScreen } from "@/modules/body";

export const metadata = { title: "Trends" };

export default async function TrendsPage({
  searchParams,
}: {
  searchParams: Promise<{ days?: string | string[] }>;
}) {
  await requireUser();
  const { days } = await searchParams;
  const range = days === "30" || days === "365" ? Number(days) : 90;
  const { data, error } = await attempt(() => loadTrends(range));
  return data ? <TrendsScreen trends={data} /> : <BodyProblem message={error} />;
}
