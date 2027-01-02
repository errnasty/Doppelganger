import { LoadNotice } from "@/components/load-notice";
import { reportMissing } from "@/lib/problems/report";
import { db } from "@/lib/db";
import { and, eq } from "drizzle-orm";
import { directoryFolders, directoryItems } from "@/modules/mind/db/schema";
import { requireUser } from "@/lib/auth";
import { fetchStudyStats, fetchCalendar, type StudyStats, type CalendarEntry } from "@/modules/mind/actions/study";
import { fetchTasks, type TaskRow } from "@/modules/mind/actions/tasks";
import { fetchDueCards, fetchCardStats, fetchLeeches, type DueCard, type StudyScope, type LeechCard } from "@/modules/mind/actions/review";
import { fetchQuizzesAction, type QuizListItem } from "@/modules/mind/actions/quiz";
import { composeTodaySession, type SessionPlan } from "@/modules/mind/actions/study-session";
import { KnowledgeSection, loadStat } from "@/modules/home";
import { StudyShell } from "@/modules/mind/components/study/study-shell";
import { isStudyTab } from "@/modules/mind/lib/study/tabs";

export const metadata = { title: "Study" };

export const dynamic = "force-dynamic";

type Search = Promise<{ tab?: string; folder?: string; item?: string; quiz?: string }>;

export default async function StudyPage({ searchParams }: { searchParams: Search }) {
  const sp = await searchParams;
  const tab = isStudyTab(sp.tab) ? sp.tab : "overview";
  const { user } = await requireUser();

  // Optional review scope: "study this folder/note". Review uses the scoped due
  // set; the rest of the hub (stats/tasks/calendar) stays library-wide.
  const scope: StudyScope = { folderId: sp.folder ?? null, itemId: sp.item ?? null };
  const isScoped = !!(scope.folderId || scope.itemId);
  // Runs in parallel with the panel batch below (awaited alongside it) — the
  // label lookup must not add a serial round-trip in front of six queries.
  const scopeLabelPromise: Promise<string | null> = scope.folderId
    ? db
        .select({ name: directoryFolders.name })
        .from(directoryFolders)
        .where(and(eq(directoryFolders.id, scope.folderId), eq(directoryFolders.userId, user.id)))
        .limit(1)
        .then(([f]) => f?.name ?? null)
    : scope.itemId
      ? db
          .select({ title: directoryItems.title })
          .from(directoryItems)
          .where(and(eq(directoryItems.id, scope.itemId), eq(directoryItems.userId, user.id)))
          .limit(1)
          .then(([i]) => i?.title ?? null)
      : Promise.resolve(null);

  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0);
  const to = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);

  let stats: StudyStats = {
    itemsWeek: 0, notesWeek: 0, cardsReviewedWeek: 0, dueToday: 0, totalCards: 0,
    dueTasks: 0, dueSubjects: [], problem: null, retentionBySubject: [],
  };
  let tasks: TaskRow[] = [];
  let dueCards: DueCard[] = [];
  let totalCards = 0;
  let dueCardsCount = 0;
  let calendar: CalendarEntry[] = [];
  let leeches: LeechCard[] = [];
  let quizzes: QuizListItem[] = [];
  let sessionPlan: SessionPlan = { cards: [], dueCount: 0, overdueTasks: [], quiz: null };

  // allSettled (not Promise.all): one failing panel query must not blank the
  // whole Study hub. Each panel falls back to its own empty default.
  const [statsR, tasksR, dueR, cardStatsR, calR, scopeLabelR, leechR, quizzesR, sessionR, knowledgeR] = await Promise.allSettled([
    fetchStudyStats(),
    fetchTasks(),
    fetchDueCards(50, isScoped ? scope : undefined),
    fetchCardStats(isScoped ? scope : undefined),
    fetchCalendar(from.toISOString(), to.toISOString()),
    scopeLabelPromise,
    fetchLeeches(),
    fetchQuizzesAction(),
    composeTodaySession(user.id),
    loadStat(user.id, "knowledge"),
  ]);
  const scopeLabel = scopeLabelR.status === "fulfilled" ? scopeLabelR.value : null;
  if (leechR.status === "fulfilled") leeches = leechR.value;
  if (statsR.status === "fulfilled") stats = statsR.value;
  if (tasksR.status === "fulfilled") tasks = tasksR.value;
  if (dueR.status === "fulfilled") dueCards = dueR.value;
  if (cardStatsR.status === "fulfilled") {
    totalCards = cardStatsR.value.total;
    dueCardsCount = cardStatsR.value.due;
  }
  if (calR.status === "fulfilled") calendar = calR.value;
  if (quizzesR.status === "fulfilled") quizzes = quizzesR.value;
  if (sessionR.status === "fulfilled") sessionPlan = sessionR.value;
  const missing = reportMissing(
    "Mind: Study",
    {
      "the overview": statsR, tasks: tasksR, "cards due": dueR, "card counts": cardStatsR, "the calendar": calR,
      "difficult cards": leechR, quizzes: quizzesR, "today's session": sessionR, Knowledge: knowledgeR,
    },
    user.id,
  );

  // Without the overview or the card counts, its zeros mean nothing.
  if (statsR.status === "rejected" || cardStatsR.status === "rejected") stats = { ...stats, problem: stats.problem ?? missing };

  return (
    <>
      <LoadNotice code={missing ?? stats.problem} />
      <StudyShell
        defaultTab={tab}
        stats={stats}
        tasks={tasks}
        dueCards={dueCards}
        totalCards={totalCards}
        dueCount={dueCardsCount}
        calendar={calendar}
        reviewScopeLabel={isScoped ? scopeLabel : null}
        leeches={leeches}
        quizzes={quizzes}
        quizId={sp.quiz ?? null}
        sessionPlan={sessionPlan}
        knowledge={knowledgeR.status === "fulfilled" && <KnowledgeSection data={knowledgeR.value} />}
      />
    </>
  );
}
