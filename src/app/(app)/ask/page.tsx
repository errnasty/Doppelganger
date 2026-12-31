import { userModelChoice } from "@/lib/ai/user-model";
import { isOwner } from "@/lib/allowed-emails";
import { requireUser } from "@/lib/auth";
import { getStart } from "@/lib/start/store";
import { plannedOn } from "@/modules/body";
import { listSkills } from "@/modules/home";
import { MOST_STARTERS, starters } from "@/lib/about/starters";
import { todayFor } from "@/lib/profile/timezone";
import { vitals, vitalsConfigured } from "@/lib/vitals/client";
import { todaySchema, trainingPlanSchema } from "@/lib/vitals/types";
import { getLastRead, getOpenTasks, hasBegun } from "@/modules/mind";
import { listAccounts, loadDailyMoney } from "@/modules/money";
import { AskShell } from "@/modules/mind/components/ask/ask-shell";
import { listThreads, loadThread, type ThreadMessage } from "@/modules/mind/actions/ask-threads";

export const metadata = { title: "Ask" };

export const dynamic = "force-dynamic";

const BEGIN = [
  "Help me choose one skill to practise this month",
  "Make me a gentle four-week plan to start running",
  "How do flashcards help you remember things?",
  "What makes a good note?",
];
/** Anything that can't be read now is left out of the questions. */
const orNot = <T,>(work: Promise<T>): Promise<T | null> => work.catch(() => null);

/** Today's questions, from what there is to answer them with. The rest help someone begin. */
async function suggest(userId: string, sample: boolean): Promise<{ suggestions: string[]; fresh: boolean }> {
  const today = await todayFor(userId);
  // Body's server may be asleep: what it last said will do.
  const body = vitalsConfigured();
  const [day, plan, money, tasks, lastRead, skills, accounts, begun, start] = await Promise.all([
    body ? orNot(vitals("/today", { schema: todaySchema, patient: false })) : null,
    body ? orNot(vitals("/training-plan", { schema: trainingPlanSchema, patient: false })) : null,
    orNot(loadDailyMoney(userId, today)),
    orNot(getOpenTasks(userId)),
    orNot(getLastRead(userId, 1)),
    listSkills(userId),
    listAccounts(userId),
    hasBegun(userId, new Date()),
    getStart(userId),
  ]);
  const score = day?.date === today && day.score?.trusted ? day.score.value : null;
  const planned = await orNot(plannedOn(userId, today, plan?.today === today ? plan.workouts : [], async () => []));
  const has = { body: Boolean(day?.date), skills: skills.length > 0, money: accounts.length > 0, library: begun.kept };
  const fresh = !sample && start.on && !Object.values(has).some(Boolean);
  if (fresh) return { suggestions: BEGIN, fresh };
  const suggestions = starters({
    today,
    readiness: score,
    planned: planned?.name ?? null,
    budget: money?.spending.tight[0] ?? null,
    tasks: tasks?.tasks ?? [],
    lastRead: lastRead?.[0] ?? null,
    has,
  });
  return { suggestions: [...suggestions, ...BEGIN].slice(0, MOST_STARTERS), fresh };
}

type Search = Promise<{ thread?: string; prefill?: string; attach?: string }>;

export default async function AskPage({ searchParams }: { searchParams: Search }) {
  const { user, sampleOf } = await requireUser();
  const sp = await searchParams;

  // Thread list for the sidebar + the active thread's messages for instant
  // paint (deep-linkable via ?thread=<id>). Both fail-soft inside the actions.
  const [threads, active, start, model] = await Promise.all([
    listThreads(),
    sp.thread ? loadThread(sp.thread) : Promise.resolve(null),
    suggest(user.id, sampleOf !== null),
    userModelChoice(),
  ]);
  const initialMessages: ThreadMessage[] = active?.messages ?? [];

  return (
    <div className="h-full overflow-hidden">
      <h1 className="sr-only">Ask</h1>
      <AskShell
        owner={user.id}
        initialThreads={threads}
        activeThreadId={active?.id ?? null}
        initialMessages={initialMessages}
        initialPrefill={sp.prefill}
        initialAttachId={sp.attach}
        accountModel={model?.id ?? null}
        canChooseModel={isOwner(user.email)}
        {...start}
      />
    </div>
  );
}
