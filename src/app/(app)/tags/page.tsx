import Link from "next/link";
import { Button } from "@/components/ui/button";
import { count } from "@/lib/ui/count";
import { asc, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { directoryItems, itemTags, tags } from "@/modules/mind/db/schema";
import { requireUser } from "@/lib/auth";
import { TagManager } from "@/modules/mind/components/tags/tag-manager";
import { ExportMemoryButton } from "@/modules/mind/components/tags/export-memory-button";

export const metadata = { title: "Tags" };

export default async function TagsPage() {
  const { user } = await requireUser();

  const [allTags, usage, kept] = await Promise.all([
    db.select().from(tags).where(eq(tags.userId, user.id)).orderBy(asc(tags.name)),
    db
      .select({
        tagId: itemTags.tagId,
        kind: itemTags.itemKind,
        count: sql<number>`count(*)::int`.as("count"),
      })
      .from(itemTags)
      .where(eq(itemTags.userId, user.id))
      .groupBy(itemTags.tagId, itemTags.itemKind),
    db.select({ id: directoryItems.id }).from(directoryItems).where(eq(directoryItems.userId, user.id)).limit(1),
  ]);

  type Usage = { total: number; article: number; document: number; directoryItem: number };
  const usageById: Record<string, Usage> = {};
  for (const t of allTags) {
    usageById[t.id] = { total: 0, article: 0, document: 0, directoryItem: 0 };
  }
  for (const u of usage) {
    if (!usageById[u.tagId]) continue;
    usageById[u.tagId].total += u.count;
    if (u.kind === "article") usageById[u.tagId].article += u.count;
    if (u.kind === "document") usageById[u.tagId].document += u.count;
    if (u.kind === "directory_item") usageById[u.tagId].directoryItem += u.count;
  }

  const totalLinks = allTags.reduce((s, t) => s + (usageById[t.id]?.total ?? 0), 0);
  const topTag = [...allTags].sort(
    (a, b) => (usageById[b.id]?.total ?? 0) - (usageById[a.id]?.total ?? 0),
  )[0];

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-5xl px-6 py-10">
        {/* ── Editorial masthead ──────────────────────────────────── */}
        <header className="editorial-rule mb-8 pb-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <h1
                className="editorial-display m-0"
                style={{ fontSize: "clamp(1.875rem, 3.6vw, 2.625rem)" }}
              >
                Tags
              </h1>
              <p className="mt-3 max-w-[60ch] text-[15px] leading-snug text-muted-foreground">
                {allTags.length === 0
                  ? "No tags yet. Upload a document or save an article to your Directory, and tags are added for you."
                  : topTag
                    ? `${count(allTags.length, "tag")}, used ${count(totalLinks, "time")}. #${topTag.name} is used most, on ${count(usageById[topTag.id]?.total ?? 0, "item")}. Merge or rename the ones that overlap.`
                    : `${count(allTags.length, "tag")}. Rename the ones to keep and delete the rest.`}
              </p>
            </div>
            {kept.length > 0 && <ExportMemoryButton />}
          </div>
        </header>

        {allTags.length === 0 ? (
          <Button asChild>
            <Link href="/documents">Upload a document</Link>
          </Button>
        ) : (
          <TagManager tags={allTags} usage={usageById} />
        )}
      </div>
    </div>
  );
}
