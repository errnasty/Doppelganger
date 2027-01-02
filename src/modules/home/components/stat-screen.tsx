import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { Link } from "@astryxdesign/core/Link";
import { Text } from "@astryxdesign/core/Text";
import { LineChart } from "@/components/charts/line-chart";
import { Screen } from "@/components/screen";
import { WhenBodyWakes } from "@/components/when-body-wakes";
import { topAdults } from "@/modules/home/lib/world/ranks";
import type { StatPage } from "@/modules/home/queries";
import { PersonForm } from "./person-form";
import { StatFigures } from "./stat-figures";
import { STATS } from "./stats";

/** One stat on a screen of its own. `children` is what can be set for it. */
export function StatScreen({ data, children }: { data: StatPage; children?: React.ReactNode }) {
  const { label } = STATS.find((s) => s.id === data.id)!;
  return (
    <Screen>
      {data.late && <WhenBodyWakes asked={Date.now()} />}
      <Heading level={1}>{label}</Heading>
      {data.known ? <StatNumber data={data} /> : <PersonForm known={null} />}
      {children}
      {data.part && (
        <section className="flex flex-col gap-3">
          <Heading level={2}>Breakdown</Heading>
          <StatFigures part={data.part} body={data.body} />
        </section>
      )}
    </Screen>
  );
}

/** The number out of 100, where it stands, and how it got there. */
function StatNumber({ data: { id, value, share, note, previous, history } }: { data: StatPage }) {
  const { label, colour } = STATS.find((s) => s.id === id)!;
  const change = value !== null && previous !== null ? value - previous : null;
  return (
    <Card padding={4}>
      <div className="flex flex-col gap-3">
        {value === null ? (
          <Text type="large">{note}</Text>
        ) : (
          <div className="flex items-baseline gap-3">
            <Text type="display-1" hasTabularNumbers>{value}</Text>
            <div className="flex flex-col">
              <Text color="secondary" hasTabularNumbers>{topAdults(share!)}</Text>
              {change !== null && (
                <Text type="supporting" color="secondary" hasTabularNumbers>
                  {change === 0 ? "Same as last week" : `${change > 0 ? "+" : "−"}${Math.abs(change)} since last week`}
                </Text>
              )}
            </div>
          </div>
        )}
        {history.length > 1 && <LineChart title={`${label}, last 12 weeks`} points={history} range={[0, 100]} colour={colour} level={50} />}
        <Text type="supporting" color="secondary">
          50 is the middle adult. <Link href="/home/rank">World rank</Link>
        </Text>
      </div>
    </Card>
  );
}

/** Knowledge, inside Study. */
export function KnowledgeSection({ data }: { data: StatPage }) {
  return (
    <section className="flex flex-col gap-3">
      <Heading level={2}>Knowledge</Heading>
      {data.known ? <StatNumber data={data} /> : <PersonForm known={null} />}
      {data.part && <StatFigures part={data.part} body={null} />}
    </section>
  );
}
