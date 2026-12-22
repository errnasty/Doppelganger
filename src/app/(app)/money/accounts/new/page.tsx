import { requireUser } from "@/lib/auth";
import { AccountForm, getSettings } from "@/modules/money";

export const metadata = { title: "Add an account" };

export default async function NewAccountPage() {
  const { user } = await requireUser();
  const { currency } = await getSettings(user.id);
  return <AccountForm account={null} balance={null} currency={currency} />;
}
