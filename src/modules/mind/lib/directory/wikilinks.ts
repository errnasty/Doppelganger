import { report } from "@/lib/problems/report";
import { and, eq, inArray, ne, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { directoryItems, directoryLinks } from "@/modules/mind/db/schema";
import { parseWikilinkTitles } from "./wikilinks-parse";

export { parseWikilinkTitles };

/**
 * Re-derive directory_links for one source item from its content. Resolves
 * each [[Title]] to a directory_items id by case-insensitive title match
 * (scoped to the user), then replaces the source's outgoing links. Idempotent,
 * and read from the item under its lock, so after two saves in a row the links
 * are the last one's whichever gets here first.
 */
export async function syncWikilinks(userId: string, sourceItemId: string): Promise<void> {
  try {
    await db.transaction(async (tx) => {
      const [item] = await tx
        .select({ content: directoryItems.content })
        .from(directoryItems)
        .where(and(eq(directoryItems.id, sourceItemId), eq(directoryItems.userId, userId)))
        .for("update");
      if (!item) return;
      await tx
        .delete(directoryLinks)
        .where(and(eq(directoryLinks.userId, userId), eq(directoryLinks.sourceItemId, sourceItemId)));

      const titles = parseWikilinkTitles(item.content).map((t) => t.toLowerCase());
      if (titles.length === 0) return;
      const targets = await tx
        .select({ id: directoryItems.id })
        .from(directoryItems)
        .where(
          and(
            eq(directoryItems.userId, userId),
            ne(directoryItems.id, sourceItemId), // no self-links
            inArray(sql`lower(${directoryItems.title})`, titles),
          ),
        );
      if (targets.length === 0) return;
      await tx
        .insert(directoryLinks)
        .values(targets.map((t) => ({ sourceItemId, targetItemId: t.id, userId })))
        .onConflictDoNothing();
    });
  } catch (err) {
    // Best-effort: never block a save on link indexing.
    report("Mind: links between notes", err);
  }
}

export type ResolvedLink = { title: string; id: string | null };

/** Outgoing links for an item: each [[Title]] in its content + resolved id (or null = missing). */
export async function getOutgoingLinks(
  userId: string,
  content: string | null | undefined,
): Promise<ResolvedLink[]> {
  const titles = parseWikilinkTitles(content);
  if (titles.length === 0) return [];
  const rows = await db
    .select({ id: directoryItems.id, title: directoryItems.title })
    .from(directoryItems)
    .where(
      and(
        eq(directoryItems.userId, userId),
        inArray(
          sql`lower(${directoryItems.title})`,
          titles.map((t) => t.toLowerCase()),
        ),
      ),
    );
  const byLower = new Map(rows.map((r) => [r.title.toLowerCase(), r.id]));
  return titles.map((t) => ({ title: t, id: byLower.get(t.toLowerCase()) ?? null }));
}

export type Backlink = { id: string; title: string; kind: string };

/** Items whose content links to `itemId`. */
export async function getBacklinks(userId: string, itemId: string): Promise<Backlink[]> {
  const rows = await db
    .select({ id: directoryItems.id, title: directoryItems.title, kind: directoryItems.kind })
    .from(directoryLinks)
    .innerJoin(directoryItems, eq(directoryItems.id, directoryLinks.sourceItemId))
    .where(and(eq(directoryLinks.userId, userId), eq(directoryLinks.targetItemId, itemId)));
  return rows;
}
