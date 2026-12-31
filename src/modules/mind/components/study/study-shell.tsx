"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { BarChart3, Brain, CalendarDays, CheckSquare, HelpCircle, Layers } from "lucide-react";
import { cn } from "@/lib/utils";
import { useKeepInView } from "@/components/shell/use-keep-in-view";
import { utcKey } from "@/modules/mind/lib/study/calendar";
import { useToday } from "@/modules/mind/components/study/use-today";
import dynamic from "next/dynamic";
import { Spinner } from "@/components/ui/spinner";
import type { Knowledge } from "@/modules/mind/lib/srs/knowledge";
import { StatsOverview } from "./stats-overview";

// Only one tab renders at a time, so everything but the default Overview tab
// is code-split: the /study route chunk stays small and a tab's code is
// fetched the first time it's opened (then cached). next/dynamic needs its
// options inline as object literals, hence the repetition.
function TabLoading() {
  return (
    <div className="flex justify-center py-16">
      <Spinner className="h-5 w-5 text-muted-foreground" />
    </div>
  );
}
// Which day a card falls on depends on where you are, which the server can't know.
const CalendarView = dynamic(() => import("./calendar-view").then((m) => m.CalendarView), { loading: TabLoading, ssr: false });
const TasksView = dynamic(() => import("@/modules/mind/components/tasks/tasks-view").then((m) => m.TasksView), { loading: TabLoading });
const ReviewView = dynamic(() => import("@/modules/mind/components/review/review-view").then((m) => m.ReviewView), { loading: TabLoading });
const QuizTab = dynamic(() => import("./quiz-tab").then((m) => m.QuizTab), { loading: TabLoading });
const CardsTab = dynamic(() => import("./cards-tab").then((m) => m.CardsTab), { loading: TabLoading });
const SessionRunner = dynamic(() => import("./session-runner").then((m) => m.SessionRunner), { loading: TabLoading });
import { lastLocation } from "@/modules/mind/lib/last-location";
import type { StudyStats, CalendarEntry } from "@/modules/mind/actions/study";
import type { TaskRow } from "@/modules/mind/actions/tasks";
import type { DueCard, LeechCard } from "@/modules/mind/actions/review";
import type { QuizListItem } from "@/modules/mind/actions/quiz";
import type { SessionPlan } from "@/modules/mind/actions/study-session";
import { replaceUrl } from "@/lib/ui/replace-url";
import { STUDY_TABS, type StudyTab } from "@/modules/mind/lib/study/tabs";


const LOOKS: Record<StudyTab, { label: string; icon: React.ReactNode }> = {
  overview: { label: "Overview", icon: <BarChart3 className="h-3.5 w-3.5" /> },
  tasks: { label: "Tasks", icon: <CheckSquare className="h-3.5 w-3.5" /> },
  review: { label: "Review", icon: <Brain className="h-3.5 w-3.5" /> },
  quiz: { label: "Quiz", icon: <HelpCircle className="h-3.5 w-3.5" /> },
  cards: { label: "Cards", icon: <Layers className="h-3.5 w-3.5" /> },
  calendar: { label: "Calendar", icon: <CalendarDays className="h-3.5 w-3.5" /> },
};
const TABS = STUDY_TABS.map((id) => ({ id, ...LOOKS[id] }));

