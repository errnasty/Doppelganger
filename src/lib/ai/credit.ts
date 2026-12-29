import { openrouterKey } from "./provider";

/** Where credit is bought. */
export const TOP_UP = "https://openrouter.ai/settings/credits";
/** Time enough to top up before the answers stop. */
const LOW_DAYS = 14;
const LOW_DOLLARS = 0.1;
const KEEP_MS = 10 * 60_000;

/** In US dollars. Its days, weeks and months begin at midnight UTC. */
export type Credit = { left: number | null; today: number; week: number; month: number };

const shared = globalThis as { aiCredit?: { credit: Credit; until: number } };

const ask = async (path: string) => {
  const res = await fetch(`https://openrouter.ai/api/v1${path}`, {
    headers: { Authorization: `Bearer ${openrouterKey()}` },
    cache: "no-store",
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) throw new Error(`OpenRouter answered ${res.status} for ${path}`);
  return (await res.json()).data;
};

/** What's left on the account, and what this app's key has used. Throws when OpenRouter can't say. */
export async function loadCredit(): Promise<Credit | null> {
  if (!openrouterKey()) return null;
  if (shared.aiCredit && shared.aiCredit.until > Date.now()) return shared.aiCredit.credit;
  // Some kinds of key may not see the balance, but every key may see itself.
  const [key, account] = await Promise.all([ask("/key"), ask("/credits").catch(() => null)]);
  const amounts = [account && account.total_credits - account.total_usage, key.limit_remaining].filter((n): n is number => typeof n === "number");
  const credit = {
    left: amounts.length ? Math.max(0, Math.min(...amounts)) : null,
    today: key.usage_daily ?? 0,
    week: key.usage_weekly ?? 0,
    month: key.usage_monthly ?? 0,
  };
  shared.aiCredit = { credit, until: Date.now() + KEEP_MS };
  return credit;
}

/** A usual day's spending: from the app's own days once there are a few whole ones, and from OpenRouter's month before that. */
export function usualDay(credit: Credit, days: { cost: number }[], now = new Date()): number {
  const whole = days.slice(0, -1);
  if (whole.length >= 3) return whole.reduce((sum, d) => sum + d.cost, 0) / whole.length;
  return credit.month / now.getUTCDate();
}

/** Whole days the credit lasts at that pace. Null when nothing is being spent, or nobody can say. */
export const daysLeft = (left: number | null, perDay: number) => (left === null || perDay <= 0 ? null : Math.floor(left / perDay));

export const isLow = (left: number | null, days: number | null) => left !== null && (left < LOW_DOLLARS || (days !== null && days < LOW_DAYS));

/** "12 days", "3 months", "over a year". */
export function lasting(days: number): string {
  if (days >= 365) return "over a year";
  if (days >= 60) return `${Math.floor(days / 30)} months`;
  return days === 1 ? "1 day" : days < 1 ? "less than a day" : `${days} days`;
}
