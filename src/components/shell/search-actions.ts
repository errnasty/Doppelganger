"use server";

import { requireUser } from "@/lib/auth";
import type { FoundHit } from "@/lib/search/hit";
import { globalSearchAction, type GlobalSearchHit } from "@/modules/mind/actions/search";
import { searchTabs } from "./search-tabs";

/** Longer than anything worth looking for. */
const MOST_TYPED = 100;

/** Everything of theirs with that name: in the tabs, and in Mind's library. */
export async function searchEverything(typed: string): Promise<{ tabs: FoundHit[]; library: GlobalSearchHit[] }> {
  const { user } = await requireUser();
  const sought = String(typed).trim().slice(0, MOST_TYPED);
  if (sought.length < 2) return { tabs: [], library: [] };
  const [tabs, library] = await Promise.all([searchTabs(user.id, sought), globalSearchAction(sought)]);
  return { tabs, library };
}
