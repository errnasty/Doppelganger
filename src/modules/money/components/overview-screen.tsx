import NextLink from "next/link";
import { TriangleAlert } from "lucide-react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { Link } from "@astryxdesign/core/Link";
import { Text } from "@astryxdesign/core/Text";
import { RangeControl } from "@/components/charts/range-control";
import { Meter } from "@/components/meter";
import { Balance } from "@/modules/money/components/balance";
import { Roll } from "@/components/roll";
import { SpentBar } from "@/modules/money/components/spent-bar";
import { Screen } from "@/components/screen";
import { fullDay } from "@/lib/days";
import { cn } from "@/lib/utils";
import { money, monthLabel, signed } from "@/modules/money/format";
import { paceOf } from "@/modules/money/lib/goals";
import type { Goal, Overview, SpendRow } from "@/modules/money/store";
import { NetWorth } from "@/modules/money/components/net-worth";
import { SetupCard, type SetupState } from "@/modules/money/components/setup-card";

export const RANGES = [
  { value: "30", label: "Month" },
  { value: "90", label: "3 months" },
  { value: "365", label: "Year" },
];

/** Past this many, the review queue is worth clearing before Sunday. */
const NUDGE = 20;

export function OverviewScreen({ data, days, today, setup }: { data: Overview; days: number; today: string; setup: SetupState }) {
  const { currency } = data;
  const given = data.months.some((m) => m.given !== 0);
  // Months from before there was anything to know say nothing.
  const months = data.months.slice(data.months.findIndex((m) => m.into || m.out || m.given));
  return (
    <Screen wide>
      <Heading level={1}>Money</Heading>
      <SetupCard state={setup} />
      {data.review > NUDGE && (
        <Banner
          status="info"
          title={`${data.review} payments are waiting for you`}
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
            {data.months.some((m) => m.into || m.out || m.given) && (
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
                      {[...months].reverse().map((m) => (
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
            )}
          </div>

          <div className="flex min-w-0 flex-col gap-6">
            <section className="flex flex-col gap-3">
              <div className="flex min-h-8 flex-wrap items-center justify-between gap-3">
                <Heading level={2}>Net worth</Heading>
                <RangeControl path="/money" value={String(days)} options={RANGES} />
              </div>
              <NetWorth points={data.netWorth} currency={currency} />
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
                          <Text hasTabularNumbers>
                            <Balance name={`balance-${a.id}`}>{money(a.balance, a.currency)}</Balance>
                          </Text>
                        </span>
                      </NextLink>
                    </li>
                  ))}
                </ul>
              </Card>
            </section>
            <section className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-3">
                <Heading level={2}>Savings goals</Heading>
                <Button label="Add goal" variant="ghost" className="-mr-3" href="/money/goals/new" />
              </div>
              {data.goals.length === 0 ? (
                <Text color="secondary">Saving for something? Give it an amount and a date, and see what it takes each month.</Text>
              ) : (
                <Goals goals={data.goals} today={today} />
              )}
            </section>
          </div>
        </div>
      )}
    </Screen>
  );
}

function Goals({ goals, today }: { goals: Goal[]; today: string }) {
  return (
    <Card padding={0}>
      <ul className="divide-y divide-border">
        {goals.map((g) => {
          const pace = paceOf(g, today);
          const whole = (n: number) => money(n, g.currency, true);
          const by = g.due && fullDay(g.due);
          return (
            <li key={g.id}>
              <NextLink href={`/money/goals/${g.id}`} className="flex flex-col gap-2 px-4 py-3 -outline-offset-2 hover:bg-accent">
                <span className="flex items-baseline justify-between gap-3">
                  <Text maxLines={1}>{g.name}</Text>
                  <span className="shrink-0">
                    <Text hasTabularNumbers>
                      <Balance>{whole(g.saved)}</Balance> of {whole(g.target)}
                    </Text>
                  </span>
                </span>
                <Meter name={`goal-${g.id}`} label={`${g.name}, saved so far`} value={pace.percent} colour="var(--color-accent)" />
                <Text type="supporting" color="secondary" hasTabularNumbers>
                  {!pace.left
                    ? "All there."
                    : [`${pace.percent}%`, pace.late ? `was due ${by}` : pace.aMonth !== null ? `${whole(Math.ceil(pace.aMonth))} a month to have it by ${by}` : `${whole(pace.left)} to go`].join(", ")}
                </Text>
              </NextLink>
            </li>
          );
        })}
      </ul>
    </Card>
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

/** With budgets, a bar is how much of its own is used, so rent can't dwarf the rest. Without any, they share one scale. */
function Spending({ rows, currency }: { rows: SpendRow[]; currency: string }) {
  const budgeted = rows.some((r) => r.limit !== null);
  const most = Math.max(...rows.map((r) => r.spent), 1);
  return (
    <ul className="flex flex-col gap-4">
      {rows.map((r) => {
        const over = r.limit !== null && r.spent > r.limit;
        return (
          <li key={r.categoryId ?? "none"} className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-3">
              <Link color="inherit" href={`/money/transactions?category=${r.categoryId ?? "none"}`}>{r.name}</Link>
              <Text hasTabularNumbers>
                <Roll name={`spent-in-${r.categoryId}`}>{money(r.spent, currency, true)}</Roll>
                {r.limit !== null && ` of ${money(r.limit, currency, true)}`}
              </Text>
            </div>
            {(r.limit !== null || !budgeted) && (
              <div aria-hidden className={cn("relative h-2 overflow-hidden rounded-r-sm", budgeted && "bg-foreground/10")}>
                <SpentBar name={`spent-share-${r.categoryId}`} share={Math.min(1, budgeted ? r.spent / Math.max(r.limit!, 1) : r.spent / most)} />
              </div>
            )}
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
