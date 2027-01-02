import { createHash } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import type { Tx } from "@/lib/db/hold";
import { directoryItems, documentChunks, documents } from "@/modules/mind/db/schema";
import { chunkText } from "@/modules/mind/lib/documents/chunker";
import { embedDocument, embedNote } from "@/modules/mind/lib/embeddings/backfill";
import { ownFolder } from "@/modules/mind/lib/own-folder";
import { syncDirectoryTasks } from "@/modules/mind/lib/tasks/sync";
import { syncWikilinks } from "./wikilinks";

/**
 * Names the words of a note or document, so a device can say which ones it was
 * changing. Not `updatedAt`: tagging or moving a note changes that too, and
 * neither touches what someone is typing.
 */
export const versionOf = (title: string, text: string | null) =>
  createHash("sha256").update(`${title}\n${text ?? ""}`).digest("base64url").slice(0, 22);

export type Edit = { title?: string; content?: string; folderId?: string | null };
export type Edited = { ok: true; version: string } | { ok: false; changed?: true; error: string };

/**
 * Every change to the words of a note or document goes through here. Its row is
 * held from reading it until its tasks and search text match, so a second
 * change starts from what the first one left. With `seen`, the version the
 * change was made to, it is refused when the words are others by now.
 */
export async function editItem(userId: string, id: string, change: (now: { kind: string; text: string }) => Edit | null, seen?: string): Promise<Edited> {
  const done = await db.transaction((tx) => editWithin(tx, userId, id, change, seen));
  if (!done.ok) return done;
  done.after();
  return { ok: true, version: done.version };
}

type Done = { ok: true; version: string; after: () => void } | Extract<Edited, { ok: false }>;

/** The same inside a transaction of the caller's, who calls `after` once it is over. */
export async function editWithin(tx: Tx, userId: string, id: string, change: (now: { kind: string; text: string }) => Edit | null, seen?: string): Promise<Done> {
  const gone = { ok: false, error: "That note isn't in your library any more." } as const;
  const mine = and(eq(directoryItems.id, id), eq(directoryItems.userId, userId));
  const [item] = await tx
    .select({ kind: directoryItems.kind, title: directoryItems.title, content: directoryItems.content, documentId: directoryItems.documentId })
    .from(directoryItems)
    .where(mine)
    .for("update");
  if (!item) return gone;
  // A document is read and searched from its full text.
  const itsDocument = item.kind === "uploaded_document" && item.documentId ? and(eq(documents.id, item.documentId), eq(documents.userId, userId)) : null;
  const [document] = itsDocument ? await tx.select({ text: documents.fullText }).from(documents).where(itsDocument).for("update") : [];
  const text = document?.text ?? item.content ?? "";

  const edit = change({ kind: item.kind, text });
  if (!edit) return gone;
  const title = edit.title ?? item.title;
  const content = edit.content ?? text;
  const version = versionOf(title, content);
  const now = versionOf(item.title, text);
  if (seen && seen !== now && version !== now) return { ok: false, changed: true, error: "This note was changed somewhere else." };

  const newText = edit.content !== undefined;
  const newWords = newText || edit.title !== undefined;
  await tx
    .update(directoryItems)
    .set({
      updatedAt: new Date(),
      ...(edit.title !== undefined && { title }),
      ...(newText && { content }),
      ...(edit.folderId !== undefined && { folderId: ownFolder(userId, edit.folderId) }),
      // Cleared, or Ask would find it by what it said before.
      ...(newWords && { embedding: null }),
    })
    .where(mine);
  if (newText) await syncDirectoryTasks(userId, id, content, tx);
  if (newText && itsDocument) {
    const documentId = item.documentId!;
    await tx.update(documents).set({ fullText: content }).where(itsDocument);
    await tx.delete(documentChunks).where(eq(documentChunks.documentId, documentId));
    const chunks = chunkText(content).map((c) => ({ documentId, userId, chunkIndex: c.index, content: c.text, tokenCount: c.approxTokens }));
    if (chunks.length) await tx.insert(documentChunks).values(chunks);
  }

  const after = () => {
    if (newText) void syncWikilinks(userId, id);
    if (newWords && item.kind === "user_note") void embedNote(id, userId, title, content);
    if (newText && itsDocument) void embedDocument(item.documentId!, userId);
  };
  return { ok: true, version, after };
}
