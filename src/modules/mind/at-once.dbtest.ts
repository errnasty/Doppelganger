import { randomUUID } from "node:crypto";
import { AsyncLocalStorage } from "node:async_hooks";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { profiles, userSettings } from "@/lib/db/schema";
import { aiJobs, articles, askMessages, askThreads, directoryFlashcards, directoryFolders, directoryItems, directoryTasks, documentChunks, documents, feeds, quizzes, type QuizQuestion } from "@/modules/mind/db/schema";

// Two people, or one person on two devices, doing things at the same moment.
// Each of these went wrong before it was fixed: see docs/many-people.md.

const [ADA, BOB] = [randomUUID(), randomUUID()];
/** Whose request this is, kept apart even when several run at once. */
const signedIn = new AsyncLocalStorage<string>();
const as = <T>(id: string, work: () => Promise<T>) => signedIn.run(id, work);
const made = vi.hoisted(() => ({ cards: 0, questions: 0, notes: 0 }));

vi.mock("next/cache", () => ({ revalidatePath: () => {}, revalidateTag: () => {} }));
vi.mock("@/lib/auth", () => ({
  requireUser: async () => {
    const id = signedIn.getStore()!;
    return { user: { id, email: `${id}@at-once.test` } };
  },
}));
vi.mock("@/lib/ai/allowance", () => ({ aiRefusal: async () => null }));
vi.mock("@/modules/mind/lib/embeddings/backfill", async (real) => ({ ...(await real<object>()), embedNote: async () => {}, embedDocument: async () => {} }));
vi.mock("@/modules/mind/lib/ai/flashcards", () => ({
  generateFlashcards: async () => {
    await new Promise((done) => setTimeout(done, 20));
    return [1, 2, 3].map((n) => ({ question: `Question ${n} of ${++made.cards}?`, answer: "An answer." }));
  },
}));
vi.mock("@/modules/mind/lib/ai/quiz", () => ({
  QUIZ_BATCH: 3,
  generateQuizBatch: async () => {
    await new Promise((done) => setTimeout(done, 20));
    return { questions: [1, 2, 3].map(() => ({ type: "open", question: `Why ${++made.questions}?`, answer: "Because." })), dropped: 0 };
  },
}));
vi.mock("@/modules/mind/lib/ai/research-notes", () => ({
  buildResearchNote: async () => {
    made.notes++;
    await new Promise((done) => setTimeout(done, 20));
    return { ok: true, itemId: null };
  },
  buildCurriculumNote: async () => ({ ok: true, itemId: null }),
}));
vi.mock("@/modules/mind/lib/readability/extract", () => ({
  extractReadable: async (url: string) => {
    await new Promise((done) => setTimeout(done, 20));
    return { title: url, textContent: "Tides come and go.", content: "<p>Tides come and go.</p>" };
  },
}));

const directory = await import("@/modules/mind/actions/directory");
const review = await import("@/modules/mind/actions/review");
const quiz = await import("@/modules/mind/actions/quiz");
const today = await import("@/modules/mind/actions/today");
const { versionOf } = await import("@/modules/mind/lib/directory/edit");
const { addTask, addToNote } = await import("@/modules/mind/lib/tasks/add");
const { doOnce } = await import("@/modules/mind/lib/ai/ask/kept-offer");
const { startAiJob, runAiJob } = await import("@/modules/mind/lib/ai-jobs/run");

const twice = <T>(work: (n: number) => Promise<T>, times = 2) => Promise.all(Array.from({ length: times }, (_, n) => as(ADA, () => work(n))));
const note = async (userId = ADA, values: Partial<typeof directoryItems.$inferInsert> = {}) =>
  (await db.insert(directoryItems).values({ userId, kind: "user_note", title: "Tides", content: "", ...values }).returning())[0];
const itemsOf = (userId = ADA) => db.select().from(directoryItems).where(eq(directoryItems.userId, userId));
const settingsOf = async (userId = ADA) => (await db.select().from(userSettings).where(eq(userSettings.userId, userId)))[0].settings;

beforeAll(async () => {
  await db.insert(profiles).values([{ id: ADA }, { id: BOB }]);
});
beforeEach(async () => {
  for (const table of [directoryItems, directoryFlashcards, directoryFolders, quizzes, aiJobs, userSettings]) await db.delete(table).where(inArray(table.userId, [ADA, BOB]));
});
afterAll(async () => {
  await db.delete(profiles).where(inArray(profiles.id, [ADA, BOB]));
});

describe("what someone else keeps", () => {
  it("can't be read by hanging a card on it", async () => {
    const theirs = await note(BOB, { title: "Bob's diagnosis" });
    await as(ADA, () => review.createFlashcardAction({ question: "What is it?", answer: "Unknown", itemId: theirs.id }));
    const due = await as(ADA, () => review.fetchDueCards());
    expect(due).toHaveLength(1);
    expect(JSON.stringify(due)).not.toContain("Bob's diagnosis");
    expect(due[0].itemId).toBeNull();
  });
});

