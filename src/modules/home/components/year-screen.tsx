import { Trophy } from "lucide-react";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { Link } from "@astryxdesign/core/Link";
import { Text } from "@astryxdesign/core/Text";
import { Blank } from "@/components/blank";
import { Screen } from "@/components/screen";
import { fullDay } from "@/lib/days";
import { money } from "@/modules/money";
import { duration } from "@/modules/home/format";
import { longDay } from "@/modules/home/lib/daily";
import type { loadYear } from "@/modules/home/queries";
import { Amount, AmountsProvider, AmountsToggle } from "./amounts";
import { Radar } from "./radar";
import { change, hasOutline, STATS, type StatRow } from "./stats";

type Row = { label: string; note?: string; value: React.ReactNode; href?: string };

const count = (n: number) => n.toLocaleString("en-GB");
const km = (metres: number) => `${count(Math.round(metres / 1000))} km`;
const day = (d: string) => fullDay(d).replace(/ \d{4}$/, "");

/** A year added up: the double then and now, and what went into it. */
export function YearScreen({ data }: { data: Awaited<ReturnType<typeof loadYear>> }) {
  const { year, start, end, over, body, mind, money: m, now, then, since, skills, showAmounts } = data;
  const rows: StatRow[] = STATS.map((s) => ({ id: s.id, value: now[s.id], before: then[s.id], note: "No number yet" }));
  const heading = (
    <div className="flex flex-col gap-1">
      <Heading level={1}>Your {year}</Heading>
      <Text color="secondary">{over ? "The whole year" : `So far, up to ${day(end)}`}</Text>
    </div>
  );
  const training: Row[] = body?.activities
    ? [
        { label: "Time trained", note: `On ${count(body.active_days)} days`, value: duration(Math.round(body.seconds / 60)) },
        ...body.kinds.map((k) => ({ label: k.label, note: times(k.count), value: k.distance_m >= 1000 ? km(k.distance_m) : duration(Math.round(k.seconds / 60)) })),
        ...(body.longest_run
          ? [{ label: "Longest run", note: day(body.longest_run.date), value: body.longest_run.distance, href: `/body/activities/${body.longest_run.id}` }]
          : []),
      ]
    : [];
  const lifts: Row[] = (body?.lifts ?? []).map((l) => ({
    label: l.label,
    note: [day(l.date), l.gained_kg && l.gained_kg > 0 ? `up ${l.gained_kg} kg on your first month` : null].filter(Boolean).join(", "),
    value: `${l.weight_kg} kg${l.reps ? ` × ${l.reps}` : ""}`,
  }));
  if (body && body.lifted_kg > 0) lifts.push({ label: "Lifted in all", note: `In ${body.gym_sessions === 1 ? "1 session" : `${count(body.gym_sessions)} sessions`}`, value: `${count(body.lifted_kg)} kg` });
  const reading: Row[] = [
    ...(mind.readingMinutes ? [{ label: "Reading", value: duration(mind.readingMinutes) }] : []),
    ...(mind.cardsReviewed ? [{ label: "Flashcards reviewed", value: count(mind.cardsReviewed) }] : []),
  ];
  const practice: Row[] = skills.map((s) => ({
    label: s.name,
    note: s.levels ? `${s.levels === 1 ? "1 level" : `${s.levels} levels`} gained, now ${s.level}` : undefined,
    value: duration(s.minutes),
    href: `/home/skills/${s.id}`,
  }));
  const kept = m && m.into > 0 ? Math.round(((m.into - m.spent - m.given) / m.into) * 100) : null;

  if (!training.length && !lifts.length && !reading.length && !practice.length && !m) {
    return (
      <Screen>
        {heading}
        <Blank art="home" icon={Trophy} title={`Nothing from ${year} yet`} text="Your training, reading, skills and spending add up here as the year goes on." />
      </Screen>
    );
  }
  return (
    <Screen>
      {heading}
      {rows.some((r) => r.value !== null) && (
        <section className="flex flex-col gap-3">
          <Heading level={2}>Your double, then and now</Heading>
          <div className="mx-auto w-full max-w-xs">
            <Radar rows={rows} then={longDay(start)} />
          </div>
          <Card padding={0}>
            <Rows
              rows={STATS.flatMap((s) => {
                const value = now[s.id];
                if (value === null) return [];
                const moved = change(value, then[s.id]);
                return [{ label: s.label, note: then[s.id] === null ? undefined : `${moved ?? "The same"} since ${day(since[s.id])}`, value }];
              })}
            />
          </Card>
          {hasOutline(rows) && (
            <Text type="supporting" color="secondary">
              The dashed outline is where you started.
            </Text>
          )}
        </section>
      )}
      <Part title="Training" rows={training} />
      <Part title="Best lifts" rows={lifts} />
      <Part title="Skills" rows={practice} />
      <Part title="Reading and cards" rows={reading} />
      {m && (
        <AmountsProvider shown={showAmounts}>
          <section className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <Heading level={2}>Money</Heading>
              <AmountsToggle />
            </div>
            <Card padding={0}>
              <Rows
                rows={[
                  { label: "Came in", value: <Amount>{money(m.into, m.currency, true)}</Amount> },
                  { label: "Spent", value: <Amount>{money(m.spent, m.currency, true)}</Amount> },
                  ...(m.given ? [{ label: "Given", value: <Amount>{money(m.given, m.currency, true)}</Amount> }] : []),
                  ...(m.most ? [{ label: "Most went on", note: m.most.name, value: <Amount>{money(m.most.spent, m.currency, true)}</Amount> }] : []),
                  ...(kept !== null && kept > 0 ? [{ label: "Kept", note: "Of what came in", value: `${kept}%` }] : []),
                ]}
              />
            </Card>
            {m.from && (
              <Text type="supporting" color="secondary">
                Counted from {day(m.from)}, your first payment here.
              </Text>
            )}
          </section>
        </AmountsProvider>
      )}
    </Screen>
  );
}

const times = (n: number) => (n === 1 ? "Once" : `${count(n)} times`);

function Part({ title, rows }: { title: string; rows: Row[] }) {
  if (!rows.length) return null;
  return (
    <section className="flex flex-col gap-3">
      <Heading level={2}>{title}</Heading>
      <Card padding={0}>
        <Rows rows={rows} />
      </Card>
    </section>
  );
}

function Rows({ rows }: { rows: Row[] }) {
  return (
    <ul className="divide-y divide-border px-4">
      {rows.map((r) => (
        <li key={r.label} className="relative flex min-h-11 items-center justify-between gap-3 py-2">
          <span className="flex min-w-0 flex-col">
            {r.href ? (
              <Link href={r.href} color="inherit" className="after:absolute after:inset-0">
                {r.label}
              </Link>
            ) : (
              <Text>{r.label}</Text>
            )}
            {r.note && (
              <Text type="supporting" color="secondary">
                {r.note}
              </Text>
            )}
          </span>
          <span className="editorial-display shrink-0 text-xl leading-tight tabular-nums">{r.value}</span>
        </li>
      ))}
    </ul>
  );
}
