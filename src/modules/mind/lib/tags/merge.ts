import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { itemTags, tags } from "@/modules/mind/db/schema";

/**
 * Puts everything under several tags under one, and removes the others. All of
 * it or none. Says how many went, or null when the one to keep isn't theirs.
 */
export async function mergeTags(userId: string, targetId: string, sourceIds: string[]): Promise<number | null> {
  return db.transaction(async (tx) => {
    // Locked in one order, so that two merges at once wait for each other.
    const theirs = await tx
      .select({ id: tags.id })
      .from(tags)
      .where(and(eq(tags.userId, userId), inArray(tags.id, [targetId, ...sourceIds])))
      .orderBy(asc(tags.id))
      .for("update");
    if (!theirs.some((tag) => tag.id === targetId)) return null;
    const sources = theirs.map((tag) => tag.id).filter((id) => id !== targetId);
    if (sources.length === 0) return 0;

    const theirLinks = and(eq(itemTags.userId, userId), inArray(itemTags.tagId, sources));
    // An item may have several of them, or the kept one already.
    await tx.execute(sql`
      insert into item_tags (user_id, tag_id, item_kind, item_id, confidence, source)
      select distinct on (item_kind, item_id) user_id, ${targetId}::uuid, item_kind, item_id, confidence, source
      from item_tags where ${theirLinks}
      on conflict do nothing
    `);
    await tx.delete(itemTags).where(theirLinks);
    await tx.delete(tags).where(and(eq(tags.userId, userId), inArray(tags.id, sources)));
    return sources.length;
  });
}
