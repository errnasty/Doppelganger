import NextLink from "next/link";
import { CalendarDays, ChevronRight } from "lucide-react";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { Blank } from "@/components/blank";
import { Screen } from "@/components/screen";
import { TABS, type TabId } from "@/components/shell/nav";
import { addDays, dayLabel } from "@/lib/days";
import { ActivityList } from "@/modules/body";
import { duration } from "@/modules/home/format";
import type { loadDay } from "@/modules/home/queries";
import { money } from "@/modules/money";
import { Amount, AmountsProvider, AmountsToggle } from "./amounts";
import { DayPicker } from "./day-picker";
import { Section } from "./section";

type Data = Awaited<ReturnType<typeof loadDay>>;

const iconOf = (id: TabId) => TABS.find((t) => t.id === id)!.icon;

/** One day in every tab: sleep, training, practice, reading and spending. Only what there is something of. */
export function DayScreen({ data }: { data: Data }) {
  const { day, today, asleep, activities, bodyMissing, practice, levels, confirmed, mind, kept, spent, showAmounts } = data;
  const body = asleep !== null || activities.length > 0 || bodyMissing;
  const read = mind.readingMinutes > 0 || mind.cardsReviewed > 0 || kept.length > 0;
  const nothing = !body && !practice.length && !read && !spent.payments.length;
  return (
    <Screen>
      <AmountsProvider shown={showAmounts}>
        <div className="flex flex-col">
          <Heading level={1}>Your day</Heading>
          <Text color="secondary">{day === today ? "Today so far" : day === addDays(today, -1) ? "Yesterday" : dayLabel(day)}</Text>
        </div>
        <DayPicker day={day} today={today} />

        {nothing && (
          <Blank
            art="home"
            icon={CalendarDays}
            title="Nothing from this day"
            text="Sleep, training, practice, reading and spending show up here once the app has them."
          />
        )}

        {body && (
          <Section title="Body" tab="body" icon={iconOf("body")}>
            {asleep !== null && (
              <Card padding={4}>
                <div className="flex items-baseline justify-between gap-3">
                  <Text>Sleep, the night before</Text>
                  <Text weight="semibold" hasTabularNumbers>
                    {asleep}
                  </Text>
                </div>
              </Card>
            )}
            {activities.length > 0 && <ActivityList activities={activities} />}
            {bodyMissing && <Text color="secondary">Some of Body can’t be read right now. Try again in a minute.</Text>}
          </Section>
        )}

        {practice.length > 0 && (
          <Section
            title="Practice"
            tab="home"
            icon={iconOf("home")}
            aside={data.editable && <Button label={confirmed ? "Change" : "Check in"} variant="ghost" size="sm" className="-mr-3" href={`/home/check-in?day=${day}`} />}
          >
            <Rows
              rows={practice.map((p) => ({
                id: p.skillId,
                href: `/home/skills/${p.skillId}`,
                title: p.name,
                note: levels.filter((l) => l.skillId === p.skillId).map((l) => `Reached level ${l.level}`).join(", ") || null,
                value: duration(p.minutes),
              }))}
            />
          </Section>
        )}

        {read && (
          <Section title="Mind" tab="mind" icon={iconOf("mind")}>
            <Card padding={4}>
              <Text>
                {[
                  mind.readingMinutes > 0 && `${duration(mind.readingMinutes)} of reading`,
                  mind.cardsReviewed > 0 && `${mind.cardsReviewed} ${mind.cardsReviewed === 1 ? "flashcard" : "flashcards"} reviewed`,
                  kept.length > 0 && `${kept.length} added to your Directory`,
                ]
                  .filter(Boolean)
                  .join(", ")}
              </Text>
            </Card>
            {kept.length > 0 && <Rows rows={kept.map((k) => ({ id: k.id, href: `/directory?item=${k.id}`, title: k.title, note: k.what, value: null }))} />}
          </Section>
        )}

        {spent.payments.length > 0 && (
          <Section title="Money" tab="money" icon={iconOf("money")} aside={<AmountsToggle />}>
            <Card padding={4}>
              <div className="flex items-baseline justify-between gap-3">
                <Text>Spent</Text>
                <Text weight="semibold" hasTabularNumbers>
                  <Amount>{money(spent.total, spent.currency)}</Amount>
                </Text>
              </div>
            </Card>
            <Rows
              rows={spent.payments.map((p) => ({
                id: p.id,
                href: `/money/transactions/${p.id}`,
                title: p.name,
                note: p.category,
                value: <Amount>{money(p.amount, p.currency)}</Amount>,
              }))}
            />
          </Section>
        )}
      </AmountsProvider>
    </Screen>
  );
}

function Rows({ rows }: { rows: { id: string; href: string; title: string; note: string | null; value: React.ReactNode }[] }) {
  return (
    <Card padding={0}>
      <ul className="divide-y divide-border">
        {rows.map((r) => (
          <li key={r.id}>
            <NextLink href={r.href} className="flex min-h-12 items-center justify-between gap-3 px-4 py-2.5 -outline-offset-2 hover:bg-accent">
              <span className="flex min-w-0 flex-1 flex-col">
                <Text maxLines={1}>{r.title}</Text>
                {r.note && (
                  <Text type="supporting" color="secondary" maxLines={1}>
                    {r.note}
                  </Text>
                )}
              </span>
              {r.value !== null && (
                <span className="shrink-0">
                  <Text hasTabularNumbers>{r.value}</Text>
                </span>
              )}
              <ChevronRight aria-hidden className="-mr-1 h-4 w-4 shrink-0 text-muted-foreground" />
            </NextLink>
          </li>
        ))}
      </ul>
    </Card>
  );
}
