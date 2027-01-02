import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { attempt, BodyProblem, BodyweightForm, loadBodySettings, RaceGoalForm } from "@/modules/body";
import { loadStat, StatScreen } from "@/modules/home";

export const metadata = { title: "Body" };

export default async function StatPage({ params }: { params: Promise<{ name: string }> }) {
  const { user } = await requireUser();
  const { name } = await params;
  if (name !== "strength" && name !== "stamina") notFound();
  const [data, settings] = await Promise.all([loadStat(user.id, name), attempt(loadBodySettings)]);
  if (!settings.data) return <BodyProblem message={settings.error} />;
  return <StatScreen data={data}>{name === "strength" ? <BodyweightForm settings={settings.data} /> : <RaceGoalForm settings={settings.data} />}</StatScreen>;
}
