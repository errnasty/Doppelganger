import NextLink from "next/link";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { Link } from "@astryxdesign/core/Link";
import { Text } from "@astryxdesign/core/Text";
import { Screen } from "@/components/screen";
import { dayLabel } from "@/lib/days";
import { FileWaiting } from "@/modules/money/components/file-waiting";
import { PlaceRow, ReviewRow, WaitingRow } from "@/modules/money/components/review-rows";
import { TransactionFilters } from "@/modules/money/components/transaction-filters";
import { signed } from "@/modules/money/format";
import type { Review } from "@/modules/money/lib/review";
import type { Account, Category, Transaction, TransactionFilter, WaitingEmail } from "@/modules/money/store";

export function TransactionsScreen({
  transactions,
  waiting,
  review,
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
  waiting: WaitingEmail[];
  review: Review | null;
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
  const days = [...new Set(transactions.map((t) => t.day))];
  const link = (p: number) => {
    const q = new URLSearchParams();
    if (filter.search) q.set("q", filter.search);
    if (filter.accountId) q.set("account", filter.accountId);
    if (filter.categoryId) q.set("category", filter.categoryId);
    if (filter.month) q.set("month", filter.month);
    if (p) q.set("page", String(p));
    return `/money/transactions?${q}`;
  };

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
        <Heading level={1}>Transactions</Heading>
        <div className="flex items-center gap-2">
          <Button label="Import" href="/money/transactions/import" />
          <div className="hidden lg:block">
            <Button label="Add a transaction" variant="primary" href="/money/transactions/new" />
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
      <TransactionFilters filter={filter} accounts={accounts} categories={categories} months={months} />
      {transactions.length === 0 && (
        <Text color="secondary">
          {filter.search || filter.accountId || filter.categoryId || filter.month
            ? "Nothing matches."
            : "No transactions yet. Import your bank's files, forward its alerts, or add one."}
        </Text>
      )}
      {days.map((day) => (
        <section key={day} className="flex flex-col gap-2">
          <Heading level={3} accessibilityLevel={2}>
            {dayLabel(day)}
          </Heading>
          <Card padding={0}>
            <ul className="divide-y divide-border">
              {transactions
                .filter((t) => t.day === day)
                .map((t) => (
                  <li key={t.id}>
                    <NextLink
                      href={`/money/transactions/${t.id}`}
                      className="flex min-h-14 items-center justify-between gap-3 px-4 py-2 -outline-offset-2 hover:bg-accent"
                    >
                      <span className="flex min-w-0 flex-col">
                        <Text maxLines={1}>{t.merchant}</Text>
                        <Text type="supporting" color="secondary" maxLines={1}>
                          {[
                            t.categoryId ? categoryName.get(t.categoryId) : "No category",
                            accountName.get(t.accountId),
                            t.note,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </Text>
                      </span>
                      <span className="shrink-0">
                        <Text hasTabularNumbers>{signed(t.amount, t.currency)}</Text>
                      </span>
                    </NextLink>
                  </li>
                ))}
            </ul>
          </Card>
        </section>
      ))}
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
