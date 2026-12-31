import { Suspense } from "react";
import { BarChart } from "@/components/charts/bar-chart";
import { Skeleton } from "@/components/ui/skeleton";
import { daysLeft, isLow, lasting, loadCredit, TOP_UP, usualDay } from "@/lib/ai/credit";
import { usd } from "@/lib/ai/dollars";
import { loadSpending } from "@/lib/ai/spend-store";
import { dayLabel } from "@/lib/days";
import { report } from "@/lib/problems/report";
import { getTimezone } from "@/lib/profile/timezone";
import { Setting } from "./row";

const USES = [
  ["ask", "Ask"],
  ["brief", "Daily Brief"],
  ["other", "Tags, flashcards and the rest"],
] as const;

/** For the owner only, who pays: what the AI costs and how long the credit lasts. */
export function AiCost({ userId }: { userId: string }) {
  return (
    <Setting id="cost" wide>
      <Suspense fallback={<Skeleton className="h-96 w-full" />}>
        <Costs userId={userId} />
      </Suspense>
    </Setting>
  );
}

async function Costs({ userId }: { userId: string }) {
  const missed = (what: string) => (err: unknown) => {
    report(`Settings: ${what}`, err, { userId });
    return null;
  };
  const zone = await getTimezone(userId);
  const [credit, spending] = await Promise.all([loadCredit().catch(missed("AI credit")), loadSpending(zone).catch(missed("AI spending"))]);
  // OpenRouter's days begin at midnight UTC, which is some other time here.
  const begins = new Date().setUTCHours(0, 0, 0, 0);
  const dayStart = new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "numeric", minute: "2-digit", hour12: true }).format(begins);
  const days = spending?.days ?? [];
  const perDay = credit ? usualDay(credit, days) : 0;
  const lasts = credit ? daysLeft(credit.left, perDay) : null;
  const low = credit !== null && isLow(credit.left, lasts);
  const question = spending?.question;
  const total = USES.reduce((sum, [use]) => sum + (spending?.uses[use] ?? 0), 0);
  return (
    <div className="flex flex-col gap-5 text-sm">
      {credit ? (
        <>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-muted-foreground">Credit left</p>
              <p className="editorial-display text-2xl tabular-nums">{credit.left === null ? "OpenRouter doesn’t say" : usd(credit.left)}</p>
              {lasts !== null && (
                <p className={low ? "text-warning" : "text-muted-foreground"}>
                  {low ? "Time to top up. " : ""}Lasts {lasting(lasts)} at about {usd(perDay)} a day
                </p>
              )}
            </div>
            <a href={TOP_UP} target="_blank" rel="noreferrer" className="tap-area font-medium underline decoration-border underline-offset-4 hover:decoration-current">
              Top up at OpenRouter
            </a>
          </div>
          <Figures
            rows={[
              ["Today", usd(credit.today)],
              ["This week", usd(credit.week)],
              ["This month", usd(credit.month)],
            ]}
          />
        </>
      ) : (
        <p className="text-muted-foreground">OpenRouter couldn’t be asked about your credit just now.</p>
      )}
      {question && (
        <p>
          A question costs about <span className="font-medium">{usd(question.cost)}</span>. It reads {tokens(question.input)} tokens and writes {tokens(question.output)}, on average over{" "}
          {question.count === 1 ? "1 question" : `${question.count.toLocaleString("en-GB")} questions`}.
        </p>
      )}
      {total > 0 ? (
        <>
          <BarChart
            title="AI cost each day"
            empty="Nothing spent yet."
            bars={days.map(({ day, cost }) => ({ name: dayLabel(day), tick: dayLabel(day), value: cost, label: usd(cost) }))}
          />
          <div>
            <p className="font-medium">Cost by feature, last 30 days</p>
            <Figures rows={USES.map(([use, label]) => [label, usd(spending!.uses[use])])} />
          </div>
        </>
      ) : (
        <p className="text-muted-foreground">Costs per question and per day start from your next question.</p>
      )}
      <p className="text-xs text-muted-foreground">
        These are OpenRouter’s own charges, for everyone who uses the app. OpenRouter starts a new day at {dayStart} your time, so Today can differ from the chart. Claude is billed by Anthropic and isn’t in here.
      </p>
    </div>
  );
}

const tokens = (n: number) => Math.round(n).toLocaleString("en-GB");

function Figures({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="divide-y divide-border">
      {rows.map(([label, value]) => (
        <div key={label} className="flex items-baseline justify-between gap-4 py-2">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
