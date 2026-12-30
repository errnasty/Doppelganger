import NextLink from "next/link";
import { ChartColumn, ChevronLeft, ChevronRight } from "lucide-react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { IconButton } from "@astryxdesign/core/IconButton";
import { Link } from "@astryxdesign/core/Link";
import { Text } from "@astryxdesign/core/Text";
import { Blank } from "@/components/blank";
import { BarChart } from "@/components/charts/bar-chart";
import { RangeControl } from "@/components/charts/range-control";
import { Screen } from "@/components/screen";
import { dayLabel, monthOf } from "@/lib/days";
import { money, monthLabel, signed } from "@/modules/money/format";
import { FlowChart, type FlowLabel } from "@/modules/money/components/flow-chart";
import { monthly, type Bill } from "@/modules/money/lib/bills";
import { layoutFlow, type Flow, type FlowNode } from "@/modules/money/lib/flow";
import { periodLabel, periodOf, type Period, type Stretch } from "@/modules/money/lib/insights";
import type { LoadedInsights } from "@/modules/money/store";

const STRETCHES: { value: Stretch; label: string }[] = [
  { value: "week", label: "Week" },
  { value: "month", label: "Month" },
  { value: "quarter", label: "Quarter" },
  { value: "year", label: "Year" },
];
const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** Where the money went in a week, month, quarter or year, beside the one before. */
export function InsightsScreen({ data, today, hasAccounts }: { data: LoadedInsights; today: string; hasAccounts: boolean }) {
  const { period, currency, since } = data;
  const whole = (n: number) => money(n, currency, true);
  const nameOf = (id: string | null) => (id && data.names[id]) || "No category yet";
  const at = (n: number) => `/money/insights?by=${period.by}&at=${periodOf(period.by, period.from, n).from}`;

  if (!since) {
    return (
      <Screen>
        <Heading level={1}>Insights</Heading>
        <Blank
          art="money"
          icon={ChartColumn}
          title="Where your money goes, over time"
          text={
            hasAccounts
              ? "Bring in a file from your bank, and this shows what you spend by week, month, quarter or year, and on what."
              : "First, add an account. Once it has payments, this shows what you spend by week, month, quarter or year."
          }
          action={
            hasAccounts ? (
              <Button label="Import from my bank" variant="primary" href="/money/transactions/import" />
            ) : (
              <Button label="Add an account" variant="primary" href="/money/accounts/new" />
            )
          }
        />
      </Screen>
    );
  }

  const left = data.into - data.spent - data.given;
  const figures = [
    { label: "In", value: whole(data.into) },
    { label: "Out", value: whole(data.spent + data.given) },
    { label: "Left", value: signed(left, currency, true) },
  ];
  const most = Math.max(1, ...data.categories.map((c) => c.spent));
  // One day with the rent in it would flatten every other. Over weeks and months it evens out.
  const daily = period.by === "week" || period.by === "month";
  const quiet = !data.categories.length && !data.into && !data.given;
  const top = data.weekdays ? data.weekdays.indexOf(Math.max(...data.weekdays)) : 0;

  return (
    <Screen wide>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Heading level={1}>Insights</Heading>
        {/* The sidebar has these on wide screens. */}
        <div className="-mr-3 flex lg:hidden">
          <Button label="Budgets" variant="ghost" href="/money/budgets" />
          <Button label="Savings" variant="ghost" href="/money/savings" />
        </div>
        <RangeControl path="/money/insights" param="by" keep={{ at: period.to < today ? period.from : today }} value={period.by} options={STRETCHES} />
      </div>
      <div className="flex items-center justify-between gap-3">
        <Heading level={2}>{periodLabel(period)}</Heading>
        <div className="-mr-2 flex shrink-0">
          <IconButton
            label={`The ${period.by} before`}
            variant="ghost"
            icon={<ChevronLeft className="h-4 w-4" />}
            isDisabled={period.from <= since}
            href={at(-1)}
          />
          <IconButton
            label={`The ${period.by} after`}
            variant="ghost"
            icon={<ChevronRight className="h-4 w-4" />}
            isDisabled={period.to >= today}
            href={at(1)}
          />
        </div>
      </div>
      {data.unknownCurrencies.length > 0 && (
        <Banner
          status="warning"
          title={`No exchange rate for ${data.unknownCurrencies.join(", ")} yet`}
          description="Those payments are left out here. Rates update once a day."
        />
      )}
      {quiet ? (
        <>
          <Text color="secondary">No payments in this {period.by}.</Text>
          <Bills bills={data.bills} currency={currency} />
        </>
      ) : (
        <>
        {data.flow && (
          <section className="flex flex-col gap-3">
            <Heading level={3}>Cash flow</Heading>
            <Card padding={4}>
              <div className="flex flex-col gap-5">
                <dl className="grid grid-cols-3 gap-3">
                  {figures.map((f) => (
                    <div key={f.label} className="flex min-w-0 flex-col">
                      <dt>
                        <Text color="secondary">{f.label}</Text>
                      </dt>
                      <dd>
                        <Text type="large" weight="semibold" hasTabularNumbers>
                          {f.value}
                        </Text>
                      </dd>
                    </div>
                  ))}
                </dl>
                <FlowChart layout={layoutFlow(data.flow, { ins: 2.75, outs: 1.75 })} labels={flowLabels(data, data.flow, nameOf, whole)} />
              </div>
            </Card>
          </section>
        )}
        <div className="grid items-start gap-6 md:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-6">
            <section className="flex flex-col gap-3">
              <Heading level={3}>Spent</Heading>
              <Card padding={4}>
                <div className="flex flex-col gap-4">
                  <div className="flex flex-col gap-1">
                    <Text type="display-2" hasTabularNumbers>
                      {whole(data.spent)}
                    </Text>
                    <Text color="secondary">{against(data, period.to > today, nameOf, whole)}</Text>
                  </div>
                  <BarChart
                    title={`Spent by ${{ week: "day", month: "day", quarter: "week", year: "month" }[period.by]}`}
                    empty="Nothing spent."
                    everyTick={period.by === "week" || period.by === "year"}
                    bars={data.slices.map((s) => {
                      const bills = daily ? s.bills : 0;
                      const rest = s.spent - bills;
                      return {
                        ...sliceName(period.by, s),
                        value: rest,
                        label: bills ? `${money(rest, currency)}, and ${money(bills, currency)} in regular bills` : money(rest, currency),
                      };
                    })}
                  />
                  {data.days > 1 && (
                    <Text color="secondary">
                      {daily && data.inBills > 0
                        ? `${whole((data.spent - data.inBills) / data.days)} a day on average, leaving out ${whole(data.inBills)} of regular bills.`
                        : `${whole(data.spent / data.days)} a day on average.`}
                    </Text>
                  )}
                </div>
              </Card>
            </section>
            <Bills bills={data.bills} currency={currency} />
            {data.weekdays && (
              <section className="flex flex-col gap-3">
                <Heading level={3}>A usual week</Heading>
                <Card padding={4}>
                  <BarChart
                    title="Spent on a usual day"
                    empty="Nothing spent."
                    everyTick
                    resting={top}
                    bars={data.weekdays.map((n, i) => ({
                      name: `on a usual ${WEEKDAYS[i]}`,
                      tick: WEEKDAYS[i].slice(0, 3),
                      value: n,
                      label: money(n, currency),
                    }))}
                  />
                </Card>
              </section>
            )}
            {data.largest.length > 1 && (
              <section className="flex flex-col gap-3">
                <Heading level={3}>Largest payments</Heading>
                <Card padding={0}>
                  <ul className="divide-y divide-border">
                    {data.largest.map((p) => (
                      <Row
                        key={p.id}
                        href={`/money/transactions/${p.id}`}
                        name={p.merchant}
                        note={`${dayLabel(p.day)} · ${nameOf(p.categoryId)}`}
                        amount={whole(-p.amount)}
                      />
                    ))}
                  </ul>
                </Card>
              </section>
            )}
          </div>

          <div className="flex min-w-0 flex-col gap-6">
            {data.categories.length > 0 && (
              <section className="flex flex-col gap-3">
                <Heading level={3}>What it went on</Heading>
                <Card padding={4}>
                  <ul className="flex flex-col gap-4">
                    {data.categories.map((c) => (
                      <li key={c.id ?? "none"} className="flex flex-col gap-1.5">
                        <div className="flex items-baseline justify-between gap-3">
                          <Link color="inherit" href={listOf(period, { category: c.id ?? "none" })}>
                            {nameOf(c.id)}
                          </Link>
                          <Text hasTabularNumbers>{whole(c.spent)}</Text>
                        </div>
                        <div
                          aria-hidden
                          className="h-2 origin-left rounded-r-sm motion-safe:animate-grow-x"
                          style={{ width: `${(c.spent / most) * 100}%`, background: "var(--color-accent)" }}
                        />
                        <Text type="supporting" color="secondary" hasTabularNumbers>
                          {[`${Math.round((c.spent / Math.max(data.spent, c.spent)) * 100)}%`, c.before !== null && moreOrLess(c.spent - c.before, whole)]
                            .filter(Boolean)
                            .join(", ")}
                        </Text>
                      </li>
                    ))}
                  </ul>
                </Card>
              </section>
            )}
            {data.places.length > 0 && (
              <section className="flex flex-col gap-3">
                <Heading level={3}>Where you spent the most</Heading>
                <Card padding={0}>
                  <ul className="divide-y divide-border">
                    {data.places.map((p) => (
                      <Row
                        key={p.merchant}
                        href={listOf(period, { q: p.merchant })}
                        name={p.merchant}
                        note={p.count === 1 ? "Once" : `${p.count} times`}
                        amount={whole(p.spent)}
                      />
                    ))}
                  </ul>
                </Card>
              </section>
            )}
          </div>
        </div>
        </>
      )}
      <div>
        <Link href={listOf(period)}>See every payment in this {period.by}</Link>
      </div>
    </Screen>
  );
}

