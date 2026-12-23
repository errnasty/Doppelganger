import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { userSettings } from "@/lib/db/schema";
import { dayIn } from "@/lib/days";
import { getTimezone } from "@/lib/profile/timezone";
import { answerAsSample, NO_CHANGES } from "./body";

type Ask = Parameters<typeof answerAsSample>[0];

/** Answers for Vitals in a sample account, keeping what was changed. */
export async function askSample(sampleId: string, ask: Ask) {
  const timezone = await getTimezone(sampleId);
  const today = dayIn(timezone);
  // A change is read and saved under one lock, so two at once both stay.
  if (ask.method !== "GET") {
    return db.transaction(async (tx) => {
      await tx.insert(userSettings).values({ userId: sampleId }).onConflictDoNothing();
      const [row] = await tx.select().from(userSettings).where(eq(userSettings.userId, sampleId)).for("update");
      const answer = answerAsSample(ask, { today, timezone, changes: row.settings.sampleBody ?? NO_CHANGES });
      if (answer?.changes) {
        await tx
          .update(userSettings)
          .set({ settings: { ...row.settings, sampleBody: answer.changes } })
          .where(eq(userSettings.userId, sampleId));
      }
      return answer;
    });
  }
  const [row] = await db.select({ settings: userSettings.settings }).from(userSettings).where(eq(userSettings.userId, sampleId));
  return answerAsSample(ask, { today, timezone, changes: row?.settings.sampleBody ?? NO_CHANGES });
}
