import { Check } from "lucide-react";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { ClickableCard } from "@astryxdesign/core/ClickableCard";
import { Heading } from "@astryxdesign/core/Heading";
import { Link } from "@astryxdesign/core/Link";
import { Text } from "@astryxdesign/core/Text";
import { Meter } from "@/components/meter";
import { Screen } from "@/components/screen";
import { hasBodyData } from "@/lib/vitals/types";
import { duration } from "@/modules/home/format";
import { gainBars, longDay, spendingBars } from "@/modules/home/lib/daily";
import { rankOf } from "@/modules/home/lib/levels";
import { roughly } from "@/modules/home/lib/pace";
import { OUTLINE_DAYS, type loadHome } from "@/modules/home/queries";
import { AmountsProvider, AmountsToggle } from "./amounts";
import { DailyChart } from "./daily-chart";
import { LevelUpMoment } from "./level-up";
import { Opening } from "./opening";
import { Radar } from "./radar";
import { SetupList, type SetupItem } from "./setup-list";
import { StatNumbers, type StatRow } from "./stats";
import { Suggestion } from "./suggestion";
import { TodayTiles } from "./today-tiles";

type Data = Awaited<ReturnType<typeof loadHome>>;

/** Sections follow one another in as Home opens. */
const rise = (step: number) => ({ className: "opening-rise empty:hidden", style: { animationDelay: `${300 + step * 80}ms` } });

/** Your double first, then what today asks, then how far each skill has come. */
export function HomeScreen({ data, setup }: { data: Data; setup: SetupItem[] }) {
  const { name, skills, levelUps, confirmed, today, settings, suggestions } = data;
  const weekday = new Date(`${today}T00:00:00Z`).getUTCDay();
  const rows = statRows(data);
  return (
    <Screen wide>
      <LevelUpMoment levels={levelUps} />
      <Opening>
        <AmountsProvider shown={settings.showAmounts}>
          <div className="flex items-center justify-between gap-3">
            <Heading level={1}>{name ?? "Your double"}</Heading>
            {skills.length > 0 && (
              <Button
                label={confirmed ? "Day confirmed" : "Check in"}
                variant={confirmed ? "ghost" : "secondary"}
                className={confirmed ? "-mr-3" : undefined}
                icon={confirmed ? <Check className="h-4 w-4 motion-safe:animate-pop" /> : undefined}
                href="/home/check-in"
              />
            )}
          </div>

          {/* One column on a phone, in reading order. On a computer the skills go
              under the double, and the second column takes the rest. */}
          <div className="grid gap-x-14 gap-y-8 lg:grid-cols-2 lg:grid-rows-[auto_1fr]">
            <div className="flex min-w-0 flex-col gap-6">
              <Radar rows={rows} then={longDay(data.then)} />
              <StatNumbers rows={rows} days={OUTLINE_DAYS} />
            </div>

            <div className="flex min-w-0 flex-col gap-8 max-lg:border-t max-lg:border-border max-lg:pt-8 lg:row-span-2">
              {!settings.setupListHidden && <SetupList items={[...bodySetup(data), ...setup]} />}
              {/* Sunday evening and the morning after. */}
              {weekday <= 1 && skills.length > 0 && (
                <ClickableCard label="Your week" href="/home/week" padding={4}>
                  <div className="flex flex-col">
                    <Text weight="semibold">Your week</Text>
                    <Text color="secondary">What moved, and where the hours went.</Text>
                  </div>
                </ClickableCard>
              )}
              <div {...rise(0)}>
                <Suggestion items={suggestions} />
              </div>
              <div {...rise(1)}>
                <TodayTiles data={data} />
              </div>
              <div {...rise(2)}>
                <DailyResult data={data} />
              </div>
            </div>

            <div {...rise(3)}>
              <Skills skills={skills} />
            </div>
          </div>
        </AmountsProvider>
      </Opening>
    </Screen>
  );
}

