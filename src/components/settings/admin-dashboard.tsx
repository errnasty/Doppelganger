import { ChevronDown } from "lucide-react";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import type { Dashboard } from "@/app/(app)/settings/admin/load";
import { Meter } from "@/components/meter";
import { Screen } from "@/components/screen";
import { TABS } from "@/components/shell/nav";
import { FEWEST_COUNTED, lastSeen, placeWords } from "@/lib/admin/status";
import { count } from "@/lib/ui/count";
import { cn } from "@/lib/utils";

const TONE = { good: "text-success", help: "text-star", none: "text-muted-foreground" };

/** How the app is doing for everyone the owner let in, without anything they keep in it. */
export function AdminDashboard({ data: { today, people, errorsInAll, failing, tabs } }: { data: Dashboard }) {
  const joined = people.filter((p) => p.joined);
  const totals = [
    { label: "opened it this week", value: `${joined.filter((p) => p.openedThisWeek).length} of ${joined.length}` },
    { label: "may need help", value: people.filter((p) => p.status.tone === "help").length },
    { label: "errors in 7 days", value: errorsInAll },
  ];
  return (
    <Screen>
      <Heading level={1}>Admin dashboard</Heading>
      <Card padding={0}>
        <dl className="grid grid-cols-3 divide-x divide-border">
          {totals.map((t) => (
            <div key={t.label} className="flex flex-col-reverse justify-end gap-1 p-4">
              <dt><Text type="supporting" color="secondary">{t.label}</Text></dt>
              <dd className="editorial-display text-2xl leading-tight tabular-nums">{t.value}</dd>
            </div>
          ))}
        </dl>
      </Card>

      <section className="flex flex-col gap-3">
        <Heading level={2}>People</Heading>
        {people.length ? (
          <Card padding={0}>
            <ul className="divide-y divide-border">
              {people.map((p) => (
                <li key={p.email}>
                  <Person person={p} />
                </li>
              ))}
            </ul>
          </Card>
        ) : (
          <Text color="secondary">Only you, so far.</Text>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-3">
          <Heading level={2}>Tabs used this week</Heading>
          {tabs && <Text type="supporting" color="secondary">You included</Text>}
        </div>
        {tabs ? (
          <Card padding={4}>
            <ul className="flex flex-col gap-4">
              {tabs.used.map(({ id, n }) => {
                const label = TABS.find((t) => t.id === id)!.label;
                return (
                  <li key={id} className="flex flex-col gap-1.5">
                    <span className="flex items-baseline justify-between gap-3">
                      <Text>{label}</Text>
                      <Text color="secondary" hasTabularNumbers>{n} of {tabs.of}</Text>
                    </span>
                    <Meter label={`${label}: people who opened it`} value={(100 * n) / tabs.of} colour={id === "home" ? "var(--color-accent)" : `hsl(var(--tab-${id}))`} />
                  </li>
                );
              })}
            </ul>
          </Card>
        ) : (
          <Text color="secondary">Shown once {FEWEST_COUNTED} people have been counted this week, so it never points to one person.</Text>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <Heading level={2}>Errors in 30 days</Heading>
        {failing.length ? (
          <Card padding={0}>
            <ul className="divide-y divide-border px-4">
              {failing.map((f) => (
                <li key={f.place} className="flex items-baseline justify-between gap-4 py-3">
                  <span className="flex min-w-0 flex-col [overflow-wrap:anywhere]">
                    <Text>{placeWords(f.place)}</Text>
                    <Text type="supporting" color="secondary">
                      {f.people > 0 && `${f.people === 1 ? "1 person" : `${f.people} people`}, `}last seen {lastSeen(f.day, today)}
                    </Text>
                  </span>
                  <Text color="secondary" hasTabularNumbers className="shrink-0">{count(f.times, "time")}</Text>
                </li>
              ))}
            </ul>
          </Card>
        ) : (
          <Text color="secondary">None.</Text>
        )}
      </section>
    </Screen>
  );
}

function Person({ person: p }: { person: Dashboard["people"][number] }) {
  const details = [
    p.setUp && { label: "Setup", value: `${p.setUp.done} of ${p.setUp.total}` },
    { label: "Connections", value: p.connections ? connectionWords(p.connections) : "Couldn't check" },
    { label: "Errors in 30 days", value: String(p.errors) },
    { label: "Weeks active", value: p.weeksActive },
  ].filter((d) => d !== null);
  const line = (
    <>
      <span className="flex min-w-0 flex-1 flex-col [overflow-wrap:anywhere]">
        <Text weight="semibold">{p.name}</Text>
        <Text type="supporting" color="secondary">{p.opened}</Text>
      </span>
      <span className={cn("max-w-[45%] text-right text-sm", TONE[p.status.tone])}>{p.status.text}</span>
    </>
  );
  if (!p.joined) return <div className="flex min-h-16 items-center gap-3 px-4 py-2">{line}</div>;
  return (
    <details className="group">
      <summary className="flex min-h-16 cursor-pointer list-none items-center gap-3 px-4 py-2 [&::-webkit-details-marker]:hidden">
        {line}
        <ChevronDown aria-hidden className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
      </summary>
      <dl className="flex flex-col gap-2 px-4 pb-4">
        {details.map((d) => (
          <div key={d.label} className="flex items-baseline justify-between gap-4">
            <dt><Text color="secondary">{d.label}</Text></dt>
            <dd><Text hasTabularNumbers>{d.value}</Text></dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

const connectionWords = ({ working, stopped }: { working: number; stopped: number }) =>
  !working && !stopped ? "None" : [working && `${working} working`, stopped && `${stopped} stopped`].filter(Boolean).join(", ");
