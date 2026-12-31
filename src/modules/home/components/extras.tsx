import NextLink from "next/link";
import { ArrowUpDown, BookOpen, ChartLine, ChartPie, ChevronRight, ListChecks, Newspaper, Wallet, Watch, type LucideIcon } from "lucide-react";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Text } from "@astryxdesign/core/Text";
import { Meter } from "@/components/meter";
import type { TabId } from "@/components/shell/nav";
import { addDays, dayLabel } from "@/lib/days";
import { budgetColour } from "@/lib/ui/budget";
import { ActivityList } from "@/modules/body";
import type { loadHome } from "@/modules/home/queries";
import { toggleTaskAction } from "@/modules/mind";
import { money } from "@/modules/money";
import { Amount } from "./amounts";
import { Section } from "./section";
import { TaskList } from "./task-list";

// The cards someone can add to Home. Each gets what it shows from loadExtras,
// where undefined means the server didn't know yet that it was wanted.

type Data = Awaited<ReturnType<typeof loadHome>>;
type Extras = Data["extras"];

const MOST_BUDGETS = 4;

type PartProps = { note?: string; more?: { label: string; href: string }; children: React.ReactNode };

/** What each card is about: the tab that gives it its colour, and its icon. */
const PARTS = {
  "Daily Brief": ["mind", Newspaper],
  Budgets: ["money", Wallet],
  "Pick up reading": ["mind", BookOpen],
  Tasks: ["mind", ListChecks],
  "Latest activities": ["body", Watch],
  "Investment return": ["money", ChartLine],
  "Investment movers": ["money", ArrowUpDown],
  "Investment allocation": ["money", ChartPie],
} as const satisfies Record<string, readonly [TabId, LucideIcon]>;

export function Part({ title, note, more, children }: PartProps & { title: keyof typeof PARTS }) {
  const [tab, icon] = PARTS[title];
  return (
    <Section
      title={title}
      tab={tab}
      icon={icon}
      aside={
        note ? (
          <Text type="supporting" color="secondary" hasTabularNumbers>
            {note}
          </Text>
        ) : (
          more && <Button label={more.label} variant="ghost" size="sm" className="-mr-3" href={more.href} />
        )
      }
    >
      {children}
    </Section>
  );
}

/** Nothing to show yet, and the one thing that changes it. */
export function Nothing({ text, action, href }: { text: string; action?: string; href?: string }) {
  return (
    <Card padding={4}>
      <div className="flex flex-col items-start gap-3">
        <Text color="secondary">{text}</Text>
        {action && href && <Button label={action} variant="secondary" href={href} />}
      </div>
    </Card>
  );
}

export const unread = <Nothing text="This can’t be read right now. Open Home again in a moment." />;

export function DailyBriefCard({ brief, hasFeeds, today }: { brief: NonNullable<Extras["brief"]> | null; hasFeeds: boolean; today: string }) {
  const title = "Daily Brief";
  if (!brief) return <Part title={title}>{unread}</Part>;
  const { latest } = brief;
  if (!latest) {
    return (
      <Part title={title}>
        {hasFeeds ? (
          <Nothing text="Today’s most important stories from your feeds, in a few minutes of reading." action="Write today’s brief" href="/today" />
        ) : (
          <Nothing text="Follow a few sites, and what matters in them is written up for you here." action="Choose feeds" href="/feeds" />
        )}
      </Part>
    );
  }
  const old = latest.day !== today;
  const when = !old ? `Today, ${latest.time}` : latest.day === addDays(today, -1) ? "Yesterday" : dayLabel(latest.day);
  const [top, ...rest] = latest.stories;
  return (
    <Part title={title} note={when}>
      <Card padding={0}>
        <NextLink href="/today" className="flex flex-col gap-3 rounded-[inherit] p-4 -outline-offset-2 hover:bg-accent">
          <span className="flex flex-col gap-1">
            <span className="editorial-display text-balance text-lg leading-snug">{top.claim}</span>
            {top.text && (
              <Text color="secondary" maxLines={3}>
                {top.text}
              </Text>
            )}
          </span>
          {rest.map((s) => (
            <span key={s.claim} className="border-t border-border pt-3">
              <Text maxLines={2}>{s.claim}</Text>
            </span>
          ))}
          <span className="flex items-center gap-1 text-sm font-medium">
            {old && hasFeeds ? "Write today’s brief" : "Read the whole brief"}
            <ChevronRight aria-hidden className="h-4 w-4" />
          </span>
        </NextLink>
      </Card>
    </Part>
  );
}

