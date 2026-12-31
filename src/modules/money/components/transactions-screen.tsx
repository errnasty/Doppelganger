import NextLink from "next/link";
import { ReceiptText } from "lucide-react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { Link } from "@astryxdesign/core/Link";
import { Text } from "@astryxdesign/core/Text";
import { Blank } from "@/components/blank";
import { Hint } from "@/components/start/hint";
import { Roll } from "@/components/roll";
import { Screen } from "@/components/screen";
import { dayLabel } from "@/lib/days";
import { categoryOptions } from "@/modules/money/components/category-options";
import { FileWaiting } from "@/modules/money/components/file-waiting";
import { PlaceRow, ReviewRow, WaitingRow } from "@/modules/money/components/review-rows";
import { HalfMoveRow, MaybeRow } from "@/modules/money/components/transfer-rows";
import { SwipeList } from "@/modules/money/components/swipe-list";
import { SwipeRow } from "@/modules/money/components/swipe-row";
import { TransactionFilters } from "@/modules/money/components/transaction-filters";
import { money, signed } from "@/modules/money/format";
import { FRIENDS } from "@/modules/money/lib/bank-file/guess";
import type { Review } from "@/modules/money/lib/review";
import type { listHalfMoves, MaybeMove } from "@/modules/money/lib/transfers/link";
import type { Account, Category, Transaction, TransactionFilter, WaitingEmail } from "@/modules/money/store";

