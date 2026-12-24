import { notFound } from "next/navigation";
import { Gone } from "@/components/gone";
import { requireUser } from "@/lib/auth";
import { canSeal } from "@/lib/secrets";
import { todayFor } from "@/lib/profile/timezone";
import { findTransaction, FRIENDS, listAccounts, listCategories, TransactionEditor } from "@/modules/money";

/** One payment, on its own page or beside the list. */
export async function Payment({ id, back, beside }: { id: string | undefined; back: string; beside?: boolean }) {
  const { user } = await requireUser();
  const t = id ? await findTransaction(user.id, id) : null;
  if (!t && beside) return <Gone close={back} />;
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
      back={back}
      beside={beside}
      canUndo={canSeal()}
      split={
        t.amount < 0
          ? {
              id: t.id,
              merchant: t.merchant,
              paid: -t.amount,
              currency: t.currency,
              friendsPart: t.friendsPart,
              unsorted: categories.some((c) => c.id === t.categoryId && c.name === FRIENDS),
            }
          : null
      }
    />
  );
}
