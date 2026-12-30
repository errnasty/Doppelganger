import { requireUser } from "@/lib/auth";
import { todayFor } from "@/lib/profile/timezone";
import { listAccounts, loadSaving, SavingsScreen } from "@/modules/money";

export const metadata = { title: "Savings" };

export default async function SavingsPage() {
  const { user } = await requireUser();
  const today = await todayFor(user.id);
  const [data, accounts] = await Promise.all([loadSaving(user.id, today), listAccounts(user.id)]);
  return <SavingsScreen data={data} today={today} hasAccounts={accounts.length > 0} />;
}
