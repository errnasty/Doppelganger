import NextLink from "next/link";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { BarChart } from "@/components/charts/bar-chart";
import { SymbolArt } from "@/components/symbols/symbol-art";
import { fullDay } from "@/lib/days";
import { cn } from "@/lib/utils";
import { Allocation } from "@/modules/money/components/allocation";
import { Facts, toneOf, type Fact } from "@/modules/money/components/facts";
import { ShowMore } from "@/modules/money/components/show-more";
import { money, monthLabel, percent, signed } from "@/modules/money/format";
import { shares } from "@/modules/money/lib/holding";
import type { Investments } from "@/modules/money/store";
import { allocationOf, loadCurrencyEffect, loadExpectedDividends, loadTypes, type CurrencyEffect } from "@/modules/money/world";

type Data = { data: Investments };

/** Everything held that has a known cost, added up. */
const known = (data: Investments) => data.holdings.filter((h) => h.gain !== null);
const sumOf = <T,>(rows: T[], f: (r: T) => number) => rows.reduce((sum, r) => sum + f(r), 0);

export function Part({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex min-h-8 flex-wrap items-center justify-between gap-3">
        <Heading level={2}>{title}</Heading>
        {action}
      </div>
      {children}
    </section>
  );
}

// ------------------------------------------------------------- performance

/** `effect` is what exchange rates did: undefined while it is being looked up, null when everything is in one currency. */
export function Gain({ data, effect }: Data & { effect: CurrencyEffect | null | undefined }) {
  const { currency } = data;
  const rows = known(data);
  const cost = sumOf(rows, (h) => h.cost!) - (effect?.total ?? 0);
  const price = sumOf(rows, (h) => h.gain!);
  const dividends = sumOf(rows, (h) => h.dividends);
  const total = price + dividends + (effect?.total ?? 0);
  const whole = (n: number) => signed(n, currency, true);
  const items: Fact[] = [
    { label: "Cost", value: money(cost, currency, true) },
    { label: "Price change", value: whole(price), change: price },
    { label: "Dividends", value: whole(dividends), change: dividends },
    ...(effect === null ? [] : [{ label: "Currency effect", value: effect ? whole(effect.total) : "…", change: effect?.total }]),
    {
      label: "Total gain",
      value: effect === undefined ? "…" : `${whole(total)}${cost > 0 ? ` (${percent(total / cost)})` : ""}`,
      change: effect === undefined ? null : total,
      strong: true,
    },
  ];
  return (
    <Card padding={4}>
      <Facts items={items} />
      {rows.length < data.holdings.length && (
        <Note>
          Without {data.holdings.filter((h) => h.gain === null).map((h) => h.symbol).join(", ")}, whose cost isn’t known.
        </Note>
      )}
    </Card>
  );
}

export const GainWithCurrency = async ({ data }: Data) => <Gain data={data} effect={await loadCurrencyEffect(data)} />;

/** One bar a holding, right of the line for a gain and left of it for a loss. */
export function GainByHolding({ data }: Data) {
  const rows = known(data).sort((a, b) => b.total! - a.total!);
  const low = Math.min(0, ...rows.map((h) => h.total!));
  const span = Math.max(0, ...rows.map((h) => h.total!)) - low || 1;
  const zero = (-low / span) * 100;
  return (
    <Card padding={4}>
      <ul className="flex flex-col gap-1">
        {rows.map((h) => {
          const width = (Math.abs(h.total!) / span) * 100;
          const down = h.total! < 0;
          return (
            <li key={h.id} className="grid min-h-9 grid-cols-[4rem_minmax(0,1fr)_4.75rem] items-center gap-3">
              <span className="truncate font-semibold">{h.symbol}</span>
              <span aria-hidden className="relative h-4">
                <span className="absolute -inset-y-2.5 w-px bg-border" style={{ left: `${zero}%` }} />
                <span
                  className={cn("absolute inset-y-0 overflow-hidden motion-safe:animate-grow-x", down ? "origin-right rounded-l bg-destructive" : "origin-left rounded-r bg-success")}
                  style={{ left: `${down ? zero - width : zero}%`, width: `${width}%` }}
                >
                  <SymbolArt art={{ kind: "fill" }} once={`gain-${h.id}`} className="absolute inset-0 h-full text-card" />
                </span>
              </span>
              <span className="text-right tabular-nums">{signed(h.total!, data.currency, true)}</span>
            </li>
          );
        })}
      </ul>
      <Note>Price and dividends.</Note>
    </Card>
  );
}

/** By currency, when there is more to say than the one row under Gain. */
export async function CurrencyEffects({ data }: Data) {
  const { by, total, unknown } = await loadCurrencyEffect(data);
  if (by.length < 2 && !unknown.length) return null;
  const names = new Intl.DisplayNames("en", { type: "currency" });
  const whole = (n: number) => signed(n, data.currency, true);
  return (
    <Part title="Currency effect">
      <Card padding={4}>
        {by.length > 0 && (
          <Facts
            items={[
              ...by.map((c) => ({ label: names.of(c.currency) ?? c.currency, value: whole(c.amount), change: c.amount })),
              ...(by.length > 1 ? [{ label: "Total", value: whole(total), change: total, strong: true }] : []),
            ]}
          />
        )}
        {unknown.length > 0 && <Note>Without {unknown.join(", ")}: the first purchases or their exchange rates aren’t known.</Note>}
      </Card>
    </Part>
  );
}

// ---------------------------------------------------------------- holdings

export const AllocationCard = async ({ data, sampled }: Data & { sampled: boolean }) => (
  <Allocation slices={allocationOf(data, await loadTypes(data, sampled))} />
);