export function TransactionsScreen({
  transactions,
  spent,
  waiting,
  review,
  moves,
  halves,
  toReview,
  fileable,
  filed,
  more,
  page,
  filter,
  accounts,
  categories,
  months,
}: {
  transactions: Transaction[];
  spent: { currency: string; days: Record<string, number> } | null;
  waiting: WaitingEmail[];
  review: Review | null;
  /** Payments that may be one transfer, and transfers whose other account isn't known. */
  moves: MaybeMove[];
  halves: Awaited<ReturnType<typeof listHalfMoves>>;
  toReview: number;
  /** How many of those the app could file by itself. */
  fileable: number;
  /** How many it already did, not checked yet. */
  filed: number;
  more: boolean;
  page: number;
  filter: TransactionFilter;
  accounts: Account[];
  categories: Category[];
  months: string[];
}) {
  const accountName = new Map(accounts.map((a) => [a.id, a.name]));
  const categoryName = new Map(categories.map((c) => [c.id, c.name]));
  const split = categories.find((c) => c.name === FRIENDS);
  const days = [...new Set(transactions.map((t) => t.day))];
  const link = (p: number) => {
    const q = new URLSearchParams();
    if (filter.search) q.set("q", filter.search);
    if (filter.accountId) q.set("account", filter.accountId);
    if (filter.categoryId) q.set("category", filter.categoryId);
    if (filter.month) q.set("month", filter.month);
    if (filter.from) q.set("from", filter.from);
    if (filter.to) q.set("to", filter.to);
    if (p) q.set("page", String(p));
    return `/money/transactions?${q}`;
  };

  // Nothing at all, as opposed to nothing that matches.
  const begin = !transactions.length && !page && !Object.values(filter).some(Boolean);

  if (review) {
    return (
      <Screen>
        <div className="flex items-center justify-between gap-3">
          <Heading level={1}>Review</Heading>
          <Button label="Done" href="/money/transactions" />
        </div>
        {toReview === 0 ? (
          <Text color="secondary">All clear. Nothing is waiting for you.</Text>
        ) : (
          <Text color="secondary">Pick a category and it&apos;s done. Next time, the same place is filed for you.</Text>
        )}
        {fileable > 0 && <FileWaiting count={fileable} of={toReview} />}
        {filed > 0 && (
          <Banner
            status="info"
            title={filed === 1 ? "The app filed 1 for you" : `The app filed ${filed} for you`}
            endContent={<Button label="Check" href="/money/transactions/filed" />}
          />
        )}
        {waiting.map((w) => (
          <WaitingRow key={w.id} email={w} />
        ))}
        {halves.map((m) => (
          <HalfMoveRow key={m.id} move={m} accounts={accounts} />
        ))}
        {moves.map((m) => (
          <MaybeRow key={m.out.id} move={m} names={accountName} />
        ))}
        {review.places.map((p) => (
          <PlaceRow key={`${p.merchant}-${p.total > 0}-${p.currency}`} place={p} categories={categories} />
        ))}
        {review.singles.map((t) => (
          <ReviewRow key={t.id} transaction={t} account={accountName.get(t.accountId) ?? ""} categories={categories} />
        ))}
        {review.more > 0 && <Text color="secondary">{review.more} more come up once these are done.</Text>}
      </Screen>
    );
  }

  return (
    <Screen>
      <div className="flex items-center justify-between gap-3">
        <Heading level={1}>Payments</Heading>
        <div className="flex items-center gap-2">
          {!begin && <Button label="Import" href="/money/transactions/import" />}
          <div className={begin ? "hidden" : "hidden lg:block"}>
            <Button label="Add a payment" variant="primary" href="/money/transactions/new" />
          </div>
        </div>
      </div>
      {toReview > 0 && (
        <Banner
          status="info"
          title={toReview === 1 ? "1 to review" : `${toReview} to review`}
          endContent={<Button label="Review" href="/money/transactions?review=1" />}
        />
      )}
      {begin ? (
        <Blank
          art="money"
          icon={ReceiptText}
          title="Your payments go here"
          text={
            accounts.length
              ? "Download a CSV file from your bank and choose it here. The app reads it and sorts what it knows."
              : "First, add the account they belong to. After that you can bring in a file from your bank."
          }
          action={
            accounts.length ? (
              <Button label="Import from my bank" variant="primary" href="/money/transactions/import" />
            ) : (
              <Button label="Add an account" variant="primary" href="/money/accounts/new" />
            )
          }
          more={accounts.length ? <Button label="Type one in" variant="ghost" href="/money/transactions/new" /> : undefined}
        />
      ) : (
        <TransactionFilters filter={filter} accounts={accounts} categories={categories} months={months} />
      )}
      {!begin && transactions.length === 0 && <Text color="secondary">Nothing matches.</Text>}
      {transactions.length > 0 && <Hint id="payments" />}
      <SwipeList options={categoryOptions(categories)} split={split?.id ?? null}>
        {days.map((day) => (
          <section key={day} data-tour={day === days[0] ? "payments" : undefined} className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between gap-3">
              <Heading level={3} accessibilityLevel={2}>
                {dayLabel(day)}
              </Heading>
              {!!spent?.days[day] && (
                <Text type="supporting" color="secondary" hasTabularNumbers>
                  Spent <Roll name={`spent-${day}`}>{money(spent.days[day], spent.currency)}</Roll>
                </Text>
              )}
            </div>
            <Card padding={0}>
              <ul className="divide-y divide-border">
                {transactions
                  .filter((t) => t.day === day)
                  .map((t) => (
                    <li key={t.id} data-row={t.id}>
                      <SwipeRow id={t.id} name={t.merchant} category={t.categoryId} split={t.amount < 0 && !t.pairId ? { paid: -t.amount, currency: t.currency, friendsPart: t.friendsPart } : null}>
                        <NextLink
                          href={`/money/transactions/${t.id}`}
                          className="flex min-h-14 items-center justify-between gap-3 px-4 py-2 -outline-offset-2 hover:bg-accent"
                        >
                          <span className="flex min-w-0 flex-col">
                            <span className="truncate">{t.merchant}</span>
                            <span className="truncate text-sm text-muted-foreground">
                              {[
                                // "Everyday to Savings" says it's a transfer.
                                t.otherAccount ? null : t.categoryId ? categoryName.get(t.categoryId) : "No category",
                                t.otherAccount && t.amount < 0
                                  ? `${accountName.get(t.accountId)} to ${t.otherAccount}`
                                  : t.otherAccount
                                    ? `${t.otherAccount} to ${accountName.get(t.accountId)}`
                                    : accountName.get(t.accountId),
                                t.note,
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                            </span>
                          </span>
                          <span className="flex shrink-0 flex-col items-end tabular-nums">
                            {signed(t.amount, t.currency)}
                            {t.friendsPart !== null && (
                              <span className="text-sm text-muted-foreground">
                                Your share {money(-t.amount - t.friendsPart, t.currency)}
                              </span>
                            )}
                          </span>
                        </NextLink>
                      </SwipeRow>
                    </li>
                  ))}
              </ul>
            </Card>
          </section>
        ))}
      </SwipeList>
      <div className="flex flex-wrap items-center gap-4">
        {page > 0 && <Link href={link(page - 1)}>Newer</Link>}
        {more && <Link href={link(page + 1)}>Older</Link>}
        {filed > 0 && <Link href="/money/transactions/filed">Filed for you</Link>}
        <Link href="/money/rules">Rules</Link>
        <Link href="/money/alerts">Bank alerts</Link>
      </div>
    </Screen>
  );
}
