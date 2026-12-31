import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { todayFor } from "@/lib/profile/timezone";
import { GoalForm, listAccounts, listGoals } from "@/modules/money";

export const metadata = { title: "Savings goal" };

export default async function GoalPage({ params }: { params: Promise<{ id: string }> }) {
  const { user } = await requireUser();
  const [{ id }, today] = await Promise.all([params, todayFor(user.id)]);
  const [goals, accounts] = await Promise.all([listGoals(user.id, today), listAccounts(user.id)]);
  const goal = goals.find((g) => g.id === id);
  if (!goal) notFound();
  return <GoalForm key={id} goal={goal} others={goals.filter((g) => g !== goal)} accounts={accounts} currency={goal.currency} today={today} />;
}
