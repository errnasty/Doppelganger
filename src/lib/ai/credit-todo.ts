import { report } from "@/lib/problems/report";
import { getTimezone } from "@/lib/profile/timezone";
import { daysLeft, isLow, lasting, loadCredit, usualDay } from "./credit";
import { usd } from "./dollars";
import { loadSpending } from "./spend-store";

/** Longer than this and Home goes without it. */
const PATIENCE_MS = 800;

async function look(userId: string) {
  const credit = await loadCredit();
  if (!credit || credit.left === null) return null;
  const { days } = await loadSpending(await getTimezone(userId));
  const left = daysLeft(credit.left, usualDay(credit, days));
  if (!isLow(credit.left, left)) return null;
  return {
    id: "ai-credit",
    text: credit.left < 0.01 ? "Your AI credit has run out" : `AI credit is low: ${usd(credit.left)}${left === null ? "" : `, about ${lasting(left)}`}`,
    href: "/settings?section=assistant&setting=cost",
  };
}

/** For whoever pays: a line on Home once it's time to top up. */
export const creditTodo = (userId: string) =>
  Promise.race([
    look(userId).catch((err) => {
      report("Home: AI credit", err, { userId });
      return null;
    }),
    new Promise<null>((done) => setTimeout(done, PATIENCE_MS, null)),
  ]);
