import { cache } from "react";
import { CircleCheck, TriangleAlert } from "lucide-react";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { Link } from "@astryxdesign/core/Link";
import { Skeleton } from "@astryxdesign/core/Skeleton";
import { Text } from "@astryxdesign/core/Text";
import { LineChart } from "@/components/charts/line-chart";
import { RangeControl } from "@/components/charts/range-control";
import { Figures, type FigureItem } from "@/components/figures";
import { Meter } from "@/components/meter";
import { addDays, fullDay } from "@/lib/days";
import { money, percent } from "@/modules/money/format";
import { priceHistory } from "@/modules/money/lib/holding";
import { check, moves, placeInYear, SPANS, yearOfDividends, type Span } from "@/modules/money/lib/market/facts";
import { loadMarket } from "@/modules/money/lib/market/store";
import type { Holding } from "@/modules/money/store";
import { brokerOf, PriceChart } from "./price-chart";

// What Yahoo Finance adds to a holding. It arrives after the rest of the
// screen, which has everything it needs without it.

/** Once for both parts of the screen. */
const ask = cache((symbol: string, currency: string, day: string, price: number) => loadMarket({ symbol, currency, day, price }));

async function lookUp(h: Holding) {
  const market = await ask(h.symbol, h.priceCurrency, h.day, h.price);
  if (market.state !== "found") return market;
  const agreed = check(market.listing.closes, h.day, h.price);
  return { ...market, agreed };
}

const SPAN_OPTIONS = [
  { value: "3m", label: "3 months" },
  { value: "1y", label: "Year" },
  { value: "5y", label: "5 years" },
];

/** Its price over months or years, or the broker's own days when Yahoo can't be used. */
export async function MarketChart({ holding: h, span, today }: { holding: Holding; span: Span; today: string }) {
  const market = await lookUp(h);
  if (market.state !== "found" || market.agreed?.agrees === "no") return <PriceChart holding={h} />;
  const from = addDays(today, -SPANS[span]);
  const closes = market.listing.closes.filter(([day]) => day >= from);
  if (closes.length < 2) return <PriceChart holding={h} />;
  const points = priceHistory(
    closes.map(([day, price]) => ({ day, price })),
    h.trades.filter((t) => t.day >= closes[0][0]),
    h.priceCurrency,
  );
  const notes = [
    h.averageCost !== null && "The dashed line is your average cost.",
    points.some((p) => p.marked) && "Circles are days you traded.",
    "Prices from Yahoo Finance.",
  ];
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Heading level={3} accessibilityLevel={2}>
          Price in {h.priceCurrency}
        </Heading>
        <RangeControl path={`/money/investments/${h.id}`} param="span" value={span} options={SPAN_OPTIONS} />
      </div>
      <LineChart title={`Price of ${h.symbol}`} points={points} level={h.averageCost ?? undefined} />
      <Text type="supporting" color="secondary">
        {notes.filter(Boolean).join(" ")}
      </Text>
    </div>
  );
}

export const ChartWaiting = () => <Skeleton height={240} />;
export const FactsWaiting = () => <Skeleton height={280} />;

/** What the market says about it, and whether Yahoo and the broker agree. */
export async function MarketFacts({ holding: h, today, timezone }: { holding: Holding; today: string; timezone: string }) {
  const market = await lookUp(h);
  const broker = brokerOf(h.account, false);
  const price = (n: number) => money(n, h.priceCurrency);

  if (market.state === "unreachable") {
    return <Without>Yahoo Finance isn’t answering right now, so only {broker}’s figures are here. Open this again in a few minutes.</Without>;
  }
  if (market.state === "unknown") {
    return <Without>Yahoo Finance has nothing with this symbol, currency and price, so only {broker}’s figures are here.</Without>;
  }
  const { listing: l, agreed } = market;
  if (agreed?.agrees === "no") {
    return (
      <Without>
        On {fullDay(agreed.day)} Yahoo Finance had {l.yahoo} at {price(agreed.price)}, but {broker} had it at {price(h.price)}. One of them may be out of
        date, so Yahoo’s figures are left out.
      </Without>
    );
  }
  const paid = yearOfDividends(l, today);
  const place = placeInYear(l);
  const at = new Date(l.at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: timezone });
  const figures: FigureItem[] = [
    { label: "Latest price", value: price(l.price), note: at },
    ...(l.dayChange === null ? [] : [{ label: "Last trading day", value: percent(l.dayChange) }]),
    ...moves(l, today).map((m) => ({ label: m.label, value: percent(m.share) })),
    { label: "Dividends in a year", value: paid.paid ? `${(paid.share * 100).toFixed(1)}%` : "None", note: paid.paid ? `${price(paid.paid)} a share` : null },
  ];
  const about = [l.kind, l.exchange, l.sector, l.industry].filter(Boolean).join(" · ");
  return (
    <section className="flex flex-col gap-3">
      <Heading level={2}>In the market</Heading>
      <Card padding={4}>
        <div className="flex flex-col gap-5">
          <div className="flex flex-col">
            {l.name && <Text weight="semibold">{l.name}</Text>}
            <Text color="secondary">{about}</Text>
          </div>
          <Figures items={figures} />
          {place !== null && (
            <div className="flex flex-col gap-1.5">
              <Text color="secondary">Between its lowest and highest in a year</Text>
              <Meter label="Price between its lowest and highest in 52 weeks" value={place} colour="var(--color-accent)" />
              <div className="flex justify-between gap-3">
                <Text type="supporting" hasTabularNumbers>
                  {price(l.low!)}
                </Text>
                <Text type="supporting" hasTabularNumbers>
                  {price(l.high!)}
                </Text>
              </div>
            </div>
          )}
          <div className="flex flex-col gap-1">
            {agreed && (
              <p className="flex items-start gap-2">
                {agreed.agrees === "yes" ? (
                  <CircleCheck aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                ) : (
                  <TriangleAlert aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
                )}
                <Text>
                  {agreed.agrees === "yes"
                    ? `Yahoo Finance and ${broker} agree on the price for ${fullDay(agreed.day)}.`
                    : `For ${fullDay(agreed.day)}, Yahoo Finance had ${price(agreed.price)}, ${percent(agreed.off)} against ${broker}’s ${price(h.price)}.`}
                </Text>
              </p>
            )}
            <Text type="supporting" color="secondary">
              Your value and gain use {broker}’s price. Changes leave out dividends, and prices can be delayed.{" "}
              <Link href={`https://finance.yahoo.com/quote/${encodeURIComponent(l.yahoo)}`} isExternalLink>
                {l.yahoo} on Yahoo Finance
              </Link>
            </Text>
          </div>
        </div>
      </Card>
    </section>
  );
}

function Without({ children }: { children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <Heading level={2}>In the market</Heading>
      <Text color="secondary">{children}</Text>
    </section>
  );
}
