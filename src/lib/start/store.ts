import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { userSettings } from "@/lib/db/schema";
import { getUserSettings } from "@/lib/settings/store";
import { parseStart, type StartState } from "./state";

export const getStart = async (userId: string): Promise<StartState> => parseStart((await getUserSettings(userId)).start);

/** Changes it in one go, so that two ticks at the same moment both count. */
export async function changeStart(userId: string, change: (now: StartState) => StartState): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.insert(userSettings).values({ userId }).onConflictDoNothing();
    const [row] = await tx.select().from(userSettings).where(eq(userSettings.userId, userId)).for("update");
    await tx
      .update(userSettings)
      .set({ settings: { ...row.settings, start: change(parseStart(row.settings.start)) }, updatedAt: new Date() })
      .where(eq(userSettings.userId, userId));
  });
}