/** What went out, and what the investments did. */
function DailyResult({ data: { money, today } }: { data: Data }) {
  if (!money) return null;
  const { investments, hasAccounts, spending } = money;
  if (!hasAccounts && !investments.connected && !investments.days.length) return null;
  return (
    <section className="flex flex-col gap-3">
      <div className="flex min-h-8 items-center justify-between gap-3">
        <Heading level={2}>Daily result</Heading>
        <AmountsToggle />
      </div>
      <div className="grid grid-cols-2 gap-5">
        {investments.days.length > 0 ? (
          <DailyChart title="Investments" href="/money/investments" bars={gainBars(money, today)} />
        ) : (
          <Missing
            title="Investments"
            href="/money/investments"
            note={investments.connected ? "The first result comes after two market closes." : "Connect a broker to see each day’s gain or loss."}
          />
        )}
        {hasAccounts ? (
          <DailyChart
            title="Spending"
            href="/money/transactions"
            bars={spendingBars(money, today)}
            line={spending.allowance ?? undefined}
          />
        ) : (
          <Missing title="Spending" href="/money/accounts/new" note="Add an account to see what goes out each day." />
        )}
      </div>
      {hasAccounts && !!spending.allowance && (
        <Text type="supporting" color="secondary">
          The dashed line is what your budgets allow for today.
        </Text>
      )}
      {money.unknownCurrencies.length > 0 && (
        <Text type="supporting" color="secondary">
          Amounts in {money.unknownCurrencies.join(", ")} are left out: there’s no exchange rate for them yet.
        </Text>
      )}
    </section>
  );
}

function Missing({ title, href, note }: { title: string; href: string; note: string }) {
  return (
    <div className="relative flex flex-col gap-1">
      <Link href={href} color="inherit" className="after:absolute after:inset-0">
        {title}
      </Link>
      <Text type="supporting" color="secondary">
        {note}
      </Text>
    </div>
  );
}

function Skills({ skills }: { skills: Data["skills"] }) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <Heading level={2}>Next levels</Heading>
        <Button label="Add skill" variant="ghost" size="sm" className="-mr-3" href="/home/skills/new" />
      </div>
      {skills.length === 0 ? (
        <Card padding={4}>
          <Text color="secondary">
            Pick something you want to master. Every hour you put in moves it up a level, all the way to 10,000.
          </Text>
        </Card>
      ) : (
        <ul className="flex flex-col gap-5">
          {skills.map((s) => (
            <li key={s.id} className="relative flex flex-col gap-1.5">
              <div className="flex items-baseline justify-between gap-3">
                <Link href={`/home/skills/${s.id}`} color="inherit" className="min-w-0 truncate font-semibold after:absolute after:inset-0">
                  {s.name}
                </Link>
                <span className="shrink-0">
                  <Text color="secondary" hasTabularNumbers>
                    Level {s.level}, {rankOf(s.level)}
                  </Text>
                </span>
              </div>
              <Meter label={`${s.name}: progress to the next level`} value={s.fraction * 100} colour="var(--color-accent)" />
              <Text type="supporting" color="secondary" hasTabularNumbers>
                {s.left === 0 ? (
                  "There is no higher level."
                ) : (
                  <>
                    <span className="text-foreground">{duration(s.left)}</span> to level {s.level + 1}
                    {s.days !== null && `, ${roughly(s.days)} at this pace`}
                  </>
                )}
              </Text>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function statRows({ body, bodyOff, knowledge, before }: Data): StatRow[] {
  // "4 of 6 weeks" says enough on its own; "bodyweight" doesn't.
  const waiting = (progress: string | null) =>
    !progress ? "Calibrating" : /^\d/.test(progress) ? progress : `Needs ${progress}`;
  const fromBody = (id: "strength" | "stamina"): StatRow => {
    const stat = body?.stats[id];
    const connected = body && hasBodyData(body.garmin);
    const ready = stat?.trusted && stat.value !== null;
    return {
      id,
      value: ready ? Math.round(stat.value!) : null,
      before: before[id],
      note: bodyOff
        ? "Not set up yet"
        : !body
          ? "Can’t be reached right now"
          : !connected && !stat?.coverage
            ? "Needs activities"
            : waiting(stat?.progress ?? null),
    };
  };
  return [
    fromBody("strength"),
    fromBody("stamina"),
    { id: "knowledge", value: knowledge.value, before: before.knowledge, note: waiting(knowledge.progress) },
  ];
}

function bodySetup({ body }: Data): SetupItem[] {
  if (!body) return [];
  const { needs_login, uploads, apple_at, last_success_at } = body.garmin;
  const signedOut = needs_login && Boolean(last_success_at ?? (body.stats.stamina.coverage && !uploads && !apple_at));
  return [
    signedOut
      ? { id: "garmin", label: "Sign in to Garmin again", time: "1 minute", href: "/body", done: false }
      : { id: "garmin", label: "Connect Garmin, Apple Health or Strava", time: "1 minute", href: "/body", done: hasBodyData(body.garmin) },
    { id: "weight", label: "Add your bodyweight", time: "10 seconds", href: "/body/stats/strength", done: body.settings.bodyweight_kg !== null },
    { id: "race", label: "Set a race goal", time: "30 seconds", href: "/body/stats/stamina", done: body.settings.race_distance !== null },
  ];
}