export function Budgets({ data: m }: { data: Data["money"] }) {
  const title = "Budgets";
  if (!m) return <Part title={title}>{unread}</Part>;
  const { budgets } = m.spending;
  if (!budgets.length) {
    return (
      <Part title={title}>
        {m.hasAccounts ? (
          <Nothing text="Start from what you usually spend, and see how much of each budget is used." action="Set budgets" href="/money/budgets" />
        ) : (
          <Nothing text="Add an account and a few monthly limits to see how much of them is used." action="Add an account" href="/money/accounts/new" />
        )}
      </Part>
    );
  }
  return (
    <Part title={title} more={{ label: budgets.length > MOST_BUDGETS ? `All ${budgets.length} budgets` : "Change budgets", href: "/money/budgets" }}>
      <Card padding={4}>
        <ul className="flex flex-col gap-4">
          {budgets.slice(0, MOST_BUDGETS).map(({ id, name, spent, limit }) => {
            const used = limit > 0 ? Math.round((spent / limit) * 100) : 100;
            const left = limit - spent;
            return (
              <li key={id} className="flex flex-col gap-1.5">
                <div className="flex items-baseline justify-between gap-3">
                  <Text maxLines={1}>{name}</Text>
                  <Text color="secondary" hasTabularNumbers>
                    {used}% used
                  </Text>
                </div>
                <Meter name={`budget-${id}`} label={`${name}: budget used`} value={Math.min(used, 100)} colour={budgetColour(spent, limit)} />
                <Text type="supporting" color="secondary" hasTabularNumbers>
                  <Amount name={`budget-left-${id}`}>{money(Math.abs(left), m.currency)}</Amount> {left < 0 ? "over" : "left this month"}
                </Text>
              </li>
            );
          })}
        </ul>
      </Card>
    </Part>
  );
}

export function PickUpReading({ reading }: { reading: Exclude<Extras["reading"], undefined> }) {
  const title = "Pick up reading";
  if (!reading) return <Part title={title}>{unread}</Part>;
  if (!reading.length) {
    return (
      <Part title={title}>
        <Nothing text="Articles, documents and notes you’ve started show up here." action="Find something to read" href="/feeds" />
      </Part>
    );
  }
  return (
    <Part title={title}>
      <Card padding={0}>
        <ul className="divide-y divide-border">
          {reading.map((r) => (
            <li key={r.id}>
              <NextLink href={r.href} className="flex items-center gap-3 px-4 py-3 -outline-offset-2 hover:bg-accent">
                <span className="flex min-w-0 flex-1 flex-col">
                  <Text weight="semibold" maxLines={2}>
                    {r.title}
                  </Text>
                  <Text type="supporting" color="secondary">
                    {dayLabel(r.day)}
                  </Text>
                </span>
                <ChevronRight aria-hidden className="-mr-1 h-4 w-4 shrink-0 text-muted-foreground" />
              </NextLink>
            </li>
          ))}
        </ul>
      </Card>
    </Part>
  );
}

export function Tasks({ tasks, today }: { tasks: Exclude<Extras["tasks"], undefined>; today: string }) {
  const title = "Tasks";
  if (!tasks) return <Part title={title}>{unread}</Part>;
  if (!tasks.total) {
    return (
      <Part title={title}>
        <Nothing text="Nothing open. A line that starts with “- [ ]” in any note becomes a task." />
      </Part>
    );
  }
  return (
    <Part title={title} more={{ label: tasks.total > tasks.tasks.length ? `All ${tasks.total} tasks` : "Open tasks", href: "/study?tab=tasks" }}>
      <Card padding={0}>
        <TaskList tasks={tasks.tasks} today={today} toggle={toggleTaskAction} />
      </Card>
    </Part>
  );
}

export function LatestActivities({ activities }: { activities: Exclude<Extras["activities"], undefined> }) {
  const title = "Latest activities";
  if (!activities) return <Part title={title}>{unread}</Part>;
  if (!activities.length) {
    return (
      <Part title={title}>
        <Nothing text="Runs, rides and gym sessions show up here once a watch is connected or files are uploaded." action="Upload activities" href="/body/activities/upload" />
      </Part>
    );
  }
  return (
    <Part title={title} more={{ label: "All activities", href: "/body/activities" }}>
      <ActivityList activities={activities} />
    </Part>
  );
}
