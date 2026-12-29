import "server-only";
import { report } from "@/lib/problems/report";
import type { FoundHit } from "@/lib/search/hit";
import { WakingError } from "@/lib/vitals/memory";
import { searchBody } from "@/modules/body";
import { searchSkills } from "@/modules/home";
import { searchMoney } from "@/modules/money";

/** What Home, Body and Money hold by that name. A tab that can't answer is left out. */
export async function searchTabs(userId: string, typed: string): Promise<FoundHit[]> {
  const without = (tab: string) => (err: unknown) => {
    if (!(err instanceof WakingError)) report(`Search: ${tab}`, err, { userId });
    return [];
  };
  const found = await Promise.all([
    searchSkills(userId, typed).catch(without("skills")),
    searchBody(typed).catch(without("Body")),
    searchMoney(userId, typed).catch(without("Money")),
  ]);
  return found.flat();
}
