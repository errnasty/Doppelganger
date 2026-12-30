"use client";

import { useState } from "react";
import NextLink from "next/link";
import { ChevronDown, PiggyBank } from "lucide-react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { CheckboxInput } from "@astryxdesign/core/CheckboxInput";
import { Heading } from "@astryxdesign/core/Heading";
import { Link } from "@astryxdesign/core/Link";
import { Text } from "@astryxdesign/core/Text";
import { Blank } from "@/components/blank";
import { BarChart } from "@/components/charts/bar-chart";
import { Collapse } from "@/components/collapse";
import { Roll } from "@/components/roll";
import { Screen } from "@/components/screen";
import { useSave } from "@/components/use-save";
import { sayWithUndo } from "@/lib/ui/undo";
import { cn } from "@/lib/utils";
import { setBudgets } from "@/modules/money/actions";
import { Goals } from "@/modules/money/components/goal-list";
import { money, monthLabel, monthName } from "@/modules/money/format";
import { paceOf } from "@/modules/money/lib/goals";
import { median } from "@/modules/money/lib/insights";
import { ENOUGH_MONTHS, type Cut, type Place } from "@/modules/money/lib/saving";
import type { Saving } from "@/modules/money/store";

const sum = (numbers: number[]) => numbers.reduce((a, b) => a + b, 0);
const EVERY = { month: "a month", quarter: "every 3 months", year: "a year" };

/** What is kept each month, where more of it could be, and how. */
export function SavingsScreen({ data, today, hasAccounts }: { data: Saving; today: string; hasAccounts: boolean }) {
  const { currency, months } = data;
  const whole = (n: number) => money(n, currency, true);
  const open = data.cuts.filter((c) => !c.set);
  const done = data.cuts.filter((c) => c.set);
  // Everything is picked until it's unpicked, so one that turns up later is too.
  const [left, setLeft] = useState<string[]>([]);
  const picked = open.filter((c) => !left.includes(c.id));
  const saves = sum(picked.map((c) => c.saves));
  const { error, pending, save } = useSave();

  function apply() {
    const before = picked.map((c) => ({ id: c.id, usual: c.budget }));
    save(
      () => setBudgets(picked.map((c) => ({ id: c.id, usual: c.target }))),
      () => sayWithUndo(picked.length === 1 ? "Budget set" : `${picked.length} budgets set`, () => setBudgets(before)),
    );
  }

  return (
    <Screen>
      <Heading level={1}>Savings</Heading>
      {error && <Banner status="error" title={error} />}
      {months.length < ENOUGH_MONTHS ? (
        <Blank
          art="money"
          icon={PiggyBank}
          title="Where you could save"
          text={
            hasAccounts
              ? `After ${ENOUGH_MONTHS} full months of payments, this compares your months and shows where you could spend less. To start now, import past months from your bank.`
              : `First, add an account. After ${ENOUGH_MONTHS} full months of payments, this shows where you could spend less.`
          }
          action={
            hasAccounts ? (
              <Button label="Import past months" variant="primary" href="/money/transactions/import" />
            ) : (
              <Button label="Add an account" variant="primary" href="/money/accounts/new" />
            )
          }
        />
      ) : (
        <>
          <Kept data={data} today={today} more={saves} />
          <section className="flex flex-col gap-3">
            <div className="flex flex-col">
              <Heading level={2}>Where you could save</Heading>
              <Text color="secondary">
                {open.length > 0
                  ? "Based on your own better months. Tap one to see how."
                  : done.length > 0
                    ? "Every budget is already at the level of your better months."
                    : "Your months are much alike, so nothing stands out to cut."}
              </Text>
            </div>
            {open.length > 0 && (
              <Card padding={0}>
                <ul className="divide-y divide-border">
                  {open.map((c, i) => (
                    <CutRow
                      key={c.id}
                      cut={c}
                      currency={currency}
                      first={i === 0}
                      picked={!left.includes(c.id)}
                      onPick={(on) => setLeft((was) => (on ? was.filter((id) => id !== c.id) : [...was, c.id]))}
                    />
                  ))}
                </ul>
                <div className="flex flex-col gap-2 border-t border-border p-4">
                  <div className="flex items-baseline justify-between gap-3">
                    <Text color="secondary">You&apos;d save</Text>
                    <Text type="large" weight="semibold" hasTabularNumbers>
                      <Roll name="could-save">{whole(saves)}</Roll> a month
                    </Text>
                  </div>
                  <Button
                    label={picked.length === 1 ? "Set this budget" : `Set these ${picked.length} budgets`}
                    variant="primary"
                    isDisabled={!picked.length}
                    isLoading={pending}
                    onClick={apply}
                  />
                </div>
              </Card>
            )}
            {done.length > 0 && (
              <Text color="secondary" hasTabularNumbers>
                Already in your budgets: {done.map((c) => `${c.name} at ${whole(c.budget ?? c.target)}`).join(", ")}.{" "}
                <Link href="/money/budgets">See how they&apos;re going</Link>
              </Text>
            )}
            {data.unsorted >= 1 && (
              <Text type="supporting" color="secondary" hasTabularNumbers>
                {whole(data.unsorted)} in those months has no category yet, so it isn&apos;t counted here.{" "}
                <Link href="/money/transactions?category=none">Sort it</Link>
              </Text>
            )}
          </section>

          {data.bills.length > 0 && (
            <section className="flex flex-col gap-3">
              <div className="flex flex-col">
                <Heading level={2}>Regular bills to look at</Heading>
                <Text color="secondary">Cancel one you don&apos;t use, or find a cheaper plan, and you save it every month.</Text>
              </div>
              <Card padding={0}>
                <ul className="divide-y divide-border">
                  {data.bills.map((b) => (
                    <li key={`${b.merchant}:${b.amount}`}>
                      <NextLink
                        href={`/money/transactions?${new URLSearchParams({ q: b.merchant })}`}
                        className="flex min-h-14 items-center justify-between gap-3 px-4 py-2 -outline-offset-2 hover:bg-accent"
                      >
                        <span className="flex min-w-0 flex-col">
                          <Text maxLines={1}>{b.merchant}</Text>
                          <Text type="supporting" color="secondary" hasTabularNumbers>
                            {money(b.amount, currency)} {EVERY[b.every]}
                            {b.was && `, up from ${money(b.was.amount, currency)}`}
                          </Text>
                        </span>
                        <span className="shrink-0">
                          <Text hasTabularNumbers>{whole(b.aMonth * 12)} a year</Text>
                        </span>
                      </NextLink>
                    </li>
                  ))}
                </ul>
              </Card>
            </section>
          )}
        </>
      )}

      {hasAccounts && (
        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <Heading level={2}>What you&apos;re saving for</Heading>
            <Button label="Add goal" variant="ghost" className="-mr-3" href="/money/goals/new" />
          </div>
          {data.goals.length ? (
            <Goals goals={data.goals} today={today} />
          ) : (
            <Text color="secondary">Give what you save somewhere to go: a trip, a new laptop or a rainy day.</Text>
          )}
        </section>
      )}
    </Screen>
  );
}

