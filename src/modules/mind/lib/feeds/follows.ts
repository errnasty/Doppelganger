import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { feeds } from "@/modules/mind/db/schema";

/** Whether someone follows any feed at all. */
export async function followsFeeds(userId: string): Promise<boolean> {
  return (await db.select({ id: feeds.id }).from(feeds).where(eq(feeds.userId, userId)).limit(1)).length > 0;
}
