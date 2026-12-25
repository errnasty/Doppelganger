import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { IbkrRow } from "@/modules/money/components/ibkr-row";
import { MoomooRow } from "@/modules/money/components/moomoo-row";
import { TigerRow } from "@/modules/money/components/tiger-row";
import type { Brokers as Connections } from "@/modules/money/store";

/** Who the holdings come from. Any mix of brokers adds up to one total. */
export function Brokers({ brokers, today, timezone }: { brokers: Connections; today: string; timezone: string }) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <Heading level={2}>Brokers</Heading>
        <Text color="secondary">
          Connect the ones you use. They update once a day, and this app can only look: it can never buy, sell or move money.
        </Text>
      </div>
      <Card padding={0}>
        <div className="divide-y divide-border">
          <IbkrRow broker={brokers.ibkr} today={today} timezone={timezone} />
          <TigerRow tiger={brokers.tiger} timezone={timezone} />
          <MoomooRow moomoo={brokers.moomoo} timezone={timezone} />
        </div>
      </Card>
    </section>
  );
}
