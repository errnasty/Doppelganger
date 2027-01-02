import { and, eq } from "drizzle-orm";
import { Parser } from "htmlparser2";
import { db } from "@/lib/db";
import { articles, directoryItems, feeds } from "@/modules/mind/db/schema";

const NEW_LINE = new Set(["p", "div", "li", "br", "tr", "blockquote", "pre", "h1", "h2", "h3", "h4", "h5", "h6"]);

/** An article's words, with a blank line between paragraphs. */
export function readable(html: string): string {
  let text = "";
  let hidden = 0;
  const reader = new Parser({
    onopentag: (name) => void (name === "script" || name === "style" ? hidden++ : 0),
    ontext: (words) => void (hidden ? 0 : (text += words.replace(/\s+/g, " "))),
    onclosetag: (name) => {
      if (name === "script" || name === "style") hidden--;
      else if (NEW_LINE.has(name)) text += "\n\n";
    },
  });
  reader.end(html);
  return text.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean).join("\n\n");
}

/**
 * Unfollows a feed. Its articles go with it, so the words of those saved to the
 * Directory are copied into the saved items first; they only pointed at them.
 */
export async function unfollow(userId: string, feedId: string): Promise<void> {
  await db.transaction(async (tx) => {
    // Held first, so that one being saved on another device is either seen below or refused.
    await tx.select({ id: feeds.id }).from(feeds).where(and(eq(feeds.id, feedId), eq(feeds.userId, userId))).for("update");
    await tx.select({ id: articles.id }).from(articles).where(and(eq(articles.feedId, feedId), eq(articles.userId, userId))).orderBy(articles.id).for("update");
    const saved = await tx
      .select({ id: directoryItems.id, fullText: articles.fullText, excerpt: articles.excerpt })
      .from(directoryItems)
      .innerJoin(articles, eq(articles.id, directoryItems.articleId))
      .where(and(eq(articles.feedId, feedId), eq(articles.userId, userId), eq(directoryItems.userId, userId)));
    for (const { id, fullText, excerpt } of saved) {
      const content = fullText ? readable(fullText) : excerpt;
      if (content) await tx.update(directoryItems).set({ content }).where(eq(directoryItems.id, id));
    }
    await tx.delete(feeds).where(and(eq(feeds.id, feedId), eq(feeds.userId, userId)));
  });
}
