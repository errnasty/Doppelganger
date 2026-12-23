import NextLink from "next/link";
import { TriangleAlert } from "lucide-react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { Link } from "@astryxdesign/core/Link";
import { Text } from "@astryxdesign/core/Text";
import { LineChart } from "@/components/charts/line-chart";
import { RangeControl } from "@/components/charts/range-control";
import { Screen } from "@/components/screen";
import { money, monthLabel, signed } from "@/modules/money/format";
import type { Overview, SpendRow } from "@/modules/money/store";
import { SetupCard, type SetupState } from "@/modules/money/components/setup-card";

export const RANGES = [
  { value: "30", label: "Month" },
  { value: "90", label: "3 months" },
  { value: "365", label: "Year" },
];

/** Past this many, the review queue is worth clearing before Sunday. */
const NUDGE = 20;

export function OverviewScreen({ data, days, setup }: { data: Overview; days: number; setup: SetupState }) {
  const { currency } = data;
  const total = data.netWorth.at(-1)?.value ?? 0;
  const change = total - (data.netWorth[0]?.value ?? total);
  const given = data.months.some((m) => m.given !== 0);
  return (
    <Screen wide>
      <Heading level={1}>Money</Heading>
      <SetupCard state={setup} />
      {data.review > NUDGE && (
        <Banner
          status="info"
          title={`${data.review} transactions are waiting for you`}
          endContent={<Button label="Review" href="/money/transactions?review=1" />}
        />
      )}
      {data.unknownCurrencies.length > 0 && (
        <Banner
          status="warning"
          title={`No exchange rate for ${data.unknownCurrencies.join(", ")} yet`}
          description="Those amounts are left out of the totals. Rates update once a day."
        />
      )}
      {data.accounts.length > 0 && (
        <div className="grid items-start gap-6 md:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-6">
            <section className="flex flex-col gap-3">
              <div className="flex min-h-8 flex-wrap items-center justify-between gap-3">
                <Heading level={2}>Net worth</Heading>
                <RangeControl path="/money" value={String(days)} options={RANGES} />
              </div>
              <Card padding={4}>
                <div className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-baseline gap-x-3">
                    <Text type="display-2" hasTabularNumbers>
                      {money(total, currency, true)}
                    </Text>
                    {data.netWorth.length > 1 && (
                      <Text color="secondary" hasTabularNumbers>
                        {signed(change, currency, true)}
                      </Text>
                    )}
                  </div>
                  {data.netWorth.length > 1 && (
                    <LineChart
                      title="Net worth"
                      points={data.netWorth.map((p) => ({ ...p, label: money(p.value, currency, true) }))}
                    />
                  )}
                </div>
              </Card>
            </section>
            <section className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-3">
                <Heading level={2}>Accounts</Heading>
                <Button label="Add account" variant="ghost" className="-mr-3" href="/money/accounts/new" />
              </div>
              <Card padding={0}>
                <ul className="divide-y divide-border">
                  {data.accounts.map((a) => (
                    <li key={a.id}>
                      <NextLink
                        href={`/money/accounts/${a.id}`}
                        className="flex min-h-12 items-center justify-between gap-3 px-4 py-3 -outline-offset-2 hover:bg-accent"
                      >
                        <Text maxLines={1}>{a.name}</Text>
                        <span className="shrink-0">
                          <Text hasTabularNumbers>{money(a.balance, a.currency)}</Text>
                        </span>
                      </NextLink>
                    </li>
                  ))}
                </ul>
              </Card>
            </section>
          </div>

          <div className="flex min-w-0 flex-col gap-6">
            <section className="flex flex-col gap-3">
              <div className="flex min-h-8 items-center justify-between gap-3">
                <Heading level={2}>Spent this month</Heading>
                <div className="-mr-3 flex">
                  <Button label="Insights" variant="ghost" href="/money/insights" />
                  <Button label="Budgets" variant="ghost" href="/money/budgets" />
                </div>
              </div>
              <Card padding={4}>
                {data.spending.length === 0 ? (
                  <Text color="secondary">Nothing spent yet this month.</Text>
                ) : (
                  <Spending rows={data.spending} currency={currency} />
                )}
              </Card>
            </section>
            <GivingCard giving={data.giving} into={data.months.at(-1)!.into} currency={currency} />
            <section className="flex flex-col gap-3">
              <Heading level={2}>Cash flow</Heading>
              <Card padding={4}>
                <table className="w-full text-sm tabular-nums">
                  <thead>
                    <tr className="text-muted-foreground">
                      <th scope="col" className="pb-2 text-left font-normal">
                        <span className="sr-only">Month</span>
                      </th>
                      {["In", "Out", ...(given ? [givingName(data.giving)] : []), "Left"].map((h) => (
                        <th key={h} scope="col" className="pb-2 text-right font-normal">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {[...data.months].reverse().map((m) => (
                      <tr key={m.month}>
                        <th scope="row" className="py-1 text-left font-normal">
                          <Link color="inherit" href={`/money/transactions?month=${m.month}`}>{monthLabel(m.month)}</Link>
                        </th>
                        <td className="py-1 text-right">{money(m.into, currency, true)}</td>
                        <td className="py-1 text-right">{money(m.out, currency, true)}</td>
                        {given && <td className="py-1 text-right">{money(m.given, currency, true)}</td>}
                        <td className="py-1 text-right font-semibold">{signed(m.into - m.out - m.given, currency, true)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Card>
            </section>
          </div>
        </div>
      )}
    </Screen>
  );
}

const givingName = ({ rows }: Overview["giving"]) => (rows.length === 1 ? rows[0].name : "Giving");

/** Tithes and other giving: a total of its own, against what came in. */
function GivingCard({ giving, into, currency }: { giving: Overview["giving"]; into: number; currency: string }) {
  if (!giving.rows.length) return null;
  const sum = (of: "month" | "year") => giving.rows.reduce((n, r) => n + r[of], 0);
  const periods = [
    { label: "This month", given: sum("month"), into },
    { label: "This year", given: sum("year"), into: giving.yearInto },
  ];
  return (
    <section className="flex flex-col gap-3">
      <Heading level={2}>{givingName(giving)}</Heading>
      <Card padding={4}>
        <div className="flex flex-col gap-3">
          <dl className="grid grid-cols-2 gap-4">
            {periods.map((p) => (
              <div key={p.label} className="flex flex-col">
                <dt>
                  <Text color="secondary">{p.label}</Text>
                </dt>
                <dd className="flex flex-col">
                  <Text type="large" weight="semibold" hasTabularNumbers>{money(p.given, currency, true)}</Text>
                  {p.into > 0 && p.given > 0 && (
                    <Text type="supporting" color="secondary" hasTabularNumbers>
                      {Math.round((p.given / p.into) * 100)}% of money in
                    </Text>
                  )}
                </dd>
              </div>
            ))}
          </dl>
          <Text type="supporting" color="secondary">
            Not counted in your spending.{" "}
            {giving.rows.map((r, i) => (
              <span key={r.categoryId}>
                {i > 0 && ", "}
                <Link href={`/money/transactions?category=${r.categoryId}`}>
                  {giving.rows.length === 1 ? "See each one" : r.name}
                </Link>
              </span>
            ))}
          </Text>
        </div>
      </Card>
    </section>
  );
}

/** Every bar on one scale, so lengths compare; a tick marks a budget. */
function Spending({ rows, currency }: { rows: SpendRow[]; currency: string }) {
  const most = Math.max(...rows.map((r) => Math.max(r.spent, r.limit ?? 0)), 1);
  const at = (n: number) => `${(n / most) * 100}%`;
  return (
    <ul className="flex flex-col gap-4">
      {rows.map((r) => {
        const over = r.limit !== null && r.spent > r.limit;
        return (
          <li key={r.categoryId ?? "none"} className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-3">
              <Link color="inherit" href={`/money/transactions?category=${r.categoryId ?? "none"}`}>{r.name}</Link>
              <Text hasTabularNumbers>
                {money(r.spent, currency, true)}
                {r.limit !== null && ` of ${money(r.limit, currency, true)}`}
              </Text>
            </div>
            <div aria-hidden className="relative h-2">
              <div className="h-full origin-left rounded-r-sm motion-safe:animate-grow-x" style={{ width: at(r.spent), background: "var(--color-accent)" }} />
              {r.limit !== null && (
                <div className="absolute -inset-y-1 w-0.5 bg-foreground/60" style={{ left: `calc(${at(r.limit)} - 2px)` }} />
              )}
            </div>
            {over && (
              <span className="flex items-center gap-1.5">
                <TriangleAlert aria-hidden className="h-3.5 w-3.5 text-destructive" />
                <Text type="supporting" color="secondary">
                  {money(r.spent - r.limit!, currency, true)} over budget
                </Text>
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
