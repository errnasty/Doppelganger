import { CalendarDays } from "lucide-react";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { Link } from "@astryxdesign/core/Link";
import { Text } from "@astryxdesign/core/Text";
import { Blank } from "@/components/blank";
import { Screen } from "@/components/screen";
import { SymbolArt } from "@/components/symbols/symbol-art";
import { dayLabel } from "@/lib/days";
import { duration } from "@/modules/home/format";
import { rankOf, startsRank } from "@/modules/home/lib/levels";
import type { Together } from "@/modules/home/lib/together";
import type { loadWeek } from "@/modules/home/queries";
import { change, STATS } from "./stats";

const TIME = [
  { id: "body", label: "Training", colour: "body" },
  { id: "mind", label: "Reading and cards", colour: "mind" },
  { id: "other", label: "Other practice", colour: "accent" },
] as const;

/** Where the week's time went: a stream for each kind, wider the more there was. */
function TimeSpent({ time }: { time: Record<(typeof TIME)[number]["id"], number> }) {
  const rows = TIME.filter((x) => time[x.id] > 0);
  if (!rows.length) return null;
  const most = Math.max(...rows.map((x) => time[x.id]));
  return (
    <section className="flex flex-col gap-3">
      <Heading level={2}>Where your time went</Heading>
      <Card padding={4}>
        <div className="grid min-h-28 grid-cols-[auto_minmax(0,1fr)] gap-4">
          <dl className="flex flex-col">
            {rows.map((x) => (
              <div key={x.id} className="flex min-h-12 flex-1 flex-col justify-center">
                <dt>
                  <Text color="secondary">{x.label}</Text>
                </dt>
                <dd>
                  <Text weight="semibold" hasTabularNumbers>
                    {duration(time[x.id])}
                  </Text>
                </dd>
              </div>
            ))}
          </dl>
          {/* Sized by the list beside it. */}
          <div className="relative">
            <SymbolArt art={{ kind: "week", flows: rows.map((x) => ({ colour: x.colour, share: time[x.id] / most })) }} className="absolute inset-0 h-full" />
          </div>
        </div>
      </Card>
    </section>
  );
}

/** What the week added up to, from the snapshots and the hours. */
export function WeekScreen({ data }: { data: Awaited<ReturnType<typeof loadWeek>> }) {
  const { start, end, time, skills, levels, mind, stats, statsBefore, together, next } = data;
  const total = skills.reduce((a, s) => a + s.minutes, 0);
  const before = skills.reduce((a, s) => a + s.before, 0);
  const most = Math.max(1, ...skills.map((s) => s.minutes));
  const heading = (
    <div className="flex flex-col gap-1">
      <Heading level={1}>Your week</Heading>
      <Text color="secondary">
        {dayLabel(start)} to {dayLabel(end)}
      </Text>
    </div>
  );
  const quiet =
    !total && !before && !time.body && !levels.length && !mind.readingMinutes && !mind.cardsReviewed && STATS.every((s) => stats[s.id] === null);
  if (quiet) {
    return (
      <Screen>
        {heading}
        <Blank
          art="home"
          icon={CalendarDays}
          title="Nothing from this week yet"
          text="Every Sunday, this adds up your practice, your reading and how your three stats moved."
          action={
            skills.length ? (
              <Button label="Check in for today" variant="primary" href="/home/check-in" />
            ) : (
              <Button label="Add a skill" variant="primary" href="/home/skills/new" />
            )
          }
        />
        {/* Six months of days still say something after a week off. */}
        {together.findings.length > 0 && <GoesTogether together={together} />}
      </Screen>
    );
  }
  return (
    <Screen>
      {heading}

      <Card padding={4}>
        <dl className="grid grid-cols-3 gap-3">
          {STATS.map((s) => {
            const value = stats[s.id];
            const moved = value === null ? null : change(value, statsBefore?.[s.id] ?? null);
            return (
              <div key={s.id} className="flex flex-col gap-0.5">
                <dt className="flex items-center gap-1.5">
                  <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: s.colour }} />
                  <Text color="secondary">{s.label}</Text>
                </dt>
                <dd className="flex items-baseline gap-2">
                  <Text type="display-3" hasTabularNumbers>
                    {value ?? "–"}
                  </Text>
                  {moved && <Text color="secondary">{moved}</Text>}
                </dd>
              </div>
            );
          })}
        </dl>
      </Card>

      <TimeSpent time={time} />

      {levels.length > 0 && (
        <section className="flex flex-col gap-3">
          <Heading level={2}>Levels reached</Heading>
          <ul className="flex flex-col gap-1">
            {levels.map((l) => (
              <li key={`${l.skillId}:${l.level}`}>
                <Text>
                  {l.name}: level {l.level}
                  {startsRank(l.level) ? `, ${rankOf(l.level)}` : ""}
                </Text>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <Heading level={2}>{duration(total)} of practice</Heading>
          {before > 0 && <Text color="secondary">{duration(before)} the week before</Text>}
        </div>
        {skills.length > 0 && (
          <Card padding={4}>
            <ul className="flex flex-col gap-4">
              {skills.map((s) => (
                <li key={s.id} className="flex flex-col gap-1.5">
                  <div className="flex items-baseline justify-between gap-3">
                    <Link href={`/home/skills/${s.id}`} color="inherit">
                      {s.name}
                    </Link>
                    <Text hasTabularNumbers>{duration(s.minutes)}</Text>
                  </div>
                  {s.minutes > 0 && (
                    <div aria-hidden className="h-2 origin-left rounded-r motion-safe:animate-grow-x" style={{ width: `${(s.minutes / most) * 100}%`, background: "var(--color-accent)" }} />
                  )}
                </li>
              ))}
            </ul>
          </Card>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <Heading level={2}>In Mind</Heading>
        <Text>
          {duration(mind.readingMinutes)} of reading, {mind.cardsReviewed} {mind.cardsReviewed === 1 ? "flashcard" : "flashcards"} reviewed.
        </Text>
      </section>

      {next && (
        <section className="flex flex-col gap-3">
          <Heading level={2}>One thing to try</Heading>
          <Text>{next}</Text>
        </section>
      )}

      <GoesTogether together={together} />
      <div className="flex flex-wrap gap-x-5 gap-y-2">
        <Link href={`/home/day?day=${end}`}>See it day by day</Link>
        <Link href="/home/year">See your year</Link>
      </div>
    </Screen>
  );
}

function GoesTogether({ together }: { together: Together }) {
  return (
    <section className="flex flex-col gap-3">
      <Heading level={2}>What goes together</Heading>
      {together.findings.length > 0 ? (
        <>
          <Card padding={0}>
            <ul className="divide-y divide-border">
              {together.findings.map((f) => (
                <li key={f.id} className="flex flex-col px-4 py-3">
                  <Text>{f.text}</Text>
                  <Text type="supporting" color="secondary">
                    {f.basis}
                  </Text>
                </li>
              ))}
            </ul>
          </Card>
          <Text type="supporting" color="secondary">
            From your last six months. One doesn’t have to cause the other.
          </Text>
        </>
      ) : (
        <Text color="secondary">
          {together.asked > 0
            ? "Nothing stands out in your last six months. When your sleep, training, spending or reading clearly move together, it says so here."
            : "After about two months of sleep, training, spending or reading, this says which of them move together."}
        </Text>
      )}
    </section>
  );
}
