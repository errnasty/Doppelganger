import { requireUser } from "@/lib/auth";
import { BudgetsScreen, getSettings, listCategories } from "@/modules/money";

export default async function BudgetsPage() {
  const { user } = await requireUser();
  const [categories, { currency }] = await Promise.all([listCategories(user.id), getSettings(user.id)]);
  return <BudgetsScreen categories={categories} currency={currency} />;
}
