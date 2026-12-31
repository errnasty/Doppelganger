import "server-only";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { db } from "@/lib/db";
import { profiles } from "@/lib/db/schema";
import { DEFAULTS, parseRecord, samePreferences } from "@/lib/preferences/schema";
import { getUserSettings } from "@/lib/settings/store";
import { isTick, parseStart } from "@/lib/start/state";
import { hasCheckedIn, listSkills } from "@/modules/home";
import { followsFeeds, hasBegun } from "@/modules/mind";
import { ownCards, ownExtras, sampleCards, type Begun, type Card, type Extra } from "./steps";

export type Guide = { sample: boolean; cards: Card[]; extras: Extra[] };

type Known = { skill: boolean; workout: boolean | null; account: boolean };

async function begunOf(userId: string, known: Known, { ticks, preferences }: { ticks: string[]; preferences: unknown }): Promise<Omit<Begun, "phone">> {
  const [profile] = await db.select({ createdAt: profiles.createdAt }).from(profiles).where(eq(profiles.id, userId));
  const [mind, checkedIn, site] = await Promise.all([hasBegun(userId, profile?.createdAt ?? new Date(0)), hasCheckedIn(userId), followsFeeds(userId)]);
  const record = parseRecord(preferences);
  return { ...known, ...mind, checkedIn, site, ticks: ticks.filter(isTick), look: record !== null && !samePreferences(record.preferences, DEFAULTS) };
}

/** For the owner: how many of the first things someone has done, and nothing about them. */
export async function setUpSoFar(userId: string): Promise<{ on: boolean; done: number; total: number }> {
  const [settings, skills] = await Promise.all([getUserSettings(userId), listSkills(userId)]);
  const start = parseStart(settings.start);
  const begun = await begunOf(userId, { skill: skills.length > 0, workout: null, account: false }, { ticks: start.done, preferences: settings.preferences });
  const cards = ownCards({ ...begun, phone: null });
  return { on: start.on, done: cards.filter((c) => c.done).length, total: cards.length };
}

/** The guide as it stands, or null when it is put away. Home passes what it has already read. */
export async function loadGuide(
  userId: string,
  sample: boolean,
  known: Known,
): Promise<Guide | null> {
  const settings = await getUserSettings(userId);
  const start = parseStart(settings.start);
  if (!start.on) return null;
  const [told, asked] = await Promise.all([begunOf(userId, known, { ticks: start.done, preferences: settings.preferences }), headers()]);
  const agent = asked.get("user-agent") ?? "";
  const begun = {
    ...told,
    phone: /iPhone/.test(agent) ? ("iphone" as const) : /Android.*Mobile/.test(agent) ? ("android" as const) : null,
  };
  return sample ? { sample, cards: sampleCards(begun), extras: [] } : { sample, cards: ownCards(begun), extras: ownExtras(begun) };
}
