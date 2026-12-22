import { requireUser } from "@/lib/auth";
import { listCategories, listRules, RulesScreen } from "@/modules/money";

export default async function RulesPage() {
  const { user } = await requireUser();
  const [rules, categories] = await Promise.all([listRules(user.id), listCategories(user.id)]);
  return <RulesScreen rules={rules} categories={categories} />;
}
