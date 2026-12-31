"use client";

import { count } from "@/lib/ui/count";
import { NoCards } from "./no-cards";
import { useRouter } from "next/navigation";
import { Play } from "lucide-react";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { Meter } from "@/components/meter";
import type { StudyStats } from "@/modules/mind/actions/study";
import { type Knowledge, NEWS_POINTS, READING_POINTS } from "@/modules/mind/lib/srs/knowledge";

export type SessionSummary = {
  /** Cards in this session (capped). */
  cards: number;
  /** Total cards due (may exceed `cards`). */
  dueCount: number;
  tasks: number;
  quizTitle: string | null;
};

export function StatsOverview({
  stats,
  canStartSession = false,
  sessionSummary,
  onStartSession,
  knowledge,
}: {
  stats: StudyStats;
  knowledge: Knowledge | null;
  canStartSession?: boolean;
  sessionSummary?: SessionSummary;
  onStartSession?: () => void;
}) {
  const router = useRouter();
  const week = [
    { label: "Cards reviewed", value: stats.cardsReviewedWeek },
    { label: "Added to your Directory", value: stats.itemsWeek },
    { label: "Notes written", value: stats.notesWeek },
  ];

  // "Today's session" auto-composer summary — driven by the composed plan.
  const summary = sessionSummary ?? {
    cards: stats.dueToday,
    dueCount: stats.dueToday,
    tasks: stats.dueTasks,
    quizTitle: null,
  };
  const hasSession = canStartSession || summary.cards + summary.tasks > 0;
  const heroCount = summary.cards > 0 ? summary.cards : summary.tasks > 0 ? summary.tasks : 0;
  const heroLabel = summary.cards > 0 ? (summary.cards === 1 ? "card to review" : "cards to review") : summary.tasks > 0 ? "tasks due" : "quiz ready";
  const sessionLine = (() => {
    const parts: string[] = [];
    // What comes on top of the number above it.
    if (summary.cards > 0 && summary.tasks > 0) parts.push(count(summary.tasks, "task"));
    if (summary.quizTitle && heroCount > 0) parts.push("a quiz");
    return parts.length > 0 ? `And ${parts.join(" and ")}.` : null;
  })();

  // #26 Weakest subject = lowest retention (with enough cards to matter).
  const ranked = stats.retentionBySubject.filter((s) => s.cards >= 3);
  const weakest = ranked.length > 1 ? ranked[ranked.length - 1] : null;

  // With part of it unread, a zero may not be one.
  const shown = (n: number) => (stats.problem && n === 0 ? "–" : n);

  // Before the first card, a week of zeros says nothing. The way to begin does.
  if (stats.totalCards === 0 && stats.cardsReviewedWeek === 0 && !hasSession && !stats.problem) {
    return (
      <div className="flex min-h-full flex-col items-center justify-center px-6 py-16">
        <h1 className="sr-only">Study</h1>
        <NoCards />
      </div>
    );
  }
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6 px-4 pb-24 pt-6 [font-family:var(--font-family-body)] lg:pb-10">
      <Heading level={1}>Study</Heading>

      {hasSession ? (
        <section className="flex flex-col gap-3">
          <Heading level={2}>Today’s session</Heading>
          <Card padding={4}>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 flex-col">
                <span className="flex flex-wrap items-baseline gap-x-2">
                  <Text type="display-2" hasTabularNumbers>
                    {heroCount}
                  </Text>
                  <Text color="secondary">
                    {heroLabel}
                    {summary.dueCount > summary.cards && `, of ${summary.dueCount} due`}
                  </Text>
                </span>
                {sessionLine && <Text color="secondary">{sessionLine}</Text>}
              </div>
              <div className="flex shrink-0 gap-2">
                <Button
                  label="Start session"
                  variant="primary"
                  icon={<Play className="h-4 w-4 fill-current" />}
                  onClick={() => (onStartSession ? onStartSession() : router.push("/study?tab=review"))}
                />
                <Button label="Review only" onClick={() => router.push("/study?tab=review")} />
              </div>
            </div>
          </Card>
        </section>
      ) : (
        <Text color="secondary">{stats.totalCards > 0 ? "You’re caught up on review." : stats.problem ? "Your cards couldn’t all be read." : "No flashcards yet."}</Text>
      )}

      <section className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-3">
          <Heading level={2}>Last 7 days</Heading>
          <Text color="secondary" hasTabularNumbers>
            {count(stats.totalCards, "card")} in all
          </Text>
        </div>
        <Card padding={0}>
          <dl className="divide-y divide-border px-4">
            {week.map((w) => (
              <div key={w.label} className="flex min-h-11 items-center justify-between gap-3 py-2">
                <dt>
                  <Text>{w.label}</Text>
                </dt>
                <dd className="editorial-display text-xl leading-tight tabular-nums">{shown(w.value)}</dd>
              </div>
            ))}
          </dl>
        </Card>
      </section>

      {knowledge && <KnowledgeParts knowledge={knowledge} />}

      {stats.retentionBySubject.length > 0 && (
        <section className="flex flex-col gap-3">
          <div className="flex flex-col">
            <Heading level={2}>Retention</Heading>
            <Text type="supporting" color="secondary">
              {weakest ? `${weakest.subject} is your lowest, so review it next.` : "Estimated from your reviews."}
            </Text>
          </div>
          <Card padding={4}>
            <ul className="flex flex-col gap-4">
              {stats.retentionBySubject.map((s) => (
                <li key={s.subject} className="flex flex-col gap-1.5">
                  <span className="flex items-baseline justify-between gap-3">
                    <Text maxLines={1}>{s.subject}</Text>
                    <span className="shrink-0">
                      <Text color="secondary" hasTabularNumbers>
                        {s.pct}% of {count(s.cards, "card")}
                      </Text>
                    </span>
                  </span>
                  <Meter label={`${s.subject}: how much you remember`} value={s.pct} colour="var(--color-accent)" />
                </li>
              ))}
            </ul>
          </Card>
        </section>
      )}
    </div>
  );
}

const inPoints = (n: number) => String(Math.round(n * 10) / 10);

/** What the Knowledge stat on Home is made of. */
function KnowledgeParts({ knowledge: { value, progress, parts } }: { knowledge: Knowledge }) {
  const rows = [
    { label: "Flashcards", value: inPoints(parts.cards), of: null },
    { label: "Reading", value: inPoints(parts.reading), of: READING_POINTS },
    { label: "News in 7 days", value: inPoints(parts.news), of: NEWS_POINTS },
  ];
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <Heading level={2}>Knowledge</Heading>
        <Text color="secondary" hasTabularNumbers>{value === null ? progress : `${value} of 100`}</Text>
      </div>
      <Card padding={0}>
        <dl className="divide-y divide-border px-4">
          {rows.map((r) => (
            <div key={r.label} className="flex min-h-11 items-center justify-between gap-3 py-2">
              <dt>
                <Text>{r.label}</Text>
              </dt>
              <dd className="flex items-baseline gap-1.5">
                <span className="editorial-display text-xl leading-tight tabular-nums">{r.value}</span>
                {r.of && <Text type="supporting" color="secondary" hasTabularNumbers>of {r.of}</Text>}
              </dd>
            </div>
          ))}
        </dl>
      </Card>
    </section>
  );
}
