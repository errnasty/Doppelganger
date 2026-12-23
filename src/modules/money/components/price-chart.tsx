import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { LineChart } from "@/components/charts/line-chart";
import { fullDay } from "@/lib/days";
import type { Holding } from "@/modules/money/store";

/** Broker accounts are named after the broker, unless someone renamed theirs. */
export const brokerOf = (account: string | null | undefined, starts = true) =>
  /^(IBKR|Tiger|moomoo)\b/.exec(account ?? "")?.[0] ?? (starts ? "Your broker" : "your broker");

/** Its price on the days the broker reported, and those it was traded on. */
export function PriceChart({ holding: h }: { holding: Holding }) {
  if (h.prices.length < 2) {
    return <Text color="secondary">A chart of its price starts here once {brokerOf(h.account, false)} has reported a second day.</Text>;
  }
  const earlier = h.prices.some((p) => p.date < h.reportedFrom);
  const notes = [
    h.averageCost !== null && "The dashed line is your average cost.",
    h.prices.some((p) => p.marked) && "Circles are days you traded.",
    earlier && `Before ${fullDay(h.reportedFrom)} the line only joins the prices you traded at.`,
  ].filter(Boolean);
  return (
    <div className="flex flex-col gap-2">
      <Heading level={3} accessibilityLevel={2}>
        Price in {h.priceCurrency}
      </Heading>
      <LineChart title={`Price of ${h.symbol}`} points={h.prices} level={h.averageCost ?? undefined} />
      {notes.length > 0 && (
        <Text type="supporting" color="secondary">
          {notes.join(" ")}
        </Text>
      )}
    </div>
  );
}