/** What is left in a usual month, and what it would be with the picked budgets. */
function Kept({ data, today, more }: { data: Saving; today: string; more: number }) {
  const { currency, kept } = data;
  const whole = (n: number) => money(n, currency, true);
  if (!kept) {
    return (
      <Card padding={4}>
        <Text color="secondary">
          No income on record yet, so this can&apos;t say what you keep each month. <Link href="/money/transactions/import">Import</Link> the account your
          salary goes to.
        </Text>
      </Card>
    );
  }
  const usual = Math.round(median(kept.map((m) => m.amount)));
  // In another currency they can't simply be added up.
  const goals = sum(data.goals.filter((g) => g.currency === currency).map((g) => Math.ceil(paceOf(g, today).aMonth ?? 0)));
  return (
    <section aria-label="What you keep each month">
      <Card padding={4}>
        <div className="flex flex-col gap-4">
          <div className="flex flex-col">
            <Text color="secondary">{usual < 0 ? "In a usual month, you spend this much more than comes in" : "In a usual month, you keep"}</Text>
            <Text type="display-2" hasTabularNumbers>{whole(Math.abs(usual))}</Text>
            {more > 0 && (
              <Text hasTabularNumbers>
                With the budgets below, {usual + more < 0 ? "it would be" : "you'd keep"} about {whole(Math.abs(usual + more))}.
              </Text>
            )}
            {goals > 0 && (
              <Text color="secondary" hasTabularNumbers>
                Your savings goals need {whole(goals)} a month.
              </Text>
            )}
          </div>
          <BarChart
            title="Kept in each month"
            empty="Nothing left over in these months."
            everyTick
            bars={kept.map((m) => ({
              name: monthLabel(m.month),
              tick: monthLabel(m.month).slice(0, 3),
              value: m.amount,
              label: m.amount < 0 ? `${whole(-m.amount)} more spent than came in` : `${whole(m.amount)} kept`,
            }))}
          />
        </div>
      </Card>
    </section>
  );
}

function CutRow({ cut: c, currency, first, picked, onPick }: { cut: Cut; currency: string; first: boolean; picked: boolean; onPick: (on: boolean) => void }) {
  const [open, setOpen] = useState(first);
  const whole = (n: number) => money(n, currency, true);
  const best = c.best.months.map(monthName).join(" and ");
  return (
    <li>
      <div className="flex items-center gap-3 pl-4 pr-3">
        <CheckboxInput label={`Save on ${c.name}`} isLabelHidden value={picked} onChange={onPick} />
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="group flex min-h-16 min-w-0 flex-1 items-center justify-between gap-3 py-3 text-left">
          <span className="flex min-w-0 flex-col">
            <span className="flex items-center gap-1">
              <Text maxLines={1}>{c.name}</Text>
              <ChevronDown aria-hidden className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:text-foreground", open && "rotate-180")} />
            </span>
            <Text type="supporting" color="secondary" hasTabularNumbers>
              {whole(c.usual)} down to {whole(c.target)}
            </Text>
          </span>
          <span className={cn("shrink-0 transition-opacity", !picked && "opacity-50")}>
            <Text weight="semibold" hasTabularNumbers>{whole(c.saves)}</Text>
          </span>
        </button>
      </div>
      <Collapse open={open}>
        <div className="flex flex-col gap-3 px-4 pb-4">
          <Text color="secondary" hasTabularNumbers>
            A usual month is {whole(c.usual)}. You&apos;ve done it for {c.best.months.length > 1 && "about "}
            {whole(c.best.spent)}, in {best}.
          </Text>
          {c.places.length > 0 && (
            <ul aria-label={`Where ${c.name} goes`} className="flex flex-col gap-2 rounded-md bg-muted p-3">
              {c.places.map((p) => (
                <li key={p.merchant} className="flex flex-col">
                  <Text maxLines={1}>{p.merchant}</Text>
                  <Text type="supporting" color="secondary" hasTabularNumbers>
                    {howOften(p)}, about {whole(p.each)} each.
                    {p.onceLess !== null && ` Once less a week saves ${whole(p.onceLess)} a month.`}
                  </Text>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Collapse>
    </li>
  );
}

function howOften({ times }: Place): string {
  const n = Math.round(times);
  if (n === 2) return "About twice a month";
  if (n > 2) return `About ${n} times a month`;
  return times >= 0.75 ? "About once a month" : "Now and then";
}
