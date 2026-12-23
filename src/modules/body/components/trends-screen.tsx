import { ChartLine } from "lucide-react";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { LineChart } from "@/components/charts/line-chart";
import { RangeControl } from "@/components/charts/range-control";
import { Blank } from "@/components/blank";
import { Screen } from "@/components/screen";
import type { Trends } from "@/lib/vitals/types";

const UNITS: Record<string, (v: number) => string> = {
  sleep_duration_7d: (v) => `${Math.floor(v / 3600)}h ${String(Math.round((v % 3600) / 60)).padStart(2, "0")}m`,
  hrv_baseline: (v) => `${v.toFixed(0)} ms`,
  vo2max_trend: (v) => v.toFixed(1),
  weight_trend: (v) => `${v.toFixed(1)} kg`,
  steps_7d: (v) => Math.round(v).toLocaleString("en-GB"),
};

export function TrendsScreen({ trends }: { trends: Trends }) {
  const charts = [
    ...(trends.score.length > 1
      ? [{ key: "score", label: "Readiness", latest: String(Math.round(trends.score.at(-1)!.value)), points: trends.score }]
      : []),
    ...trends.series
      .filter((s) => s.points.length > 1)
      .map((s) => ({ key: s.metric, label: s.label, latest: s.latest, points: s.points })),
  ];
  return (
    <Screen wide>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Heading level={1}>Trends</Heading>
        {charts.length > 0 && (
          <RangeControl
            path="/body/trends"
            value={String(trends.days)}
            options={[
              { value: "30", label: "Month" },
              { value: "90", label: "3 months" },
              { value: "365", label: "Year" },
            ]}
          />
        )}
      </div>
      {charts.length === 0 && (
        <Blank
          icon={ChartLine}
          title="How you’re changing goes here"
          text="Pace, heart rate, sleep and more, drawn over time. The first lines appear after a few days of activities."
          action={<Button label="Bring in workouts" variant="primary" href="/body" />}
        />
      )}
      <div className="grid gap-4 md:grid-cols-2">
        {charts.map((c) => {
          const read = UNITS[c.key] ?? ((v: number) => String(Math.round(v)));
          // Sleep is held in seconds; an axis in hours can be read.
          const scale = c.key === "sleep_duration_7d" ? 1 / 3600 : 1;
          return (
            <Card key={c.key} padding={4}>
              <div className="flex flex-col gap-3">
                <div className="flex items-baseline justify-between gap-3">
                  <Heading level={3} accessibilityLevel={2}>
                    {scale === 1 ? c.label : `${c.label} (hours)`}
                  </Heading>
                  <Text type="large" hasTabularNumbers>
                    {c.latest}
                  </Text>
                </div>
                <LineChart
                  title={c.label}
                  range={c.key === "score" ? [0, 100] : undefined}
                  points={c.points.map((p) => ({ date: p.date, value: p.value * scale, label: read(p.value) }))}
                />
              </div>
            </Card>
          );
        })}
      </div>
    </Screen>
  );
}
