import { requireUser } from "@/lib/auth";
import { BudgetsScreen, ensureCategories, getSettings, listCategories } from "@/modules/money";

export const metadata = { title: "Budgets" };

export default async function BudgetsPage() {
  const { user } = await requireUser();
  await ensureCategories(user.id);
  const [categories, { currency }] = await Promise.all([listCategories(user.id), getSettings(user.id)]);
  return <BudgetsScreen categories={categories} currency={currency} />;
}
