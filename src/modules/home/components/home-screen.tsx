import { CalendarDays, CalendarRange, ChartColumn, Check, SlidersHorizontal, TrendingUp } from "lucide-react";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { ClickableCard } from "@astryxdesign/core/ClickableCard";
import { Heading } from "@astryxdesign/core/Heading";
import { Link } from "@astryxdesign/core/Link";
import { Text } from "@astryxdesign/core/Text";
import { Meter } from "@/components/meter";
import { Screen } from "@/components/screen";
import type { TabId } from "@/components/shell/nav";
import { WhenBodyWakes } from "@/components/when-body-wakes";
import { cn } from "@/lib/utils";
import { hasBodyData, waitingFor } from "@/lib/vitals/types";
import { duration } from "@/modules/home/format";
import { gainBars, longDay, spendingBars } from "@/modules/home/lib/daily";
import { rankOf } from "@/modules/home/lib/levels";
import { roughly } from "@/modules/home/lib/pace";
import type { PartId } from "@/modules/home/lib/world/compare";
import { arrivalOf, topShare } from "@/modules/home/lib/world/ranks";
import { OUTLINE_DAYS, yearToReview, type loadHome } from "@/modules/home/queries";
import { AmountsProvider, AmountsToggle } from "./amounts";
import { Arranged } from "./arranged";
import { DailyChart } from "./daily-chart";
import { InvestmentAllocation, InvestmentMovers, InvestmentReturn } from "./investments";
import { Budgets, DailyBriefCard, LatestActivities, PickUpReading, Tasks } from "./extras";
import { LevelUpMoment } from "./level-up";
import { Opening } from "./opening";
import { Radar } from "./radar";
import { RankLine } from "./rank-line";
import { RankMoment } from "./rank-moment";
import { Section } from "./section";
import { Shortcuts } from "./shortcuts";
import { SetupList, type SetupItem } from "./setup-list";
import { StatNumbers, type StatRow } from "./stats";
import { Suggestion } from "./suggestion";
import { TodayList } from "./today-list";

type Data = Awaited<ReturnType<typeof loadHome>>;

/** Your double first, then what today asks, then how far each skill has come, unless arranged otherwise. */
export function HomeScreen({
  data,
  setup,
  guide,
  unavailable,
  todos,
}: {
  data: Data;
  setup: SetupItem[];
  guide?: React.ReactNode;
  unavailable: readonly TabId[];
  /** To-dos from outside Home's own data. */
  todos: { id: string; text: string; href: string }[];
}) {
  const { name, skills, levelUps, confirmed, today, settings, suggestions, extras, rank } = data;
  // The first rank of all waits for the World rank page, where it is explained.
  const rankUp = rank?.rank && rank.seen !== null ? arrivalOf(rank.rank, rank.seen) : null;
  const weekday = new Date(`${today}T00:00:00Z`).getUTCDay();
  const rows = statRows(data);
  // No stat has a number yet: their skill leads, and only what has something to say is shown.
  const starting = Boolean(guide) && rows.every((r) => r.value === null);
  return (
    <Screen wide>
      <LevelUpMoment levels={levelUps} />
      {/* One moment at a time: the rank is still new on the next visit. */}
      {!levelUps.length && rankUp && <RankMoment arrival={rankUp} share={rank!.share!} />}
      {data.bodyLate && <WhenBodyWakes asked={Date.now()} />}
      <Opening>
        <AmountsProvider shown={settings.showAmounts}>
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-3">
              <Heading level={1}>{name ?? "Your double"}</Heading>
              {skills.length > 0 && (
                <Button
                  label={confirmed ? "Day confirmed" : "Check in"}
                  data-tour="check-in"
                  variant={confirmed ? "ghost" : data.evening ? "primary" : "secondary"}
                  className={confirmed ? "-mr-3" : undefined}
                  icon={confirmed ? <Check className="h-4 w-4 motion-safe:animate-pop" /> : undefined}
                  href="/home/check-in"
                />
              )}
            </div>

            {/* The guide comes first for someone who has yet to set it up. */}
            {(!guide || rank?.rank) && <RankLine data={rank} late={data.bodyLate} />}
          </div>

          {guide}

          <Arranged
            before={
              <>
                {!guide && !settings.setupListHidden && <SetupList items={[...bodySetup(data), ...setup]} />}
                {/* Sunday evening and the morning after. */}
                {weekday <= 1 && skills.length > 0 && (
                  <ClickableCard label="Your week" href="/home/week" padding={4}>
                    <div className="flex flex-col">
                      <Text weight="semibold">Your week</Text>
                      <Text color="secondary">What moved, and where the hours went.</Text>
                    </div>
                  </ClickableCard>
                )}
              </>
            }
            sections={{
              double: (
                // On a phone the chart and its numbers sit side by side, so that what there is to do starts half-way down.
                <div
                  className={cn(
                    "max-lg:-mt-3 max-lg:mx-auto max-lg:max-w-md lg:flex lg:flex-col lg:items-stretch lg:gap-6",
                    starting ? "flex flex-col items-center gap-4 max-lg:[&>figure]:w-56" : "grid grid-cols-[minmax(0,8fr)_minmax(0,5fr)] items-center gap-4",
                  )}
                >
                  <Radar rows={rows} then={longDay(data.then)} />
                  {starting ? (
                    <Text color="secondary" className="text-center text-balance">
                      Train and study to fill it
                    </Text>
                  ) : (
                    <StatNumbers rows={rows} days={OUTLINE_DAYS} />
                  )}
                </div>
              ),
              // One thing to do next is enough, and the guide has it.
              suggestion: guide ? null : <Suggestion items={suggestions} />,
              // Beside the double on a wide screen, where there is nothing else yet.
              today: starting ? (
                <div className="flex flex-col gap-6">
                  <Skills skills={skills} guided={Boolean(guide)} />
                  <TodayList data={data} more={todos} known />
                </div>
              ) : (
                <div className="flex flex-col gap-6">
                  <TodayList data={data} more={todos} />
                  <YearCard today={today} />
                </div>
              ),
              daily: <DailyResult data={data} known={starting} />,
              skills: starting ? null : <Skills skills={skills} guided={Boolean(guide)} />,
              shortcuts: <Shortcuts unavailable={unavailable} />,
              brief: extras.brief === undefined ? undefined : <DailyBriefCard brief={extras.brief} hasFeeds={data.hasFeeds} today={today} />,
              return: extras.investments === undefined ? undefined : <InvestmentReturn data={extras.investments} last={data.money?.investments.days.at(-1)} today={today} />,
              movers: extras.investments === undefined ? undefined : <InvestmentMovers data={extras.investments} last={data.money?.investments.days.at(-1)} today={today} />,
              allocation: extras.investments === undefined ? undefined : <InvestmentAllocation data={extras.investments} />,
              budgets: <Budgets data={data.money} />,
              reading: extras.reading === undefined ? undefined : <PickUpReading reading={extras.reading} />,
              tasks: extras.tasks === undefined ? undefined : <Tasks tasks={extras.tasks} today={today} />,
              activities: data.bodyOff ? null : extras.activities === undefined ? undefined : <LatestActivities activities={extras.activities} />,
            }}
          />

          <div className="flex flex-wrap justify-center gap-x-2">
            {!starting && <Button label="Your day" variant="ghost" icon={<CalendarDays className="h-4 w-4" />} href="/home/day" />}
            {!starting && <Button label="Your week" variant="ghost" icon={<CalendarRange className="h-4 w-4" />} href="/home/week" />}
            <Button label="Edit Home" variant="ghost" icon={<SlidersHorizontal className="h-4 w-4" />} href="/settings?section=home" />
          </div>
        </AmountsProvider>
      </Opening>
    </Screen>
  );
}