const EVERY = { month: "Monthly", quarter: "Every 3 months", year: "Yearly" };

/** What comes back by itself, and what it all comes to in a month. */
function Bills({ bills, currency }: { bills: Bill[]; currency: string }) {
  if (!bills.length) return null;
  const total = bills.reduce((sum, b) => sum + monthly(b), 0);
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <Heading level={3}>Regular bills</Heading>
        <Text color="secondary" hasTabularNumbers>
          About {money(total, currency, true)} a month
        </Text>
      </div>
      <Card padding={0}>
        <ul className="divide-y divide-border">
          {bills.map((b) => (
            <Row
              key={`${b.merchant}:${b.last}:${b.amount}`}
              href={`/money/transactions?${new URLSearchParams({ q: b.merchant })}`}
              name={b.merchant}
              note={[
                `${EVERY[b.every]}, due ${dayLabel(b.next).slice(4)}`,
                b.was && `up from ${money(b.was.amount, currency)} in ${monthLabel(monthOf(b.was.until)).split(" ")[0]}`,
              ]
                .filter(Boolean)
                .join(" · ")}
              amount={`${b.varies ? "About " : ""}${money(b.amount, currency, b.varies)}`}
            />
          ))}
        </ul>
      </Card>
    </section>
  );
}

function Row({ href, name, note, amount }: { href: string; name: string; note: string; amount: string }) {
  return (
    <li>
      <NextLink href={href} className="flex min-h-14 items-center justify-between gap-3 px-4 py-2 -outline-offset-2 hover:bg-accent">
        <span className="flex min-w-0 flex-col">
          <Text maxLines={1}>{name}</Text>
          <Text type="supporting" color="secondary" maxLines={1}>
            {note}
          </Text>
        </span>
        <span className="shrink-0">
          <Text hasTabularNumbers>{amount}</Text>
        </span>
      </NextLink>
    </li>
  );
}

