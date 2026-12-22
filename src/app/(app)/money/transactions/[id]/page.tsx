import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { todayFor } from "@/lib/profile/timezone";
import { findTransaction, listAccounts, listCategories, TransactionEditor } from "@/modules/money";
import { uuid, type Query } from "../../params";

export const metadata = { title: "Transaction" };

export default async function TransactionPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Query;
}) {
  const { user } = await requireUser();
  const id = uuid((await params).id);
  const t = id ? await findTransaction(user.id, id) : null;
  if (!t) notFound();
  const [accounts, categories, today] = await Promise.all([
    listAccounts(user.id),
    listCategories(user.id),
    todayFor(user.id),
  ]);
  return (
    <TransactionEditor
      key={t.id}
      from={{ transaction: t.id }}
      draft={t}
      bankText={t.source === "email" ? t.description : null}
      hint={null}
      accounts={accounts.filter((a) => !a.fromBroker)}
      categories={categories}
      today={today}
      back={(await searchParams).review === "1" ? "/money/transactions?review=1" : "/money/transactions"}
    />
  );
}
