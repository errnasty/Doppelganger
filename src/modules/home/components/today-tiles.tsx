import { ChevronRight, TriangleAlert } from "lucide-react";
import { Heading } from "@astryxdesign/core/Heading";
import { Link } from "@astryxdesign/core/Link";
import { Text } from "@astryxdesign/core/Text";
import { dayLabel } from "@/lib/days";
import { money } from "@/modules/money";
import { hasBodyData } from "@/lib/vitals/types";
import type { loadHome } from "@/modules/home/queries";
import { Amount } from "./amounts";
import { CountUp } from "./opening";

type Data = Awaited<ReturnType<typeof loadHome>>;
type Tile = { label: string; href: string; value: React.ReactNode; note: React.ReactNode };

/** Four numbers for the day, each opening where it comes from, and any money to-dos. */
export function TodayTiles({ data }: { data: Data }) {
  const tiles = [readiness(data), cards(data), ...moneyTiles(data)];
  const todos = data.money?.todos ?? [];
  return (
    <section className="flex flex-col gap-3">
      <Heading level={2}>Today</Heading>
      <ul className="grid grid-cols-2 gap-x-5">
        {tiles.map((t) => (
          <li key={t.label} className="relative flex flex-col border-t border-border py-3">
            <Link href={t.href} color="inherit" className="after:absolute after:inset-0">
              {t.label}
            </Link>
            <span className="editorial-display text-2xl leading-tight tabular-nums">{t.value}</span>
            <Text type="supporting" color="secondary">
              {t.note}
            </Text>
          </li>
        ))}
      </ul>
      {todos.length > 0 && (
        <ul className="flex flex-col divide-y divide-border border-y border-border">
          {todos.map((t) => (
            <li key={t.id} className="relative flex min-h-11 items-center gap-3 py-2">
              <TriangleAlert aria-hidden className="h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" />
              <span className="min-w-0 flex-1">
                <Link href={t.href} color="inherit" className="after:absolute after:inset-0">
                  {t.text}
                </Link>
              </span>
              <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-muted-foreground" />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const none = (
  <span className="text-muted-foreground">
    <span aria-hidden>–</span>
    <span className="sr-only">No number yet</span>
  </span>
);

function readiness({ body, bodyOff, today }: Data): Tile {
  const base = { label: "Readiness", href: "/body" };
  const now = body?.readiness;
  if (now) {
    const note = now.date === today ? now.caption : `${now.caption}, ${dayLabel(now.date)}`;
    return { ...base, value: <CountUp value={Math.round(now.value)} />, note };
  }
  const note = bodyOff
    ? "Not set up yet"
    : !body
      ? "Can’t be reached right now"
      : !body.garmin.needs_login
        ? "Waiting for your watch"
        : body.garmin.apple_at
          ? "Needs a few nights of sleep"
          : hasBodyData(body.garmin)
            ? "Needs a watch"
            : "Connect Garmin";
  return { ...base, value: none, note };
}

function cards({ cards: { due, minutes, total } }: Data): Tile {
  return {
    label: "Cards due",
    href: due ? "/study?tab=review" : "/study",
    value: <CountUp value={due} />,
    note: due ? `About ${minutes === 1 ? "a minute" : `${minutes} minutes`}` : total ? "All reviewed" : "No cards yet",
  };
}

function moneyTiles({ money: m }: Data): Tile[] {
  const label = "Left to spend today";
  if (!m) return [{ label, href: "/money", value: none, note: "Can’t be read right now" }];
  const { left, allowance } = m.spending;
  const spend: Tile =
    left !== null && allowance !== null
      ? {
          label,
          href: "/money/budgets",
          value: <Amount>{money(left, m.currency)}</Amount>,
          note: allowance ? (
            <>
              of <Amount>{money(allowance, m.currency)}</Amount>
            </>
          ) : (
            "This month’s budgets are used up"
          ),
        }
      : m.hasAccounts
        ? { label, href: "/money/budgets", value: none, note: "Set a budget" }
        : { label, href: "/money/accounts/new", value: none, note: "Add an account" };
  return [
    spend,
    {
      label: "To sort",
      href: m.toSort ? "/money/transactions?review=1" : "/money/transactions",
      value: <CountUp value={m.toSort} />,
      note: m.toSort ? "Payments to check" : "Nothing waiting",
    },
  ];
}
