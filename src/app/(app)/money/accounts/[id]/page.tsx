import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { todayFor } from "@/lib/profile/timezone";
import { AccountForm, accountBalance, listAccounts } from "@/modules/money";

export const metadata = { title: "Account" };

export default async function AccountPage({ params }: { params: Promise<{ id: string }> }) {
  const { user } = await requireUser();
  const { id } = await params;
  const account = (await listAccounts(user.id)).find((a) => a.id === id);
  if (!account) notFound();
  const balance = await accountBalance(user.id, id, await todayFor(user.id));
  return <AccountForm key={id} account={account} balance={balance} currency={account.currency} />;
}
