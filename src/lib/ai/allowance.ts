import { budgetExceededMessage, checkAiBudget } from "@/lib/ai/budget";
import { checkRateLimit } from "@/lib/rate-limit";

/**
 * Asked before every piece of AI work: what to tell someone who has used too
 * much of it in the last minute or today, or null to go ahead. Work nobody is
 * waiting for, such as tagging, is left out without a word instead.
 * allowance.test.ts checks that no way in to the AI forgets to ask.
 */
export async function aiRefusal(userId: string, bucket = "ai", mostPerMinute = 60): Promise<string | null> {
  const [rate, budget] = await Promise.all([checkRateLimit(userId, bucket, mostPerMinute, 60), checkAiBudget(userId)]);
  if (!budget.allowed) return budgetExceededMessage(budget);
  return rate.allowed ? null : "That's a lot at once. Wait a minute, then try again.";
}
