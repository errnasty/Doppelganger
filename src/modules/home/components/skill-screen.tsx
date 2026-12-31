import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { BarChart } from "@/components/charts/bar-chart";
import { Meter } from "@/components/meter";
import { Screen } from "@/components/screen";
import { dayLabel } from "@/lib/days";
import { duration, totalHours } from "@/modules/home/format";
import { activityLabel } from "@/modules/home/lib/activities";
import { progress, rankOf, startsRank } from "@/modules/home/lib/levels";
import type { loadSkill } from "@/modules/home/queries";

const shortDay = (day: string) => dayLabel(day).slice(4);

export function SkillScreen({ data }: { data: NonNullable<Awaited<ReturnType<typeof loadSkill>>> }) {
  const { skill, tags, weeks, levels } = data;
  const p = progress(skill.minutes);
  const sources = [
    ...skill.sources.activities.map((a) => `Body: ${activityLabel(a)}`),
    ...skill.sources.tagIds.flatMap((id) => {
      const tag = tags.find((t) => t.id === id);
      return tag ? `Mind: ${tag.name}` : [];
    }),
  ];
  return (
    <Screen>
      <div className="flex items-center justify-between gap-3">
        <Heading level={1}>{skill.name}</Heading>
        <Button label="Edit" variant="secondary" href={`/home/skills/${skill.id}/edit`} />
      </div>

      <Card padding={4} data-tour="level">
        <div className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between gap-3">
            <div className="flex items-baseline gap-3">
              <Text type="display-2" hasTabularNumbers>
                Level {p.level}
              </Text>
              <Text color="secondary">{rankOf(p.level)}</Text>
            </div>
            <Text hasTabularNumbers>{totalHours(skill.minutes)}</Text>
          </div>
          <Meter label="Progress to the next level" value={p.fraction * 100} colour="var(--color-accent)" />
          {p.left > 0 && (
            <Text color="secondary">
              {duration(p.left)} to level {p.level + 1}
            </Text>
          )}
        </div>
      </Card>

      <section className="flex flex-col gap-3">
        <Heading level={2}>Hours a week</Heading>
        <Card padding={4}>
          <BarChart
            title={`${skill.name}: hours a week, last ${weeks.length} weeks`}
            empty="Nothing yet. The first hour is level 1."
            bars={weeks.map((w) => ({ name: `Week of ${shortDay(w.start)}`, tick: shortDay(w.start), value: w.minutes, label: duration(w.minutes) }))}
          />
        </Card>
      </section>

      <section className="flex flex-col gap-3">
        <Heading level={2}>Where the hours come from</Heading>
        <Text color="secondary">{sources.length ? sources.join(" · ") : "You log them in the check-in."}</Text>
      </section>

      {levels.length > 0 && (
        <section className="flex flex-col gap-3">
          <Heading level={2}>Levels reached</Heading>
          <Card padding={0}>
            <ul className="divide-y divide-border">
              {levels.map((l) => (
                <li key={l.level} className="flex justify-between gap-3 px-4 py-3">
                  <Text hasTabularNumbers>
                    Level {l.level}
                    {startsRank(l.level) ? ` · ${rankOf(l.level)}` : ""}
                  </Text>
                  <Text color="secondary">{dayLabel(l.day)}</Text>
                </li>
              ))}
            </ul>
          </Card>
        </section>
      )}
    </Screen>
  );
}
