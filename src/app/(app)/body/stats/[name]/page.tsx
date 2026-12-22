import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { attempt, BodyProblem, loadStat, StatScreen } from "@/modules/body";

export const metadata = { title: "Body" };

export default async function StatPage({ params }: { params: Promise<{ name: string }> }) {
  await requireUser();
  const { name } = await params;
  if (name !== "strength" && name !== "stamina") notFound();
  const { data, error } = await attempt(() => loadStat(name));
  if (!data) return <BodyProblem message={error} />;
  return <StatScreen name={name} detail={data[0]} settings={data[1]} />;
}
