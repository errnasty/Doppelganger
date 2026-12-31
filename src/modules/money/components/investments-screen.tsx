import { Suspense } from "react";
import { PieChart } from "lucide-react";
import { Button } from "@astryxdesign/core/Button";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { Blank } from "@/components/blank";
import { RangeControl } from "@/components/charts/range-control";
import { Screen } from "@/components/screen";
import { Allocation } from "@/modules/money/components/allocation";
import { Brokers } from "@/modules/money/components/brokers";
import { InvestTabs } from "@/modules/money/components/invest-tabs";
import { RANGES } from "@/modules/money/components/overview-screen";
import {
  AllocationCard,
  CurrencyEffects,
  Deposits,
  Dividends,
  DividendsExpected,
  Gain,
  GainByHolding,
  GainWithCurrency,
  Part,
  Positions,
  Purchases,
  Sales,
} from "@/modules/money/components/portfolio-parts";
import { ReturnCard } from "@/modules/money/components/return-card";
import { money } from "@/modules/money/format";
import { needsAttention, type Investments } from "@/modules/money/store";
import { compareWithIndex, isAbroad, roughAllocation } from "@/modules/money/world";

/** How the portfolio did, what is in it, and what went in and out. */
export function InvestmentsScreen({
  data,
  days,
  today,
  timezone,
  owner,
  sampled,
}: {
  data: Investments;
  days: number;
  today: string;
  timezone: string;
  owner: string;
  /** Sample holdings aren't real, so nothing outside knows them. */
  sampled: boolean;
}) {
  const { currency, history, brokers, holdings } = data;
  // Out of the way once there is something to look at.
  const first = (!brokers.connected && !holdings.length) || needsAttention(brokers, today);
  const costs = holdings.some((h) => h.gain !== null);
  const abroad = isAbroad(data);

  const performance = (
    <>
      <div className="flex flex-col">
        <Text type="display-2" hasTabularNumbers>
          {money(data.value, currency, true)}
        </Text>
        <Text color="secondary">Total value</Text>
      </div>
      {history.length > 1 && (
        <Part title="Return" action={<RangeControl path="/money/investments" value={String(days)} options={RANGES} />}>
          <ReturnCard
            days={history.map((h) => ({ date: h.date, return: h.return }))}
            fall={data.fall}
            currency={currency}
            comparison={compareWithIndex(data)}
          />
        </Part>
      )}
      {costs && (
        <div className="grid items-start gap-8 md:grid-cols-2 [&>*]:min-w-0">
          <Part title="Gain">
            {abroad ? (
              <Suspense fallback={<Gain data={data} effect={undefined} />}>
                <GainWithCurrency data={data} />
              </Suspense>
            ) : (
              <Gain data={data} effect={null} />
            )}
          </Part>
          <Part title="Gain by holding">
            <GainByHolding data={data} />
          </Part>
          {abroad && (
            <Suspense>
              <CurrencyEffects data={data} />
            </Suspense>
          )}
        </div>
      )}
    </>
  );

  const held = (
    <>
      <Part title="Allocation" action={holdings.length > 0 && <Button label="Edit" variant="ghost" size="sm" href="/money/investments/allocation" />}>
        <Suspense fallback={<Allocation slices={roughAllocation(data)} />}>
          <AllocationCard data={data} sampled={sampled} />
        </Suspense>
      </Part>
      {holdings.length > 0 ? (
        <Part title="Positions">
          <Positions data={data} />
        </Part>
      ) : (
        <Blank art="money" icon={PieChart} title="No holdings yet" text="Connect a broker below, and what you hold is listed here with its gain." />
      )}
    </>
  );

  const activity = (
    <>
      <div className="grid items-start gap-8 md:grid-cols-2 [&>*]:min-w-0">
        <Part title="Dividends">
          {sampled || !holdings.length ? (
            <Dividends data={data} />
          ) : (
            <Suspense fallback={<Dividends data={data} />}>
              <DividendsExpected data={data} today={today} />
            </Suspense>
          )}
        </Part>
        <Part title="Deposits">
          <Deposits data={data} />
        </Part>
      </div>
      {(data.purchases.length > 0 || data.sales.length > 0) && (
        <div className="grid items-start gap-8 md:grid-cols-2 [&>*]:min-w-0">
          {data.purchases.length > 0 && (
            <Part title="Purchases">
              <Purchases data={data} />
            </Part>
          )}
          {data.sales.length > 0 && (
            <Part title="Sales">
              <Sales data={data} />
            </Part>
          )}
        </div>
      )}
    </>
  );

  return (
    <Screen wide>
      <Heading level={1}>Investments</Heading>
      {first && <Brokers brokers={brokers} today={today} timezone={timezone} />}
      {history.length > 0 && <InvestTabs owner={owner} performance={performance} holdings={held} activity={activity} />}
      {!first && <Brokers brokers={brokers} today={today} timezone={timezone} />}
    </Screen>
  );
}
