import NextLink from "next/link";
import { ChevronRight } from "lucide-react";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { LineChart } from "@/components/charts/line-chart";
import { RangeControl } from "@/components/charts/range-control";
import { Screen } from "@/components/screen";
import { dayLabel } from "@/lib/days";
import { Brokers } from "@/modules/money/components/brokers";
import { RANGES } from "@/modules/money/components/overview-screen";
import { money, percent, signed } from "@/modules/money/format";
import { needsAttention, type Investments } from "@/modules/money/store";

export function InvestmentsScreen({
  data,
  days,
  today,
  timezone,
}: {
  data: Investments;
  days: number;
  today: string;
  timezone: string;
}) {
  const { currency, history, brokers } = data;
  // Out of the way once there is something to look at.
  const first = (!brokers.connected && !data.holdings.length) || needsAttention(brokers, today);
  const tiles = [
    { label: "Gain", value: signed(data.gain, currency, true) },
    { label: "Added", value: signed(data.added, currency, true) },
    { label: "Dividends", value: money(data.dividends, currency, true) },
  ];
  return (
    <Screen wide>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Heading level={1}>Investments</Heading>
        {history.length > 1 && <RangeControl path="/money/investments" value={String(days)} options={RANGES} />}
      </div>
      {first && <Brokers brokers={brokers} today={today} timezone={timezone} />}
      {history.length > 0 && (
        <Card padding={4}>
          <div className="flex flex-col gap-4">
            <Text type="display-2" hasTabularNumbers>
              {money(data.value, currency, true)}
            </Text>
            {history.length > 1 && (
              <>
                <LineChart
                  title="Value of your investments"
                  points={history.map((p) => ({ ...p, label: money(p.value, currency, true) }))}
                />
                <dl className="grid grid-cols-3 gap-4">
                  {tiles.map((t) => (
                    <div key={t.label} className="flex flex-col">
                      <dt>
                        <Text color="secondary">{t.label}</Text>
                      </dt>
                      <dd>
                        <Text type="large" hasTabularNumbers>
                          {t.value}
                        </Text>
                      </dd>
                    </div>
                  ))}
                </dl>
              </>
            )}
          </div>
        </Card>
      )}
      {data.holdings.length > 0 && (
        <section className="flex flex-col gap-3">
          <Heading level={2}>Holdings</Heading>
          <Card padding={0}>
            <ul className="divide-y divide-border">
              {data.holdings.map((h) => (
                <li key={h.id}>
                  <NextLink
                    href={`/money/investments/${h.id}`}
                    className="flex items-center justify-between gap-3 px-4 py-3 -outline-offset-2 hover:bg-accent"
                  >
                    <span className="flex min-w-0 flex-1 flex-col">
                      <Text weight="semibold">{h.symbol}</Text>
                      <Text type="supporting" color="secondary" maxLines={1}>
                        {h.quantity.toLocaleString("en-GB", { maximumFractionDigits: 4 })} at {money(h.price, h.currency)} ·{" "}
                        {h.name}
                      </Text>
                    </span>
                    <span className="flex shrink-0 flex-col items-end">
                      <Text hasTabularNumbers>{money(h.value, currency, true)}</Text>
                      {h.gain !== null && (
                        <Text type="supporting" color="secondary" hasTabularNumbers>
                          {signed(h.gain, currency, true)}
                          {h.gainShare !== null && ` (${percent(h.gainShare)})`}
                        </Text>
                      )}
                    </span>
                    <ChevronRight aria-hidden className="-mr-1 h-4 w-4 shrink-0 text-muted-foreground" />
                  </NextLink>
                </li>
              ))}
            </ul>
          </Card>
        </section>
      )}
      {data.trades.length > 0 && (
        <section className="flex flex-col gap-3">
          <Heading level={2}>Recent trades</Heading>
          <Card padding={0}>
            <ul className="divide-y divide-border">
              {data.trades.map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <Text>
                    {t.side === "buy" ? "Bought" : "Sold"}{" "}
                    {t.quantity.toLocaleString("en-GB", { maximumFractionDigits: 4 })} {t.symbol}
                  </Text>
                  <span className="shrink-0">
                    <Text color="secondary" hasTabularNumbers>
                      {money(t.price, t.currency)} · {dayLabel(t.day)}
                    </Text>
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        </section>
      )}
      {!first && <Brokers brokers={brokers} today={today} timezone={timezone} />}
    </Screen>
  );
}
