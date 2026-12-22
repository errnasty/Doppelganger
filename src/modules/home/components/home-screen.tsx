import { Check } from "lucide-react";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { ClickableCard } from "@astryxdesign/core/ClickableCard";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { Meter } from "@/components/meter";
import { Screen } from "@/components/screen";
import { totalHours } from "@/modules/home/format";
import { progress, rankOf } from "@/modules/home/lib/levels";
import type { loadHome } from "@/modules/home/queries";
import { LevelUpMoment } from "./level-up";
import { SetupList, type SetupItem } from "./setup-list";
import { StatRows, type StatRow } from "./stat-rows";

type Data = Awaited<ReturnType<typeof loadHome>>;

/** The character sheet: three stats and the skills, nothing else. */
export function HomeScreen({ data, setup }: { data: Data; setup: SetupItem[] }) {
  const { name, skills, levelUps, confirmed, today, settings } = data;
  const sunday = new Date(`${today}T00:00:00Z`).getUTCDay();
  const items = [...bodySetup(data), ...setup];
  return (
    <Screen wide>
      <LevelUpMoment levels={levelUps} />
      <div className="flex items-center justify-between gap-3">
        <Heading level={1}>{name ?? "Your double"}</Heading>
        {skills.length > 0 && (
          <Button
            label={confirmed ? "Day confirmed" : "Check in"}
            variant={confirmed ? "ghost" : "primary"}
            className={confirmed ? "-mr-3" : undefined}
            icon={confirmed ? <Check className="h-4 w-4 motion-safe:animate-pop" /> : undefined}
            href="/home/check-in"
          />
        )}
      </div>

      {!settings.setupListHidden && <SetupList items={items} />}

      {/* Sunday evening and the morning after. */}
      {sunday <= 1 && skills.length > 0 && (
        <ClickableCard label="Your week" href="/home/week" padding={4}>
          <div className="flex flex-col">
            <Text weight="semibold">Your week</Text>
            <Text color="secondary">What moved, and where the hours went.</Text>
          </div>
        </ClickableCard>
      )}

      <Card padding={4}>
        <StatRows rows={statRows(data)} />
      </Card>

      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <Heading level={2}>Skills</Heading>
          <Button label="Add skill" variant="ghost" size="sm" className="-mr-3" href="/home/skills/new" />
        </div>
        {skills.length === 0 ? (
          <Card padding={4}>
            <Text color="secondary">
              Pick something you want to master. Every hour you put in moves it up a level, all the way to 10,000.
            </Text>
          </Card>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {skills.map((s) => {
              const p = progress(s.minutes);
              return (
                <li key={s.id}>
                  <ClickableCard label={`${s.name}, level ${p.level}`} href={`/home/skills/${s.id}`} padding={4}>
                    <div className="flex flex-col gap-2">
                      <div className="flex items-baseline justify-between gap-3">
                        <Text weight="semibold" maxLines={1}>
                          {s.name}
                        </Text>
                        <span className="shrink-0">
                          <Text weight="semibold" hasTabularNumbers>
                            Level {p.level}
                          </Text>
                        </span>
                      </div>
                      <Meter label={`${s.name}: progress to the next level`} value={p.fraction * 100} colour="var(--color-accent)" />
                      <div className="flex justify-between gap-3">
                        <Text type="supporting" color="secondary">
                          {rankOf(p.level)}
                        </Text>
                        <Text type="supporting" color="secondary" hasTabularNumbers>
                          {totalHours(s.minutes)}
                        </Text>
                      </div>
                    </div>
                  </ClickableCard>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </Screen>
  );
}

function statRows({ body, bodyOff, knowledge, before }: Data): StatRow[] {
  const calibrating = (progress: string | null) =>
    !progress ? "Calibrating" : `Calibrating · ${/^\d/.test(progress) ? progress : `needs ${progress}`}`;
  const fromBody = (id: "strength" | "stamina"): StatRow => {
    const stat = body?.stats[id];
    const connected = body && (body.garmin.connected || !body.garmin.needs_login);
    const ready = stat?.trusted && stat.value !== null;
    return {
      id,
      value: ready ? Math.round(stat.value!) : null,
      before: before?.[id] ?? null,
      coverage: stat?.coverage ?? 0,
      note: bodyOff
        ? "Not set up yet"
        : !body
          ? "Can't be reached right now"
          : !connected && !stat?.coverage
            ? "Connect Garmin"
            : calibrating(stat?.progress ?? null),
    };
  };
  return [
    fromBody("strength"),
    fromBody("stamina"),
    {
      id: "knowledge",
      value: knowledge.value,
      before: before?.knowledge ?? null,
      coverage: knowledge.coverage,
      note: calibrating(knowledge.progress),
    },
  ];
}

function bodySetup({ body }: Data): SetupItem[] {
  if (!body) return [];
  return [
    { id: "garmin", label: body.stats.stamina.coverage ? "Sign in to Garmin again" : "Connect Garmin", time: "1 minute", href: "/body", done: !body.garmin.needs_login },
    { id: "weight", label: "Add your bodyweight", time: "10 seconds", href: "/body/stats/strength", done: body.settings.bodyweight_kg !== null },
    { id: "race", label: "Set a race goal", time: "30 seconds", href: "/body/stats/stamina", done: body.settings.race_distance !== null },
  ];
}
