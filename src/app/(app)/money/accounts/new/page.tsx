import { requireUser } from "@/lib/auth";
import { AccountForm, getSettings } from "@/modules/money";
import type { Query } from "../../params";

export const metadata = { title: "Add an account" };

export default async function NewAccountPage({ searchParams }: { searchParams: Query }) {
  const { user } = await requireUser();
  const [{ currency }, query] = await Promise.all([getSettings(user.id), searchParams]);
  return <AccountForm account={null} balance={null} currency={currency} forTransaction={query.for === "transaction"} />;
}
