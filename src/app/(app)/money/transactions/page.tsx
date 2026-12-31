import { Suspense } from "react";
import { Beside } from "@/components/beside";
import { requireUser } from "@/lib/auth";
import { monthOf, monthStart } from "@/lib/days";
import { todayFor } from "@/lib/profile/timezone";
import {
  countFileable,
  countFiled,
  countToReview,
  listAccounts,
  listCategories,
  listDaySpending,
  listHalfMoves,
  listMaybe,
  listReview,
  listTransactions,
  listWaitingEmails,
  TransactionsScreen,
} from "@/modules/money";
import { withoutOpen } from "@/lib/ui/without-open";
import { day, month, text, uuid, type Query } from "../params";
import { Payment } from "./detail";

export const metadata = { title: "Payments" };

const PATH = "/money/transactions";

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
  const moves = review ? await listMaybe(user.id) : [];
  const page = Math.min(1000, Math.max(0, Math.trunc(Number(text(q.page)) || 0)));
  const [{ transactions, more }, spent, waitingFor, waiting, halves, toReview, fileable, filed, accounts, categories, today] = await Promise.all([
    review ? { transactions: [], more: false } : listTransactions(user.id, filter, page),
    review ? null : listDaySpending(user.id, filter),
    review ? listReview(user.id, moves.flatMap((m) => [m.out.id, m.into.id])) : null,
    review ? listWaitingEmails(user.id) : [],
    review ? listHalfMoves(user.id) : [],
    countToReview(user.id),
    review ? countFileable(user.id) : 0,
    countFiled(user.id),
    listAccounts(user.id),
    listCategories(user.id),
    todayFor(user.id),
  ]);
  const open = uuid(q.open);
  const list = (
    <TransactionsScreen
      transactions={transactions}
      spent={spent}
      waiting={waiting}
      review={waitingFor}
      moves={moves}
      halves={halves}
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
  // Reviewing is one column of questions.
  if (review) return list;
  return (
    <Beside
      base={PATH}
      open={open}
      what="payment"
      detail={
        transactions.length || open ? (
          <Suspense key={open}>{open && <Payment id={open} back={withoutOpen(PATH, q)} beside />}</Suspense>
        ) : null
      }
    >
      {list}
    </Beside>
  );
}