export function StudyShell({
  defaultTab,
  stats,
  tasks,
  dueCards,
  totalCards,
  dueCount,
  calendar,
  reviewScopeLabel,
  leeches,
  quizzes,
  quizId,
  sessionPlan,
  knowledge,
}: {
  defaultTab: StudyTab;
  stats: StudyStats;
  tasks: TaskRow[];
  dueCards: DueCard[];
  totalCards: number;
  dueCount: number;
  calendar: CalendarEntry[];
  reviewScopeLabel?: string | null;
  leeches?: LeechCard[];
  quizzes: QuizListItem[];
  /** Deep-link straight into taking a just-generated quiz. */
  quizId?: string | null;
  /** Composed "Today's session" plan (due cards + quiz + overdue tasks). */
  sessionPlan: SessionPlan;
  knowledge: Knowledge | null;
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [tab, setTab] = useState<StudyTab>(defaultTab);
  const [inSession, setInSession] = useState(false);
  const strip = useKeepInView<HTMLDivElement>(tab);

  // Only when the address asks for another tab. Done on arrival too, it would
  // undo a tap made while the page was still loading.
  const [asked, setAsked] = useState(defaultTab);
  if (asked !== defaultTab) {
    setAsked(defaultTab);
    setTab(defaultTab);
  }

  // Resume: on a bare visit (no explicit ?tab), restore the last tab used so
  // "Study" lands where you left off instead of always on Overview.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("tab")) return;
    const saved = lastLocation.getStudyTab();
    if (saved && saved !== "overview" && TABS.some((t) => t.id === saved)) {
      setTab(saved as StudyTab);
      const url = new URL(window.location.href);
      url.searchParams.set("tab", saved);
      replaceUrl(url.toString());
    }
  }, []);

  // Due-today task count for the Tasks tab badge (overdue + due today).
  const todayKey = useToday();
  const taskDue = tasks.filter(
    (t) => !t.done && t.dueDate && utcKey(new Date(t.dueDate)) <= todayKey,
  ).length;

  function select(next: StudyTab) {
    setTab(next);
    lastLocation.setStudyTab(next);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", next);
    replaceUrl(url.toString());
    // The hub is a client shell — tab data is fetched at page load and tabs
    // don't refetch on switch. Pull fresh server data when entering a data tab
    // so newly-added/-completed tasks and graded cards always show (the "tasks
    // don't sync" symptom). Calendar fetches its own range on demand.
    if (next !== "calendar") startTransition(() => router.refresh());
  }

  // Today's Session takes over the whole hub while it runs — a focused,
  // full-height flow rather than a tab.
  if (inSession) {
    return (
      <SessionRunner
        plan={sessionPlan}
        onExit={() => {
          setInSession(false);
          startTransition(() => router.refresh());
        }}
      />
    );
  }

  return (
    <div className="flex h-full flex-col">
      <div className="section-room shrink-0 border-b border-border">
      <div ref={strip} className="study-tabs flex items-center overflow-x-auto py-1 [scrollbar-width:none] sm:gap-1 sm:px-3 sm:py-2.5">
        {TABS.map((t) => {
          const active = tab === t.id;
          // Brass badges: due flashcards on Review, due tasks on Tasks.
          const badge =
            t.id === "review"
              ? dueCount > 0 ? dueCount : undefined
              : t.id === "tasks"
                ? taskDue > 0 ? taskDue : undefined
                : undefined;
          return (
            <button
              key={t.id}
              onClick={() => select(t.id)}
              aria-current={active ? "page" : undefined}
              className={cn(
                "tap-area flex shrink-0 items-center rounded-full py-1.5 transition-colors sm:gap-1.5 sm:rounded-md sm:px-3 sm:text-sm",
                active
                  ? "bg-accent font-semibold text-foreground"
                  : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
              )}
            >
              <span className={cn("hidden sm:block", active && "text-brand")}>{t.icon}</span>
              {t.label}
              {badge !== undefined && (
                <span
                  className="study-badge rounded-full font-medium tabular-nums sm:px-1.5 sm:text-xs"
                  style={{ color: "hsl(var(--brand))", background: "hsl(var(--brand) / 0.08)" }}
                >
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {tab === "overview" && (
          <StatsOverview
            stats={stats}
            knowledge={knowledge}
            canStartSession={sessionPlan.cards.length > 0 || sessionPlan.overdueTasks.length > 0}
            sessionSummary={{
              cards: sessionPlan.cards.length,
              dueCount: sessionPlan.dueCount,
              tasks: sessionPlan.overdueTasks.length,
              quizTitle: sessionPlan.quiz?.title ?? null,
            }}
            onStartSession={() => setInSession(true)}
          />
        )}
        {tab === "tasks" && <TasksView tasks={tasks} />}
        {tab === "review" && (
          <ReviewView
            cards={dueCards}
            total={totalCards}
            due={dueCount}
            scopeLabel={reviewScopeLabel}
            leeches={leeches ?? []}
          />
        )}
        {tab === "quiz" && <QuizTab quizzes={quizzes} initialQuizId={quizId} />}
        {tab === "cards" && <CardsTab />}
        {tab === "calendar" && <CalendarView initial={calendar} />}
      </div>
    </div>
  );
}
