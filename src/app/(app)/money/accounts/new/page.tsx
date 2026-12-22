import { requireUser } from "@/lib/auth";
import { AccountForm, getSettings } from "@/modules/money";

export default async function NewAccountPage() {
  const { user } = await requireUser();
  const { currency } = await getSettings(user.id);
  return <AccountForm account={null} balance={null} currency={currency} />;
}
