import { requireUser } from "@/lib/auth";
import { todayFor } from "@/lib/profile/timezone";
import { getSettings, GoalForm, listAccounts, listGoals } from "@/modules/money";

export const metadata = { title: "Add a savings goal" };

export default async function NewGoalPage() {
  const { user } = await requireUser();
  const today = await todayFor(user.id);
  const [goals, accounts, { currency }] = await Promise.all([listGoals(user.id, today), listAccounts(user.id), getSettings(user.id)]);
  return <GoalForm goal={null} others={goals} accounts={accounts} currency={currency} today={today} />;
}
