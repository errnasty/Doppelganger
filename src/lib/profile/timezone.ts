import { cache } from "react";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { profiles } from "@/lib/db/schema";
import { dayIn } from "@/lib/days";

/** Where this person's days begin. Kept up to date by TimezoneSync. */
export const getTimezone = cache(async (userId: string): Promise<string> => {
  const [row] = await db
    .select({ timezone: profiles.timezone })
    .from(profiles)
    .where(eq(profiles.id, userId))
    .limit(1);
  return row?.timezone ?? "Asia/Singapore";
});

/** Today, "YYYY-MM-DD", where this person is. */
export const todayFor = async (userId: string) => dayIn(await getTimezone(userId));