describe("a note", () => {
  it("keeps everything added to it at once", async () => {
    const { id } = await note();
    await twice((n) => addToNote(ADA, id, `Line ${n}`), 6);
    const [now] = await itemsOf();
    expect([0, 1, 2, 3, 4, 5].filter((n) => now.content!.includes(`Line ${n}`))).toHaveLength(6);
  });

  it("keeps every task added at once, and one Tasks note", async () => {
    await twice((n) => addTask(ADA, { text: `Task ${n}`, due: null }), 5);
    const notes = await itemsOf();
    expect(notes).toHaveLength(1);
    expect(await db.select().from(directoryTasks).where(eq(directoryTasks.userId, ADA))).toHaveLength(5);
  });

  it("isn't written over from a device that hasn't seen the latest", async () => {
    const start = await note(ADA, { content: "Start" });
    const seen = versionOf(start.title, start.content);
    const answers = await twice((n) => directory.updateNoteAction({ id: start.id, content: `From device ${n}`, seen }));
    expect(answers.filter((a) => a.ok)).toHaveLength(1);
    expect(answers.find((a) => !a.ok)).toMatchObject({ changed: true });

    // With the version it was answered with, the same device goes on.
    const first = answers.find((a) => a.ok)!;
    expect(await as(ADA, () => directory.updateNoteAction({ id: start.id, content: "And more", seen: first.ok ? first.version : "" }))).toMatchObject({ ok: true });
    // Sent again after the answer got lost, it's what is there already.
    expect(await as(ADA, () => directory.updateNoteAction({ id: start.id, content: "And more", seen }))).toMatchObject({ ok: true });
  });

  it("can be tagged, moved or summed up while someone writes in it", async () => {
    const start = await note(ADA, { content: "Start" });
    await as(ADA, () => directory.bulkMoveDirectoryItemsAction([start.id], null));
    expect(await as(ADA, () => directory.updateNoteAction({ id: start.id, content: "More", seen: versionOf("Tides", "Start") }))).toMatchObject({ ok: true });
  });

  it("is someone else's to change", async () => {
    const theirs = await note(BOB, { content: "Bob's" });
    expect(await as(ADA, () => directory.updateNoteAction({ id: theirs.id, content: "Ada's" }))).toMatchObject({ ok: false });
    expect((await itemsOf(BOB))[0].content).toBe("Bob's");
  });

  it("has the tasks of the text that was kept", async () => {
    const { id } = await note();
    for (let round = 0; round < 5; round++) {
      await twice((n) => directory.updateNoteAction({ id, content: `- [ ] Task ${round}.${n}` }), 4);
      const [now] = await itemsOf();
      const tasks = await db.select().from(directoryTasks).where(eq(directoryTasks.userId, ADA));
      expect(tasks.map((t) => `- [ ] ${t.text}`)).toEqual([now.content]);
    }
  });

  it("from a file can be saved from two devices at once", async () => {
    const [doc] = await db.insert(documents).values({ userId: ADA, title: "Paper", kind: "text", sizeBytes: 1, fullText: "Old" }).returning();
    const { id } = await note(ADA, { kind: "uploaded_document", documentId: doc.id });
    const long = (n: number) => `Text ${n}. `.repeat(2000);
    const answers = await Promise.allSettled(await [0, 1, 2, 3].map((n) => as(ADA, () => directory.updateNoteAction({ id, content: long(n) }))));
    expect(answers.map((a) => a.status)).not.toContain("rejected");
    const [kept] = await db.select().from(documents).where(eq(documents.id, doc.id));
    const chunks = await db.select().from(documentChunks).where(eq(documentChunks.documentId, doc.id));
    const mark = kept.fullText!.slice(0, 7);
    expect(chunks.filter((c) => !c.content.includes(mark))).toEqual([]);
  });
});

describe("saving the same thing twice", () => {
  it("keeps one copy of an article", async () => {
    const [feed] = await db.insert(feeds).values({ userId: ADA, url: `https://tides.test/${randomUUID()}`, title: "Tides" }).returning();
    const [article] = await db.insert(articles).values({ userId: ADA, feedId: feed.id, guid: "1", title: "Spring tides", url: "https://tides.test/1" }).returning();
    const answers = await twice(() => directory.saveArticleToDirectoryAction(article.id), 4);
    expect(new Set(answers.map((a) => a.ok && a.itemId)).size).toBe(1);
    expect(await itemsOf()).toHaveLength(1);
  });

  it("keeps one copy of a page", async () => {
    await twice(() => directory.saveUrlToDirectoryAction("https://tides.test/page"), 4);
    expect(await itemsOf()).toHaveLength(1);
  });

  it("makes one deck of cards from an item", async () => {
    const { id } = await note(ADA, { content: "Tides come and go." });
    await twice(() => review.generateFlashcardsAction(id), 3);
    expect(await db.select().from(directoryFlashcards).where(eq(directoryFlashcards.userId, ADA))).toHaveLength(3);
  });
});