export function Positions({ data }: Data) {
  return (
    <Card padding={0}>
      <ul className="divide-y divide-border">
        {data.holdings.map((h) => (
          <li key={h.id}>
            <NextLink href={`/money/investments/${h.id}`} className="flex flex-col gap-0.5 px-4 py-3 -outline-offset-2 hover:bg-accent">
              <span className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 truncate font-semibold">{h.symbol}</span>
                <span className="shrink-0 font-semibold tabular-nums">{money(h.value, data.currency, true)}</span>
              </span>
              <span className="flex items-baseline justify-between gap-3 text-sm text-muted-foreground">
                <span className="min-w-0 truncate">{h.name}</span>
                {h.total !== null && (
                  <span className={cn("shrink-0 tabular-nums", toneOf(h.total))}>
                    {signed(h.total, data.currency, true)}
                    {h.totalShare !== null && ` (${percent(h.totalShare)})`}
                  </span>
                )}
              </span>
              <span className="text-sm tabular-nums text-muted-foreground">
                {shares(h.quantity)} at {money(h.price, h.currency)}
                {h.dividends !== 0 && ` · ${money(h.dividends, data.currency, true)} dividends`}
              </span>
            </NextLink>
          </li>
        ))}
      </ul>
    </Card>
  );
}

// ---------------------------------------------------------------- activity

/** Twelve months as bars, and figures below them. */
function Months({ title, months, currency, empty, children }: { title: string; months: { month: string; amount: number }[]; currency: string; empty: string; children?: React.ReactNode }) {
  return (
    <Card padding={4}>
      <div className="flex flex-col gap-4">
        <BarChart
          title={title}
          empty={empty}
          everyTick
          resting={Math.max(0, months.findLastIndex((m) => m.amount > 0))}
          bars={months.map((m) => ({
            name: monthLabel(m.month),
            tick: monthLabel(m.month)[0],
            value: m.amount,
            label: money(m.amount, currency, true),
          }))}
        />
        {children}
      </div>
    </Card>
  );
}

const lastTwelve = (months: { amount: number }[], currency: string): Fact => ({
  label: "Last 12 months",
  value: money(sumOf(months, (m) => m.amount), currency, true),
});

export function Dividends({ data, expected, without }: Data & { expected?: Fact[]; without?: string[] }) {
  const { dividends, currency } = data;
  return (
    <Months title="Dividends by month" months={dividends} currency={currency} empty="No dividends in the last 12 months.">
      <Facts items={[lastTwelve(dividends, currency), ...(expected ?? [])]} />
      {expected && without && without.length > 0 && <Note>The estimate is without {without.join(", ")}: Yahoo Finance doesn’t list them.</Note>}
    </Months>
  );
}

export async function DividendsExpected({ data, today }: Data & { today: string }) {
  const { year, next, unknown } = await loadExpectedDividends(data, today);
  const whole = (n: number) => money(n, data.currency, true);
  return (
    <Dividends
      data={data}
      expected={
        next
          ? [
              { label: "Next 12 months, estimated", value: whole(year) },
              { label: "Next expected", value: `${next.symbol}, ${monthLabel(next.month)}, ${whole(next.amount)}` },
            ]
          : undefined
      }
      without={unknown}
    />
  );
}

export function Deposits({ data }: Data) {
  const { deposits, currency } = data;
  const total = sumOf(deposits, (m) => m.amount);
  return (
    <Months title="Deposits by month" months={deposits} currency={currency} empty="No deposits in the last 12 months.">
      {total !== 0 && <Facts items={[lastTwelve(deposits, currency), { label: "Monthly average", value: money(total / 12, currency, true) }]} />}
    </Months>
  );
}

export function Purchases({ data }: Data) {
  return (
    <ShowMore what="purchases">
      {data.purchases.map((p) => (
        <Trade
          key={p.id}
          symbol={p.symbol}
          note={`${shares(p.quantity)} at ${money(p.price, p.currency)}`}
          day={p.day}
          value={p.since === null ? null : percent(p.since)}
          change={p.since}
        />
      ))}
    </ShowMore>
  );
}

export function Sales({ data }: Data) {
  const { sales, currency } = data;
  const made = sales.filter((s) => s.gain !== null);
  const total = sumOf(made, (s) => s.gain!);
  return (
    <div className="flex flex-col gap-3">
      <ShowMore what="sales">
        {sales.map((s) => (
          <Trade
            key={s.id}
            symbol={s.symbol}
            note={`${shares(s.quantity)} at ${money(s.price, s.currency)}`}
            day={s.day}
            value={s.own === null ? "Cost unknown" : s.gain === null ? signed(s.own, s.currency, true) : signed(s.gain, currency, true)}
            change={s.own}
          />
        ))}
      </ShowMore>
      {made.length > 0 && (
        <Card padding={4}>
          <Facts items={[{ label: "Realised gain", value: signed(total, currency, true), change: total, strong: true }]} />
        </Card>
      )}
    </div>
  );
}

function Trade({ symbol, note, day, value, change }: { symbol: string; note: string; day: string; value: string | null; change: number | null }) {
  return (
    <li className="flex items-center justify-between gap-3 px-4 py-3">
      <span className="flex min-w-0 flex-col">
        <span className="truncate font-semibold">{symbol}</span>
        <span className="text-sm tabular-nums text-muted-foreground">{note}</span>
      </span>
      <span className="flex shrink-0 flex-col items-end">
        {value && <span className={cn("tabular-nums", change === null ? "text-muted-foreground" : toneOf(change))}>{value}</span>}
        <span className="text-sm text-muted-foreground">{fullDay(day)}</span>
      </span>
    </li>
  );
}

const Note = ({ children }: { children: React.ReactNode }) => <p className="mt-3 text-sm text-muted-foreground">{children}</p>;
