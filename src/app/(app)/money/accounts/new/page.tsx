import { requireUser } from "@/lib/auth";
import { AccountForm, getSettings, listAccounts } from "@/modules/money";
import type { Query } from "../../params";

export const metadata = { title: "Add an account" };

export default async function NewAccountPage({ searchParams }: { searchParams: Query }) {
  const { user } = await requireUser();
  const [{ currency }, others, query] = await Promise.all([getSettings(user.id), listAccounts(user.id), searchParams]);
  return <AccountForm account={null} balance={null} currency={currency} others={others} forTransaction={query.for === "transaction"} />;
}
