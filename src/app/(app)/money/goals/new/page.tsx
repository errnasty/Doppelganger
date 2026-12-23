import { requireUser } from "@/lib/auth";
import { todayFor } from "@/lib/profile/timezone";
import { getSettings, GoalForm, listAccounts } from "@/modules/money";

export const metadata = { title: "Add a savings goal" };

export default async function NewGoalPage() {
  const { user } = await requireUser();
  const [accounts, { currency }, today] = await Promise.all([listAccounts(user.id), getSettings(user.id), todayFor(user.id)]);
  return <GoalForm goal={null} accounts={accounts} currency={currency} today={today} />;
}
