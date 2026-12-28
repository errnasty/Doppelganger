import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { inArray, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { profiles } from "@/lib/db/schema";
import { articles, directoryItems, documentChunks, documents, feeds } from "@/modules/mind/db/schema";
import { folderScopedItemIds, retrieveFromDirectory } from "../rag";
import { partsOf, searchLibrary } from "./library";

/** Three meanings, each along its own axis. */
const AXES = { body: 0, computers: 1, sea: 2 } as const;
const vector = (axis: keyof typeof AXES) => Array.from({ length: 1024 }, (_, i) => (i === AXES[axis] ? 1 : 0.01));
const axisOf = (text: string) => (/run|stamina|train/i.test(text) ? "body" : /tide|moon/i.test(text) ? "sea" : "computers");
vi.mock("@/modules/mind/lib/embeddings", async (original) => ({
  ...(await original<object>()),
  getEmbeddingsProvider: () => ({ embed: async (texts: string[]) => texts.map((t) => vector(axisOf(t))) }),
}));
vi.mock("@/lib/ai/generate-json", () => ({ generateJson: async () => ({ keep: [] }) }));

const [ADA, BOB] = [randomUUID(), randomUUID()];
const [NOTE, DOC, LINUX, SAVED, THEIRS] = Array.from({ length: 5 }, () => randomUUID());

beforeAll(async () => {
  await db.insert(profiles).values([{ id: ADA }, { id: BOB }]);
  const [feed] = await db.insert(feeds).values({ userId: ADA, title: "Site", url: "https://example.com/feed" }).returning();
  const [article] = await db.insert(articles).values({ userId: ADA, feedId: feed.id, guid: "1", title: "On water", url: "https://example.com/1", fullText: "<p>Spring tides come when the <b>moon</b> and sun line up.</p>" }).returning();
  const [manual, linux] = await db.insert(documents).values([
    { userId: ADA, title: "Coaching manual", kind: "pdf" },
    { userId: ADA, title: "05_linux", kind: "pdf" },
  ]).returning();
  await db.insert(documentChunks).values([
    { userId: ADA, documentId: manual.id, chunkIndex: 0, content: "Contents and thanks.", embedding: vector("computers") },
    { userId: ADA, documentId: manual.id, chunkIndex: 40, content: "Stamina grows from slow running, week after week.", embedding: vector("body") },
    { userId: ADA, documentId: linux.id, chunkIndex: 0, content: "You run a script last with chmod and a shell. How far you get depends on the kernel this month.", embedding: vector("computers") },
  ]);
  await db.insert(directoryItems).values([
    { id: DOC, userId: ADA, kind: "uploaded_document", title: "Coaching manual", documentId: manual.id },
    { id: LINUX, userId: ADA, kind: "uploaded_document", title: "05_linux", documentId: linux.id },
    { id: SAVED, userId: ADA, kind: "saved_article", title: "On water", articleId: article.id },
    { id: NOTE, userId: ADA, kind: "user_note", title: "Error codes", content: "E1234 means the pump is blocked.", embedding: vector("computers") },
    { id: THEIRS, userId: BOB, kind: "user_note", title: "Stamina", content: "Slow running builds stamina.", embedding: vector("body") },
  ]);
});
afterAll(async () => {
  await db.delete(profiles).where(inArray(profiles.id, [ADA, BOB]));
});
beforeEach(() => {
  vi.stubEnv("VOYAGE_API_KEY", "key");
  vi.stubGlobal("fetch", async (_: string, init: RequestInit) => {
    const { query, documents: texts } = JSON.parse(init.body as string) as { query: string; documents: string[] };
    const wanted = query.toLowerCase().match(/[a-z0-9]{5,}/g) ?? [];
    return Response.json({ data: texts.map((t, index) => ({ index, relevance_score: wanted.filter((w) => t.toLowerCase().includes(w)).length / Math.max(1, wanted.length) })) });
  });
});

it("finds the part of a long document that answers, not its first page", async () => {
  const { found } = await searchLibrary(ADA, ["stamina running"]);
  expect(found.map((f) => f.itemId)).toEqual([DOC]);
  expect(found[0].text).toBe("Stamina grows from slow running, week after week.");
});

it("gives nothing for a question that only shares everyday words with a document", async () => {
  // "run", "far", "last" and "month" are all in the Linux notes.
  expect(await searchLibrary(ADA, ["How far did I run last month altogether?"])).toEqual({ found: [], searchable: true });
});

it("finds an exact code by its letters, and a saved article by its text", async () => {
  expect((await searchLibrary(ADA, ["E1234"])).found.map((f) => f.itemId)).toEqual([NOTE]);
  expect((await searchLibrary(ADA, ["spring tides"])).found).toMatchObject([{ itemId: SAVED, text: "Spring tides come when the moon and sun line up." }]);
});

it("never finds someone else's", async () => {
  expect((await searchLibrary(BOB, ["stamina running"])).found.map((f) => f.itemId)).toEqual([THEIRS]);
  expect((await searchLibrary(BOB, ["stamina running"], { only: [DOC] })).found).toEqual([]);
  expect(await partsOf(BOB, [DOC], "stamina")).toEqual(new Map());
});

it("gives an item found by a word its real closeness, not a made-up one", async () => {
  const near = await retrieveFromDirectory(ADA, "How should I train to run a script?", 10);
  expect(near[0].directoryItemId).toBe(DOC);
  expect(near.find((n) => n.directoryItemId === LINUX)!.similarity).toBeLessThan(0.2);
});

it("reads an item by name only when its name was given", async () => {
  expect(await folderScopedItemIds(ADA, "How should I be coaching myself?", { loose: false })).toEqual([]);
  expect(await folderScopedItemIds(ADA, "What does my coaching manual say?", { loose: false })).toEqual([DOC]);
  expect(await folderScopedItemIds(ADA, "Summarise my linux notes", { loose: true })).toEqual([LINUX]);
});

it("uses the index for a question's words", async () => {
  const plan = await db.transaction(async (tx) => {
    await tx.execute(sql`set local enable_seqscan = off`);
    return tx.execute(sql`explain select 1 from document_chunks c where to_tsvector('english', c.content) @@ replace(plainto_tsquery('english', 'slow running')::text, '&', '|')::tsquery`);
  });
  expect(JSON.stringify(plan)).toContain("document_chunks_words_idx");
});