it("keeps the questions both tabs wrote for a quiz", async () => {
  const { id } = await note(ADA, { content: "Tides come and go." });
  const first: QuizQuestion[] = [{ id: randomUUID(), type: "open", question: "First?", answer: "Yes." }];
  const [made] = await db.insert(quizzes).values({ userId: ADA, title: "Tides", itemIds: [id], questions: first }).returning();
  await twice(() => quiz.continueQuizAction(made.id));
  const [now] = await db.select().from(quizzes).where(eq(quizzes.id, made.id));
  expect(now.questions).toHaveLength(7);
});

it("never puts two folders inside each other", async () => {
  for (let round = 0; round < 8; round++) {
    const [a, b] = await db.insert(directoryFolders).values([{ userId: ADA, name: `A${round}` }, { userId: ADA, name: `B${round}` }]).returning();
    await Promise.all([as(ADA, () => directory.moveDirectoryFolderToParentAction(a.id, b.id)), as(ADA, () => directory.moveDirectoryFolderToParentAction(b.id, a.id))]);
    const now = await db.select().from(directoryFolders).where(and(eq(directoryFolders.userId, ADA), inArray(directoryFolders.id, [a.id, b.id])));
    expect(now.filter((f) => f.parentId !== null)).toHaveLength(1);
  }
});

describe("Today's lists", () => {
  it("keep every story followed at once", async () => {
    const names = ["Harbour bridge reopens", "Council elects mayor", "Ferry strike continues", "New museum announced"];
    await Promise.all(names.map((title) => as(ADA, () => today.followStoryAction({ title, following: true }))));
    expect((await settingsOf()).followedStories).toHaveLength(4);
  });
});

describe("work in the background", () => {
  it("sorts a library once at a time", async () => {
    const started = await Promise.all([1, 2, 3].map(() => startAiJob(ADA, "organize", { scope: "unsorted", pruneEmpty: false })));
    expect(started.filter((s) => !s.already)).toHaveLength(1);
    expect(new Set(started.map((s) => s.jobId)).size).toBe(1);
  });

  it("is taken over once when it got stuck", async () => {
    const stuck = new Date(Date.now() - 10 * 60_000);
    const [job] = await db.insert(aiJobs).values({ userId: ADA, kind: "gap_research", payload: { topic: "Tides" }, status: "running", updatedAt: stuck }).returning();
    made.notes = 0;
    await Promise.all([1, 2, 3].map(() => runAiJob(ADA, job.id)));
    expect(made.notes).toBe(1);
  });

  it("puts a library back once, however often Undo is pressed", async () => {
    const [folder] = await db.insert(directoryFolders).values({ userId: ADA, name: "Sorted" }).returning();
    const { id } = await note(ADA, { folderId: folder.id });
    const undo = { moves: [{ itemId: id, from: null }], createdFolderIds: [folder.id], removedFolders: [] };
    const [job] = await db
      .insert(aiJobs)
      .values({ userId: ADA, kind: "organize", status: "done", payload: { scope: "unsorted", pruneEmpty: false, summary: { undo } } as never })
      .returning();
    const answers = await twice(() => directory.undoSortAction(job.id), 3);
    expect(answers.map((a) => a.ok && a.restored).sort()).toEqual([0, 0, 1]);
  });
});

describe("what Ask offers", () => {
  it("is done once, however often it's tapped", async () => {
    const [thread] = await db.insert(askThreads).values({ userId: ADA, title: "Tides" }).returning();
    const offer = { id: randomUUID(), action: "task" as const, text: "Look up tides", due: null };
    const [message] = await db.insert(askMessages).values({ userId: ADA, threadId: thread.id, role: "assistant", content: "Shall I?", offers: [offer] }).returning();
    let done = 0;
    const tap = () =>
      doOnce(ADA, message.id, offer.id, async () => {
        done++;
        await new Promise((go) => setTimeout(go, 20));
        return { ok: true, href: "/directory" };
      });
    expect(await Promise.all([tap(), tap(), tap()])).toEqual(Array(3).fill({ ok: true, href: "/directory" }));
    expect(await tap()).toEqual({ ok: true, href: "/directory" });
    expect(done).toBe(1);
    const [kept] = await db.select().from(askMessages).where(eq(askMessages.id, message.id));
    expect(kept.offers).toEqual([{ ...offer, settled: "done", href: "/directory" }]);
  });

  it("can be tapped again when it didn't work", async () => {
    const [thread] = await db.insert(askThreads).values({ userId: ADA, title: "Tides" }).returning();
    const offer = { id: randomUUID(), action: "task" as const, text: "Look up tides", due: null };
    const [message] = await db.insert(askMessages).values({ userId: ADA, threadId: thread.id, role: "assistant", content: "Shall I?", offers: [offer] }).returning();
    await expect(doOnce(ADA, message.id, offer.id, () => Promise.reject(new Error("no")))).rejects.toThrow("no");
    expect(await doOnce(ADA, message.id, offer.id, async () => ({ ok: true }))).toEqual({ ok: true });
  });
});
