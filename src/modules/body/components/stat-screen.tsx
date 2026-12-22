import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { LineChart } from "@/components/charts/line-chart";
import { Meter } from "@/components/meter";
import { Screen } from "@/components/screen";
import type { BodySettings, StatDetail } from "@/lib/vitals/types";
import { BodyweightForm, RaceGoalForm } from "@/modules/body/components/goal-forms";
import { needs, STAT_COLOUR } from "@/modules/body/components/stat-card";

const ABOUT = {
  strength:
    "Your best estimated one-rep maxes from the last 12 weeks against your bodyweight, plus how much you lift each week.",
  stamina: "Your VO₂max trend and 42-day fitness, plus how close you are to your race goal if you set one.",
};

export function StatScreen({
  name,
  detail,
  settings,
}: {
  name: "strength" | "stamina";
  detail: StatDetail;
  settings: BodySettings;
}) {
  const { stat, previous } = detail;
  const title = name === "strength" ? "Strength" : "Stamina";
  const change = stat.trusted && stat.value !== null && previous !== null ? stat.value - previous : null;
  return (
    <Screen>
      <Heading level={1}>{title}</Heading>
      <Card padding={4}>
        <div className="flex flex-col gap-3">
          {stat.trusted && stat.value !== null ? (
            <div className="flex items-baseline gap-3">
              <Text type="display-1" hasTabularNumbers>
                {stat.value}
              </Text>
              {change !== null && (
                <Text color="secondary">
                  {change === 0 ? "same as last week" : `${change > 0 ? "+" : "−"}${Math.abs(change)} since last week`}
                </Text>
              )}
            </div>
          ) : (
            <Text type="large">{stat.progress ? `Calibrating · ${needs(stat.progress)}` : "Calibrating"}</Text>
          )}
          <Text color="secondary">{ABOUT[name]}</Text>
          {detail.history.length > 1 && (
            <LineChart title={`${title}, last 12 weeks`} points={detail.history} range={[0, 100]} colour={STAT_COLOUR[name]} />
          )}
        </div>
      </Card>

      {name === "strength" ? <BodyweightForm settings={settings} /> : <RaceGoalForm settings={settings} />}

      {detail.parts.length > 0 && (
        <section className="flex flex-col gap-3">
          <Heading level={2}>What it&apos;s made of</Heading>
          <Card padding={4}>
            <ul className="flex flex-col gap-5">
              {detail.parts.map((p) => (
                <li key={p.label} className="flex flex-col gap-1.5">
                  <div className="flex items-baseline justify-between gap-3">
                    <Text weight="semibold">{p.label}</Text>
                    <Text hasTabularNumbers>{p.display}</Text>
                  </div>
                  <Meter label={`${p.label}: ${p.points} of 100`} value={p.points} colour={STAT_COLOUR[name]} />
                  <Text type="supporting" color="secondary">
                    {p.detail}
                  </Text>
                </li>
              ))}
            </ul>
          </Card>
        </section>
      )}
    </Screen>
  );
}