/** As the year ends, and for the first two weeks of the next. */
function YearCard({ today }: { today: string }) {
  const day = today.slice(5);
  if (day < "12-20" && day >= "01-16") return null;
  const title = `Your ${yearToReview(today)}`;
  return (
    <ClickableCard label={title} href="/home/year" padding={4}>
      <div className="flex flex-col">
        <Text weight="semibold">{title}</Text>
        <Text color="secondary">Distance, best lifts, levels, and your double then and now.</Text>
      </div>
    </ClickableCard>
  );
}

/** What went out, and what the investments did. `known`: only the ones there is something of. */
function DailyResult({ data: { money, today }, known }: { data: Data; known: boolean }) {
  if (!money) return null;
  const { investments, hasAccounts, spending } = money;
  if (!hasAccounts && !investments.connected && !investments.days.length) return null;
  const gains = investments.days.length > 0;
  if (known && !gains && !money.spending.days.some((d) => d.spent)) return null;
  const only = known && !(gains && hasAccounts);
  return (
    <Section title="Daily result" tab="money" icon={ChartColumn} aside={<AmountsToggle />}>
      <Card padding={4}>
        <div className="flex flex-col gap-3">
          <div className={cn("grid gap-5", !only && "grid-cols-2")}>
            {gains ? (
              <DailyChart title="Investments" href="/money/investments" bars={gainBars(money, today)} />
            ) : only ? null : (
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
            ) : only ? null : (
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
        </div>
      </Card>
    </Section>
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

/** `guided`: the guide above already has this as its next step, so the button here stays quiet. */
function Skills({ skills, guided }: { skills: Data["skills"]; guided: boolean }) {
  return (
    <Section
      title="Next levels"
      tab="home"
      icon={TrendingUp}
      aside={skills.length > 0 && <Button label="Add skill" variant="ghost" size="sm" className="-mr-3" href="/home/skills/new" />}
    >
      {skills.length === 0 ? (
        <Card padding={4}>
          <div className="flex flex-col items-start gap-3">
            <Text color="secondary">
              Hours add up to levels
            </Text>
            <Button label="Add a skill" variant={guided ? "secondary" : "primary"} href="/home/skills/new" />
          </div>
        </Card>
      ) : (
        <Card padding={4} data-tour="levels">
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
        </Card>
      )}
    </Section>
  );
}

function statRows({ body, bodyOff, bodyLate, knowledge, before, rank }: Data): StatRow[] {
  const top = (id: PartId) => {
    const share = rank?.parts.find((p) => p.id === id)?.share;
    return share == null ? null : topShare(share);
  };
  const fromBody = (id: "strength" | "stamina"): StatRow => {
    const stat = body?.stats[id];
    const connected = body && hasBodyData(body.garmin);
    const ready = stat?.trusted && stat.value !== null;
    return {
      id,
      value: ready ? Math.round(stat.value!) : null,
      before: before[id],
      top: top(id),
      note: bodyOff
        ? "Not set up yet"
        : !body
          ? bodyLate
            ? "Waking up"
            : "Can’t be reached right now"
          : !connected && !stat?.coverage
            ? "Needs activities"
            : waitingFor(stat?.progress ?? null),
    };
  };
  return [
    fromBody("strength"),
    fromBody("stamina"),
    { id: "knowledge", value: knowledge.value, before: before.knowledge, top: top("mind"), note: waitingFor(knowledge.progress) },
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
