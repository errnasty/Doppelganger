import { userModelChoice } from "@/lib/ai/user-model";
import { isOwner } from "@/lib/allowed-emails";
import { requireUser } from "@/lib/auth";
import { getStart } from "@/lib/start/store";
import { listSkills } from "@/modules/home";
import { hasBegun } from "@/modules/mind";
import { listAccounts } from "@/modules/money";
import { AskShell } from "@/modules/mind/components/ask/ask-shell";
import { listThreads, loadThread, type ThreadMessage } from "@/modules/mind/actions/ask-threads";

export const metadata = { title: "Ask" };

export const dynamic = "force-dynamic";

/** Only questions there is something to answer from; the rest help someone begin. */
async function suggest(userId: string, sample: boolean): Promise<{ suggestions: string[]; fresh: boolean }> {
  const about = {
    training: "How has my training gone this month?",
    skill: "Which skill should I put time into this week?",
    money: "What did I spend the most on this month?",
    notes: "What do my notes and articles keep coming back to?",
  };
  if (sample || !(await getStart(userId)).on) return { suggestions: Object.values(about), fresh: false };
  const [skills, accounts, { kept }] = await Promise.all([listSkills(userId), listAccounts(userId), hasBegun(userId, new Date())]);
  const answerable = [skills.length > 0 && about.skill, accounts.length > 0 && about.money, kept && about.notes].filter((s) => s !== false);
  const begin = [
    "Help me choose one skill to practise this month",
    "Make me a gentle four-week plan to start running",
    "How do flashcards help you remember things?",
    "What makes a good note?",
  ];
  return { suggestions: [...answerable, ...begin].slice(0, 4), fresh: answerable.length === 0 };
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
