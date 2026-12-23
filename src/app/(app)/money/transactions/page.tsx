import { requireUser } from "@/lib/auth";
import { monthOf, monthStart } from "@/lib/days";
import { todayFor } from "@/lib/profile/timezone";
import {
  countFileable,
  countFiled,
  countToReview,
  listAccounts,
  listCategories,
  listReview,
  listTransactions,
  listWaitingEmails,
  TransactionsScreen,
} from "@/modules/money";
import { day, month, text, uuid, type Query } from "../params";

export const metadata = { title: "Transactions" };

export default async function TransactionsPage({ searchParams }: { searchParams: Query }) {
  const { user } = await requireUser();
  const q = await searchParams;
  const review = q.review === "1";
  const filter = review
    ? {}
    : {
        search: text(q.q)?.slice(0, 100),
        accountId: uuid(q.account),
        categoryId: q.category === "none" ? "none" : uuid(q.category),
        month: month(q.month),
        from: day(q.from),
        to: day(q.to),
      };
  const page = Math.min(1000, Math.max(0, Math.trunc(Number(text(q.page)) || 0)));
  const [{ transactions, more }, waitingFor, waiting, toReview, fileable, filed, accounts, categories, today] = await Promise.all([
    review ? { transactions: [], more: false } : listTransactions(user.id, filter, page),
    review ? listReview(user.id) : null,
    review ? listWaitingEmails(user.id) : [],
    countToReview(user.id),
    review ? countFileable(user.id) : 0,
    countFiled(user.id),
    listAccounts(user.id),
    listCategories(user.id),
    todayFor(user.id),
  ]);
  return (
    <TransactionsScreen
      transactions={transactions}
      waiting={waiting}
      review={waitingFor}
      toReview={toReview}
      fileable={fileable}
      filed={filed}
      more={more}
      page={page}
      filter={filter}
      accounts={accounts}
      categories={categories}
      months={Array.from({ length: 24 }, (_, i) => monthOf(monthStart(today, -i)))}
    />
  );
}
