import { requireUser } from "@/lib/auth";
import { todayFor } from "@/lib/profile/timezone";
import { BudgetsScreen, ensureCategories, loadBudgets } from "@/modules/money";

export const metadata = { title: "Budgets" };

export default async function BudgetsPage() {
  const { user } = await requireUser();
  await ensureCategories(user.id);
  return <BudgetsScreen data={await loadBudgets(user.id, await todayFor(user.id))} />;
}
