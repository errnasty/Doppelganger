import { requireUser } from "@/lib/auth";
import { ImportScreen, listAccounts, listImports } from "@/modules/money";

export const metadata = { title: "Import transactions" };

export default async function ImportPage() {
  const { user } = await requireUser();
  const [accounts, imports] = await Promise.all([listAccounts(user.id), listImports(user.id)]);
  return <ImportScreen accounts={accounts.filter((a) => !a.fromBroker && !a.closed)} imports={imports} />;
}
