import { NextResponse } from "next/server";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { articles } from "@/modules/mind/db/schema";
import { getApiUser } from "@/lib/auth";
import { describe } from "@/lib/problems/describe";
import { checkRateLimit } from "@/lib/rate-limit";
import { extractReadable } from "@/modules/mind/lib/readability/extract";
import { cleanHtml } from "@/lib/sanitize";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * On-demand full-text fetch. Triggered when the user opens an article whose
 * `full_text` is still null (RSS only gave us a snippet).
 *
 * Returns { content, title? } so the client can hydrate the reader pane.
 */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user, error } = await getApiUser();
  if (!user) return NextResponse.json({ error: error?.message }, { status: error?.status });
  if (!z.uuid().safeParse(id).success) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const [article] = await db
    .select()
    .from(articles)
    .where(and(eq(articles.id, id), eq(articles.userId, user.id)))
    .limit(1);
  if (!article) return NextResponse.json({ error: "Not found" }, { status: 404 });

  if (article.fullText) {
    // Sanitize on read too, in case it was cached before sanitization existed.
    return NextResponse.json({ content: cleanHtml(article.fullText), cached: true });
  }

  // Each of these reads someone else's site.
  if (!(await checkRateLimit(user.id, "full-text", 60, 60)).allowed) {
    return NextResponse.json({ error: "That's a lot of articles at once. Wait a moment, then try again." }, { status: 429 });
  }

  try {
    const extracted = await extractReadable(article.url);
    const safe = cleanHtml(extracted.content);
    await db
      .update(articles)
      .set({
        fullText: safe, // store clean HTML at rest
        fullTextFetchedAt: new Date(),
        wordCount: extracted.textContent.split(/\s+/).length,
      })
      .where(and(eq(articles.id, id), eq(articles.userId, user.id)));

    return NextResponse.json({ content: safe, cached: false });
  } catch (err) {
    return NextResponse.json({ error: `Couldn't get the full article from its site. ${describe(err).reason}` }, { status: 502 });
  }
}
