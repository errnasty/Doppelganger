import NextLink from "next/link";
import { Card } from "@astryxdesign/core/Card";
import { SymbolArt } from "@/components/symbols/symbol-art";
import { dayLabel, daysBetween, fullDay } from "@/lib/days";
import { cn } from "@/lib/utils";
import { money, percent, signed, type HomeInvestments } from "@/modules/money";
import { Amount } from "./amounts";
import { Nothing, Part, unread } from "./extras";

// Three ways to see the investments on Home. Someone adds the ones they want
// under Settings, Home. Percentages always show; amounts hide with the rest.

type Data = { data: HomeInvestments | null };
/** What the last close did to all of it together. */
type Last = { last?: { day: string; change: number; share: number | null } };

const MOST_MOVERS = 4;
const HREF = "/money/investments";
const more = { label: "Open", href: HREF };
const tone = (n: number) => (n > 0 ? "text-success" : n < 0 ? "text-destructive" : undefined);

function empty(data: HomeInvestments) {
  return data.connected || data.since ? (
    <Nothing text="The first figures come after the next market closes." />
  ) : (
    <Nothing text="Connect a broker to see it here." action="Connect a broker" href={HREF} />
  );
}

function Value({ data }: { data: HomeInvestments }) {
  return (
    <p className="editorial-display truncate text-2xl leading-tight tabular-nums">
      <Amount name="invested">{money(data.value, data.currency, true)}</Amount>
    </p>
  );
}

/** "Last 12 months", or since when, for someone who began later. */
const span = (since: string, today: string) => (daysBetween(since, today) >= 360 ? "Last 12 months" : `Since ${fullDay(since)}`);

export function InvestmentReturn({ data, last, today }: Data & Last & { today: string }) {
  const title = "Investment return";
  if (!data) return <Part title={title}>{unread}</Part>;
  if (!data.since || data.points.length < 2) return <Part title={title}>{empty(data)}</Part>;
  const total = data.points.at(-1)!;
  return (
    <Part title={title} more={more}>
      <Card padding={4}>
        <div className="flex flex-col gap-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <Value data={data} />
              <p className="text-sm text-muted-foreground">Total value</p>
            </div>
            {last && last.share !== null && (
              <div className="shrink-0 text-right">
                <p className={cn("font-semibold tabular-nums", tone(last.share))}>{percent(last.share)}</p>
                <p className="text-sm text-muted-foreground">Last close</p>
              </div>
            )}
          </div>
          <Line points={data.points} label={`Return, ${percent(total)}`} />
          <p className="flex justify-between gap-3 text-sm">
            <span className="text-muted-foreground">{span(data.since, today)}</span>
            <span className={cn("font-semibold tabular-nums", tone(total))}>{percent(total)}</span>
          </p>
        </div>
      </Card>
    </Part>
  );
}

const [WIDE, TALL] = [320, 88];

/** A small line with symbols below it. */
function Line({ points, label }: { points: number[]; label: string }) {
  const [low, high] = [Math.min(...points), Math.max(...points)];
  // Room above and below, so the line isn't cut and there is always something under it.
  const up = points.map((p) => 0.18 + ((p - low) / (high - low || 1)) * 0.78);
  const path = up.map((u, i) => `${i ? "L" : "M"}${((i / (up.length - 1)) * WIDE).toFixed(1)},${((1 - u) * TALL).toFixed(1)}`).join("");
  return (
    <div role="img" aria-label={label} className="relative h-24">
      <SymbolArt art={{ kind: "area", heights: up.map((u) => Math.round(u * 1000) / 1000) }} once="home-return" className="absolute inset-0 h-full text-brand" />
      <svg viewBox={`0 0 ${WIDE} ${TALL}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible">
        <path d={path} fill="none" stroke="var(--color-accent)" strokeWidth={2} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </svg>
    </div>
  );
}

export function InvestmentMovers({ data, last, today }: Data & Last & { today: string }) {
  const title = "Investment movers";
  if (!data) return <Part title={title}>{unread}</Part>;
  if (!data.movers.length) return <Part title={title}>{empty(data)}</Part>;
  // The ones that moved most, from the best to the worst.
  const rows = data.movers.slice(0, MOST_MOVERS).sort((a, b) => b.change - a.change);
  const { day } = rows[0];
  return (
    <Part title={title} more={more}>
      <Card padding={4}>
        <div className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between gap-3">
            {last && last.share !== null && last.day === day ? (
              <p className={cn("editorial-display text-2xl leading-tight tabular-nums", tone(last.share))}>{percent(last.share)}</p>
            ) : (
              <span />
            )}
            <p className="text-right text-sm text-muted-foreground">
              {last && last.day === day && (
                <>
                  <Amount name="invested-day">{signed(last.change, data.currency, true)}</Amount>{" "}
                </>
              )}
              {daysBetween(day, today) < 7 ? dayLabel(day) : fullDay(day)}
            </p>
          </div>
          <ul className="divide-y divide-border">
            {rows.map((m) => (
              <li key={m.id}>
                <NextLink href={`${HREF}/${m.id}`} className="flex min-h-11 items-center justify-between gap-3 rounded-sm hover:bg-accent">
                  <span className="min-w-0 truncate font-semibold">{m.symbol}</span>
                  <span className={cn("shrink-0 tabular-nums", tone(m.change))}>{percent(m.change)}</span>
                </NextLink>
              </li>
            ))}
          </ul>
        </div>
      </Card>
    </Part>
  );
}

/** From the largest part to the smallest, each a step paler. */
const SHADES = ["opacity-100", "opacity-75", "opacity-60", "opacity-45", "opacity-35", "opacity-25"];

export function InvestmentAllocation({ data }: Data) {
  const title = "Investment allocation";
  if (!data) return <Part title={title}>{unread}</Part>;
  const mix = data.mix.filter((s) => s.share > 0);
  if (!mix.length) return <Part title={title}>{empty(data)}</Part>;
  return (
    <Part title={title} more={more}>
      <Card padding={4}>
        <div className="flex flex-col gap-3">
          <Value data={data} />
          <div aria-hidden className="relative flex h-3 gap-0.5 overflow-hidden rounded-sm">
            {mix.map((s, i) => (
              <span key={s.name} className={cn("bg-brand motion-safe:animate-grow-x origin-left", SHADES[i])} style={{ width: `${s.share * 100}%` }} />
            ))}
            <SymbolArt art={{ kind: "fill" }} once="home-mix" className="absolute inset-0 h-full text-card" />
          </div>
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
            {mix.map((s, i) => (
              <li key={s.name} className="flex items-center gap-1.5">
                <span aria-hidden className={cn("h-2.5 w-2.5 rounded-sm bg-brand", SHADES[i])} />
                {s.name} <span className="font-semibold tabular-nums">{Math.round(s.share * 100)}%</span>
              </li>
            ))}
          </ul>
        </div>
      </Card>
    </Part>
  );
}
