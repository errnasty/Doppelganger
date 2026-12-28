import { ChartLine, CircleCheck, TriangleAlert } from "lucide-react";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { LineChart } from "@/components/charts/line-chart";
import { RangeControl } from "@/components/charts/range-control";
import { WeekRows } from "@/components/charts/week-rows";
import { Blank } from "@/components/blank";
import { Screen } from "@/components/screen";
import { addDays, dayLabel } from "@/lib/days";
import type { Tone, Trend, Trends } from "@/lib/vitals/types";

const GROUPS = [
  ["recovery", "Recovery"],
  ["fitness", "Fitness"],
  ["strength", "Your lifts"],
] as const;

/** What has changed in someone's body, said first and then drawn. */
export function TrendsScreen({ trends: { days, highlights, training, trends } }: { trends: Trends }) {
  const empty = !training && trends.length === 0;
  return (
    <Screen wide>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Heading level={1}>Trends</Heading>
        {!empty && (
          <RangeControl
            path="/body/trends"
            value={String(days)}
            options={[
              { value: "30", label: "Month" },
              { value: "90", label: "3 months" },
              { value: "365", label: "Year" },
            ]}
          />
        )}
      </div>
      {empty && (
        <Blank
          art="body"
          icon={ChartLine}
          title="How you’re changing goes here"
          text="Training, heart rate, sleep and lifts, and what has changed in them. The first lines appear after a few days of activities."
          action={<Button label="Bring in workouts" variant="primary" href="/body" />}
        />
      )}

      {highlights.length > 0 && (
        <section className="flex flex-col gap-3">
          <Heading level={2}>What stands out</Heading>
          <Card padding={0}>
            <ul className="divide-y divide-border px-4 py-1">
              {highlights.map((h) => (
                <li key={h.label} className="flex items-start gap-3 py-2.5">
                  <ToneIcon tone={h.tone} />
                  <span className="flex min-w-0 flex-col">
                    <Text weight="semibold">{h.label}</Text>
                    <Text color="secondary">{h.said}</Text>
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        </section>
      )}

      {training && (
        <section className="flex flex-col gap-3">
          <Heading level={2}>Training by week</Heading>
          <Card padding={4}>
            <div className="flex flex-col gap-4">
              {training.said && <Said tone={training.tone}>{training.said}</Said>}
              <WeekRows
                title="Hours trained each week"
                rows={training.kinds.map((k) => k.label)}
                weeks={training.weeks.map((w, i, all) => ({
                  name: i === all.length - 1 ? "This week" : `${dayLabel(w.start)} to ${dayLabel(addDays(w.start, 6))}`,
                  total: w.total,
                  detail: w.detail,
                  values: training.kinds.map((k) => w.kinds.find((x) => x.kind === k.kind)?.hours ?? 0),
                }))}
              />
            </div>
          </Card>
        </section>
      )}

      {GROUPS.map(([group, title]) => {
        const some = trends.filter((t) => t.group === group);
        return (
          some.length > 0 && (
            <section key={group} className="flex flex-col gap-3">
              <Heading level={2}>{title}</Heading>
              <div className="grid gap-4 md:grid-cols-2 [&>*]:min-w-0">
                {some.map((t) => (
                  <TrendCard key={t.key} trend={t} />
                ))}
              </div>
            </section>
          )
        );
      })}
    </Screen>
  );
}

function TrendCard({ trend: t }: { trend: Trend }) {
  // Sleep runs in hours along the side, and reads as hours and minutes elsewhere.
  const key = [
    t.usual && "The shaded band is where you usually are.",
    t.level_label && `The dashed line is ${t.level_label}.`,
    t.about,
  ];
  return (
    <Card padding={4}>
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <div className="flex items-baseline justify-between gap-3">
            <Heading level={3}>{t.label}</Heading>
            <Text type="large" hasTabularNumbers>
              {t.latest}
            </Text>
          </div>
          {t.said && <Said tone={t.tone}>{t.said}</Said>}
        </div>
        <LineChart
          title={t.label}
          points={t.points.map((p) => ({ date: p.date, value: p.value, label: p.text, marked: t.group === "strength" }))}
          band={t.usual ?? undefined}
          level={t.level ?? undefined}
        />
        <Text type="supporting" color="secondary">
          {key.filter(Boolean).join(" ")}
        </Text>
      </div>
    </Card>
  );
}

function Said({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  return (
    <p className="flex items-start gap-2">
      {tone && <ToneIcon tone={tone} />}
      <Text>{children}</Text>
    </p>
  );
}

function ToneIcon({ tone }: { tone: Tone }) {
  const Icon = tone === "good" ? CircleCheck : TriangleAlert;
  return (
    <span className="mt-0.5 shrink-0">
      <Icon aria-hidden className={tone === "good" ? "h-4 w-4 text-success" : "h-4 w-4 text-warning"} />
      <span className="sr-only">{tone === "good" ? "Good: " : "Worth watching: "}</span>
    </span>
  );
}
