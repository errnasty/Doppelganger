import { Suspense } from "react";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { Figures, type FigureItem } from "@/components/figures";
import { Screen } from "@/components/screen";
import { fullDay } from "@/lib/days";
import { ChartWaiting, FactsWaiting, MarketChart, MarketFacts } from "@/modules/money/components/market";
import { OwnCost } from "@/modules/money/components/own-cost";
import { brokerOf, PriceChart } from "@/modules/money/components/price-chart";
import { money, percent, signed } from "@/modules/money/format";
import { shares } from "@/modules/money/lib/holding";
import type { Span } from "@/modules/money/lib/market/facts";
import type { Holding } from "@/modules/money/store";

/** One stock or fund: what it is worth, how its price moved, and what was done with it. */
export function HoldingScreen({
  holding: h,
  market,
}: {
  holding: Holding;
  /** Left out for sample data, whose holdings aren't real. */
  market?: { span: Span; today: string; timezone: string };
}) {
  const { currency, priceCurrency } = h;
  const figures: [string, string | null, string?][] = [
    ["Shares", shares(h.quantity)],
    ["Price", money(h.price, priceCurrency), `On ${fullDay(h.day)}`],
    ["Average cost", known(h.averageCost, (v) => money(v, priceCurrency))],
    ["Paid in total", known(h.cost, (v) => money(v, currency, true))],
    ["Share of your holdings", known(h.share, (v) => `${(v * 100).toFixed(1)}%`)],
    ["Held since", known(h.since, fullDay)],
    ["Dividends after tax", h.payments.length ? money(h.dividends, currency) : null],
    ["Gain with dividends", known(h.withDividends, (v) => signed(v, currency, true))],
    ["Trading fees", h.fees ? money(h.fees, priceCurrency) : null],
  ];
  return (
    <Screen wide>
      <div className="flex flex-col gap-1">
        <Heading level={1}>{h.symbol}</Heading>
        <Text color="secondary">{[h.name, h.account].filter(Boolean).join(" · ")}</Text>
      </div>

      <Card padding={4}>
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <Text type="display-2" hasTabularNumbers>
              {money(h.value, currency, true)}
            </Text>
            {h.gain !== null && (
              <Text hasTabularNumbers>
                {signed(h.gain, currency, true)}
                {h.gainShare !== null && ` (${percent(h.gainShare)})`} on what you paid
              </Text>
            )}
            {h.change && (
              <Text color="secondary" hasTabularNumbers>
                {signed(h.change.amount, currency, true)} ({percent(h.change.share)}) since {fullDay(h.change.since)}
              </Text>
            )}
          </div>
          {market ? (
            <Suspense fallback={<ChartWaiting />}>
              <MarketChart holding={h} span={market.span} today={market.today} />
            </Suspense>
          ) : (
            <PriceChart holding={h} />
          )}
        </div>
      </Card>

      {h.costFrom !== "broker" && (
        <Card padding={4}>
          <OwnCost
            key={h.costFrom}
            id={h.id}
            broker={brokerOf(h.account)}
            currency={h.priceCurrency}
            average={h.averageCost}
            entered={h.costFrom === "person"}
          />
        </Card>
      )}

      <Card padding={4}>
        <Figures
          items={figures.flatMap(([label, value, note]): FigureItem[] => (value === null ? [] : [{ label, value, note }]))}
        />
      </Card>

      {market && (
        <Suspense fallback={<FactsWaiting />}>
          <MarketFacts holding={h} today={market.today} timezone={market.timezone} />
        </Suspense>
      )}

      <div className="grid items-start gap-6 md:grid-cols-2 [&>*]:min-w-0">
        <section className="flex flex-col gap-3">
          <Heading level={2}>Your trades</Heading>
          {h.trades.length === 0 ? (
            <Text color="secondary">None in the last year, which is as far back as {brokerOf(h.account, false)} is asked.</Text>
          ) : (
            <Card padding={0}>
              <ul className="divide-y divide-border">
                {h.trades.map((t) => (
                  <Row
                    key={t.id}
                    title={`${t.side === "buy" ? "Bought" : "Sold"} ${shares(t.quantity)}`}
                    note={fullDay(t.day)}
                    value={`at ${money(t.price, t.currency)}`}
                    more={t.fee ? `${money(t.fee, t.currency)} fee` : null}
                  />
                ))}
              </ul>
            </Card>
          )}
        </section>
        <section className="flex flex-col gap-3">
          <Heading level={2}>Your dividends</Heading>
          {h.payments.length === 0 ? (
            <Text color="secondary">None paid to you in the last year.</Text>
          ) : (
            <Card padding={0}>
              <ul className="divide-y divide-border">
                {h.payments.map((p) => (
                  <Row
                    key={p.day}
                    title={fullDay(p.day)}
                    value={money(p.paid + p.tax, currency)}
                    more={p.tax ? `${money(Math.abs(p.tax), currency)} tax taken` : null}
                  />
                ))}
              </ul>
            </Card>
          )}
        </section>
      </div>
    </Screen>
  );
}

const known = <T,>(value: T | null, write: (v: T) => string) => (value === null ? null : write(value));

function Row({ title, note, value, more }: { title: string; note?: string; value: string; more?: string | null }) {
  return (
    <li className="flex items-center justify-between gap-3 px-4 py-3">
      <span className="flex min-w-0 flex-col">
        <Text>{title}</Text>
        {note && (
          <Text type="supporting" color="secondary">
            {note}
          </Text>
        )}
      </span>
      <span className="flex shrink-0 flex-col items-end">
        <Text hasTabularNumbers>{value}</Text>
        {more && (
          <Text type="supporting" color="secondary" hasTabularNumbers>
            {more}
          </Text>
        )}
      </span>
    </li>
  );
}
