import "server-only";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { db } from "@/lib/db";
import { profiles } from "@/lib/db/schema";
import { DEFAULTS, parseRecord, samePreferences } from "@/lib/preferences/schema";
import { getUserSettings } from "@/lib/settings/store";
import { isTick, parseStart } from "@/lib/start/state";
import { hasCheckedIn } from "@/modules/home";
import { followsFeeds, hasBegun } from "@/modules/mind";
import { ownCards, ownExtras, sampleCards, type Card, type Extra } from "./steps";

export type Guide = { sample: boolean; cards: Card[]; extras: Extra[] };

/** The guide as it stands, or null when it is put away. Home passes what it has already read. */
export async function loadGuide(
  userId: string,
  sample: boolean,
  known: { skill: boolean; workout: boolean | null; account: boolean },
): Promise<Guide | null> {
  const settings = await getUserSettings(userId);
  const start = parseStart(settings.start);
  if (!start.on) return null;
  const [profile] = await db.select({ createdAt: profiles.createdAt }).from(profiles).where(eq(profiles.id, userId));
  const [mind, checkedIn, site, asked] = await Promise.all([
    hasBegun(userId, profile?.createdAt ?? new Date(0)),
    hasCheckedIn(userId),
    followsFeeds(userId),
    headers(),
  ]);
  const record = parseRecord(settings.preferences);
  const agent = asked.get("user-agent") ?? "";
  const begun = {
    ...known,
    ...mind,
    checkedIn,
    site,
    ticks: start.done.filter(isTick),
    look: record !== null && !samePreferences(record.preferences, DEFAULTS),
    phone: /iPhone/.test(agent) ? ("iphone" as const) : /Android.*Mobile/.test(agent) ? ("android" as const) : null,
  };
  return sample ? { sample, cards: sampleCards(begun), extras: [] } : { sample, cards: ownCards(begun), extras: ownExtras(begun) };
}
