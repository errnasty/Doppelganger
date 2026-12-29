import "server-only";
import { named, type FoundHit } from "@/lib/search/hit";
import { listSkills } from "@/modules/home/store";
import { levelAt } from "./levels";

export async function searchSkills(userId: string, typed: string): Promise<FoundHit[]> {
  return named(await listSkills(userId), typed, (s) => s.name).map((s) => ({
    id: `skill:${s.id}`,
    tab: "home" as const,
    title: s.name,
    note: `Level ${levelAt(s.minutes)}`,
    href: `/home/skills/${s.id}`,
  }));
}