/** The payments behind a figure. A month has a filter of its own. */
function listOf(period: Period, more: Record<string, string> = {}) {
  const when: Record<string, string> = period.by === "month" ? { month: monthOf(period.from) } : { from: period.from, to: period.to };
  return `/money/transactions?${new URLSearchParams({ ...more, ...when })}`;
}

/** Easy to tell apart side by side, in light and dark, and with colour blindness. Green is money that's there. */
const COLOURS = ["blue", "red", "purple", "pink", "brown", "indigo", "orange", "cyan"].map((c) => `var(--color-data-categorical-${c})`);
const GREEN = "var(--color-data-categorical-green)";
const GREY = "var(--color-data-neutral)";

/** A category keeps its colour from one period to the next, unless two on show would share it. */
function coloursFor(outs: FlowNode[], order: string[]): Map<string, string> {
  const taken = new Set<string>();
  const colours = new Map<string, string>();
  for (const id of order.filter((id) => outs.some((o) => o.id === id))) {
    const from = order.indexOf(id);
    const free = COLOURS.map((_, i) => COLOURS[(from + i) % COLOURS.length]).find((c) => !taken.has(c)) ?? GREY;
    taken.add(free);
    colours.set(id, free);
  }
  return colours;
}

function flowLabels(
  { period, order }: LoadedInsights,
  { ins, outs }: Flow,
  nameOf: (id: string | null) => string,
  whole: (n: number) => string,
): Record<string, FlowLabel> {
  const colours = coloursFor(outs, order);
  const label = (n: FlowNode, isIn: boolean): Omit<FlowLabel, "amount"> => {
    if (n.kind === "left") return { name: "Left over", colour: GREEN };
    if (n.kind === "before") return { name: "From savings", colour: GREY };
    if (n.kind === "rest") return { name: `${n.of} others`, colour: GREY };
    return {
      name: n.kind === "refund" ? `${nameOf(n.id)} refund` : nameOf(n.id),
      colour: isIn ? GREEN : ((n.id && colours.get(n.id)) ?? GREY),
      href: listOf(period, { category: n.id ?? "none" }),
    };
  };
  return Object.fromEntries([...ins.map((n) => [n, true] as const), ...outs.map((n) => [n, false] as const)].map(([n, isIn]) => [n.key, { ...label(n, isIn), amount: whole(n.amount) }]));
}

