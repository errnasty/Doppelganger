import "server-only";
import { changeUserSettings } from "@/lib/settings/store";
import { mergePreferences, parseRecord, samePreferences, type PreferencesEdit, type PreferencesRecord } from "./schema";

/**
 * Keeps what a device changed in the account, and answers with what is now
 * kept. Another device may have changed something else meanwhile: that stays,
 * and where both changed one thing, the later change counts. A device that
 * doesn't say what it started from has the newest whole record win.
 */
export async function savePreferences(userId: string, given: PreferencesEdit): Promise<PreferencesRecord> {
  const { base, ...rest } = given;
  // A device whose clock runs ahead must not lock out all the others.
  let record: PreferencesRecord = { ...rest, updatedAt: Math.min(given.updatedAt, Date.now() + 1000) };
  await changeUserSettings(userId, (now) => {
    const kept = parseRecord(now.preferences);
    if (kept && base) {
      const preferences = mergePreferences(base.preferences, record.preferences, kept.preferences, record.updatedAt >= kept.updatedAt);
      // Later than both, so that each device sees there is something new.
      const updatedAt = Math.max(record.updatedAt, kept.updatedAt) + 1;
      record = samePreferences(preferences, kept.preferences) ? kept : { ...record, updatedAt, preferences };
    } else if (kept && kept.updatedAt > record.updatedAt) record = kept;
    return { preferences: record };
  });
  return record;
}
