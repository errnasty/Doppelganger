import { NextResponse } from "next/server";
import { failed } from "@/lib/problems/report";
import { requireUser } from "@/lib/auth";
import { isId } from "@/lib/ids";
import { retrieveFromDirectory } from "@/modules/mind/lib/ai/rag";
import { classifyConnections } from "@/modules/mind/lib/ai/analysis";
import { getDirectoryItemStudyText } from "@/modules/mind/lib/directory/item-text";
import { aiRefusal } from "@/lib/ai/allowance";

export const runtime = "nodejs";
export const maxDuration = 30;

/**
 * Implicit connections + tensions for one Directory item. Indexed pgvector
 * search finds the nearest other items; a single Haiku call labels each as a
 * supporting connection or a contradicting tension. Opt-in (called on demand).
 */
export async function POST(req: Request) {
  let user;
  try {
    ({ user } = await requireUser());
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const refused = await aiRefusal(user.id, "analyze", 20);
  if (refused) return NextResponse.json({ error: refused }, { status: 429 });

  let itemId: string | undefined;
  try {
    ({ itemId } = (await req.json()) as { itemId?: string });
  } catch {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }
  if (!isId(itemId)) return NextResponse.json({ error: "itemId required" }, { status: 400 });

  // Resolve the authoritative text by kind — saved articles carry NO
  // directory_items.content and documents only a truncated preview, so building
  // the query from content directly searched on the title alone for articles.
  const resolved = await getDirectoryItemStudyText(user.id, itemId);
  if (!resolved) return NextResponse.json({ error: "Item not found" }, { status: 404 });

  const snippet = resolved.text.slice(0, 1500);
  const query = `${resolved.title}\n\n${snippet}`.trim();

  try {
    const candidates = (await retrieveFromDirectory(user.id, query, 8))
      .filter((c) => c.directoryItemId !== itemId && c.similarity > 0.3)
      .slice(0, 6);

    if (candidates.length === 0) return NextResponse.json({ items: [] });

    const classified = await classifyConnections(
      { title: resolved.title, snippet },
      candidates.map((c) => ({ title: c.title, snippet: c.snippet })),
    );

    const items = classified
      .filter((r) => r.index >= 0 && r.index < candidates.length)
      .map((r) => {
        const c = candidates[r.index];
        return {
          itemId: c.directoryItemId,
          title: c.title,
          kind: c.kind,
          similarity: c.similarity,
          relation: r.relation,
          reason: r.reason,
        };
      });

    return NextResponse.json({ items });
  } catch (err) {
    const message = await failed("Mind: connections", err, "Couldn't load connections", user.id);
    return NextResponse.json({ items: [], error: message }, { status: 500 });
  }
}