/** Under half of what's shown as 1 is no difference to speak of. */
const moreOrLess = (change: number, whole: (n: number) => string) =>
  Math.abs(change) < 0.5 ? "no change" : `${whole(Math.abs(change))} ${change > 0 ? "more" : "less"}`;

/** "$140 less than by this point in the month before. Mostly Food & drink, $90 less." */
function against(
  { period, spent, before, driver }: LoadedInsights,
  running: boolean,
  nameOf: (id: string | null) => string,
  whole: (n: number) => string,
): string {
  if (before === null) return `Nothing earlier to compare this ${period.by} with yet.`;
  const then = running ? `by this point in the ${period.by} before` : `in the ${period.by} before`;
  const change = spent - before;
  if (Math.abs(change) < 0.5) return `The same as ${then}.`;
  const why = driver && Math.abs(driver.change) >= 0.5 ? ` Mostly ${driver.id ? nameOf(driver.id) : "payments without a category"}, ${moreOrLess(driver.change, whole)}.` : "";
  return `${whole(Math.abs(change))} ${change > 0 ? "more" : "less"} than ${then}.${why}`;
}

function sliceName(by: Stretch, { from, to }: { from: string; to: string }): { name: string; tick: string } {
  if (by === "year") return { name: monthLabel(monthOf(from)), tick: monthLabel(monthOf(from)).slice(0, 3) };
  if (by === "quarter") return { name: from === to ? dayLabel(from) : `${dayLabel(from)} to ${dayLabel(to)}`, tick: dayLabel(from).slice(4) };
  return { name: dayLabel(from), tick: by === "week" ? dayLabel(from).slice(0, 3) : dayLabel(from).slice(4) };
}
