import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { userSettings } from "@/lib/db/schema";
import { parseRecord, type PreferencesRecord } from "./schema";

/**
 * Keeps a record in the account unless a newer one is there, and answers with
 * whichever is now kept. One statement, so two devices can't undo each other.
 */
export async function savePreferences(userId: string, given: PreferencesRecord): Promise<PreferencesRecord> {
  // A device whose clock runs ahead must not lock out all the others.
  const record = { ...given, updatedAt: Math.min(given.updatedAt, Date.now() + 1000) };
  const [row] = await db
    .insert(userSettings)
    .values({ userId, settings: { preferences: record }, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: userSettings.userId,
      set: {
        settings: sql`case
          when coalesce((${userSettings.settings} -> 'preferences' ->> 'updatedAt')::numeric, 0) <= ${record.updatedAt}::numeric
          then ${userSettings.settings} || ${JSON.stringify({ preferences: record })}::jsonb
          else ${userSettings.settings} end`,
        updatedAt: new Date(),
      },
    })
    .returning({ settings: userSettings.settings });
  return parseRecord(row.settings.preferences) ?? record;
}
