/** What today's questions are chosen from. Null means it isn't known. */
export type Day = {
  today: string;
  readiness: number | null;
  /** What the training plan still asks for today. */
  planned: string | null;
  /** The budget closest to its limit, or over it. */
  budget: { name: string; over: boolean } | null;
  tasks: { due: string | null }[];
  lastRead: { title: string; day: string } | null;
  has: { body: boolean; skills: boolean; money: boolean; library: boolean };
};

const STRAINED = 50;
/** A title that long can't be read in a small box. */
const TITLE_CHARS = 60;
export const MOST_STARTERS = 4;

/**
 * Questions worth asking today, the most pressing first, and one thing to have
 * done. Plain rules, so nothing here is sent to an AI until it's tapped.
 */
export function starters({ today, readiness, planned, budget, tasks, lastRead, has }: Day): string[] {
  const now: (string | false | null)[] = [
    readiness !== null && readiness < STRAINED && "Why is my readiness low today?",
    planned && `Am I ready for ${planned} today?`,
    budget && (budget.over ? `Why did I go over my ${budget.name} budget?` : `How do I keep my ${budget.name} budget this month?`),
    tasks.some((t) => t.due && t.due <= today) && "Which of my tasks should I do first today?",
    lastRead && lastRead.title.length <= TITLE_CHARS && `What should I remember from “${lastRead.title}”?`,
  ];
  const always: (string | false)[] = [
    has.body && "How has my training gone this month?",
    has.skills && "Which skill should I put time into this week?",
    has.money && "What did I spend the most on this month?",
    has.library && "What do my notes and articles keep coming back to?",
  ];
  const ask = [...now, ...always].filter((q): q is string => Boolean(q)).slice(0, MOST_STARTERS - 1);
  return [...ask, "Add a task to stretch tonight"];
}
