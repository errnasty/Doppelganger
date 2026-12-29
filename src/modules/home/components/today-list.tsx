import { CalendarDays, ChevronRight, TriangleAlert } from "lucide-react";
import { Card } from "@astryxdesign/core/Card";
import { Link } from "@astryxdesign/core/Link";
import { Text } from "@astryxdesign/core/Text";
import { TABS, type TabId } from "@/components/shell/nav";
import { dayLabel } from "@/lib/days";
import { money } from "@/modules/money";
import type { loadHome } from "@/modules/home/queries";
import { Amount } from "./amounts";
import { CountUp } from "./opening";
import { Section } from "./section";

type Data = Awaited<ReturnType<typeof loadHome>>;
type Row = { tab: TabId; label: string; href: string; value: React.ReactNode; note: React.ReactNode; /** There is a number to show. */ known: boolean };

/** Four numbers for the day, each opening where it comes from, and any to-dos. `known`: only the ones there are numbers for. */
export function TodayList({ data, more, known = false }: { data: Data; more: { id: string; text: string; href: string }[]; known?: boolean }) {
  const day = [readiness(data), cards(data), ...moneyRows(data)];
  // In the evening, how ready someone was this morning matters least, and what's left to do most.
  const rows = (data.evening ? [...moneyRows(data), day[1], day[0]] : day).filter((r) => r.known || !known);
  const todos = [...more, ...(data.money?.todos ?? [])];
  if (!rows.length && !todos.length) return null;
  return (
    <Section title="Today" tab="home" icon={CalendarDays}>
      <Card padding={0}>
        <ul className="divide-y divide-border px-4 py-0.5">
          {rows.map((r) => (
            <li key={r.label} className="relative flex items-center gap-3 py-1 lg:py-1.5">
              <TabBadge tab={r.tab} />
              <span className="flex min-w-0 flex-1 flex-col">
                <Link href={r.href} color="inherit" className="after:absolute after:inset-0">
                  {r.label}
                </Link>
                <Text type="supporting" color="secondary">
                  {r.note}
                </Text>
              </span>
              <span className="editorial-display shrink-0 text-xl leading-tight tabular-nums">{r.value}</span>
            </li>
          ))}
          {todos.map((t) => (
            <li key={t.id} className="relative flex min-h-11 items-center gap-3 py-1.5">
              <span className="grid w-8 shrink-0 place-items-center">
                <TriangleAlert aria-hidden className="h-4 w-4 text-warning" />
              </span>
              <span className="min-w-0 flex-1">
                <Link href={t.href} color="inherit" className="after:absolute after:inset-0">
                  {t.text}
                </Link>
              </span>
              <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-muted-foreground" />
            </li>
          ))}
        </ul>
      </Card>
    </Section>
  );
}

/** Which tab a number comes from: its icon, in its colour. */
function TabBadge({ tab }: { tab: TabId }) {
  const Icon = TABS.find((t) => t.id === tab)!.icon;
  return (
    <span aria-hidden data-tab={tab} className="tinted-badge grid h-8 w-8 shrink-0 place-items-center rounded-full text-brand">
      <Icon className="h-4 w-4" />
    </span>
  );
}

const none = (
  <span className="text-muted-foreground">
    <span aria-hidden>–</span>
    <span className="sr-only">No number yet</span>
  </span>
);

function readiness({ body, bodyOff, bodyLate, today }: Data): Row {
  const base = { tab: "body" as const, label: "Readiness", href: "/body" };
  const now = body?.readiness;
  if (now) {
    const note = now.date === today ? now.caption : `${now.caption}, ${dayLabel(now.date)}`;
    return { ...base, value: <CountUp value={Math.round(now.value)} />, note, known: true };
  }
  const note = bodyOff
    ? "Not set up yet"
    : !body
      ? bodyLate
        ? "Waking up"
        : "Can’t be reached right now"
      : !body.garmin.needs_login
        ? "Waiting for your watch"
        : body.garmin.apple_at
          ? "Needs a few nights of sleep"
          : "Needs a watch";
  return { ...base, value: none, note, known: false };
}

function cards({ cards: { due, minutes, total } }: Data): Row {
  return {
    tab: "mind",
    label: "Cards due",
    href: due ? "/study?tab=review" : "/study",
    value: <CountUp name="cards-due" value={due} />,
    note: due ? `About ${minutes === 1 ? "a minute" : `${minutes} minutes`}` : total ? "All reviewed" : "No cards yet",
    known: total > 0,
  };
}

function moneyRows({ money: m }: Data): Row[] {
  const [tab, label] = ["money" as const, "Left to spend today"];
  if (!m) return [{ tab, label, href: "/money", value: none, note: "Can’t be read right now", known: false }];
  const { left, allowance } = m.spending;
  const spend: Row =
    left !== null && allowance !== null
      ? {
          tab,
          label,
          href: "/money/budgets",
          value: <Amount name="left-today">{money(left, m.currency)}</Amount>,
          note: allowance ? (
            <>
              of <Amount>{money(allowance, m.currency)}</Amount>
            </>
          ) : (
            "This month’s budgets are used up"
          ),
          known: true,
        }
      : m.hasAccounts
        ? { tab, label, href: "/money/budgets", value: none, note: "Set a budget", known: false }
        : { tab, label, href: "/money/accounts/new", value: none, note: "Add an account", known: false };
  return [
    spend,
    {
      tab,
      label: "To sort",
      href: m.toSort ? "/money/transactions?review=1" : "/money/transactions",
      value: <CountUp name="to-sort" value={m.toSort} />,
      note: m.toSort ? "Payments to check" : "Nothing waiting",
      known: m.hasAccounts,
    },
  ];
}
