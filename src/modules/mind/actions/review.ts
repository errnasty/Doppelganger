"use server";

import { Id } from "@/lib/ids";
import { failed } from "@/lib/problems/report";
import { and, asc, desc, eq, gte, lte, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { directoryFlashcards, directoryItems } from "@/modules/mind/db/schema";
import { aiRefusal } from "@/lib/ai/allowance";
import { requireUser } from "@/lib/auth";
import { ownItem } from "@/modules/mind/lib/own-folder";
import { generateFlashcards, rewriteFlashcard } from "@/modules/mind/lib/ai/flashcards";
import { aiAvailable } from "@/lib/ai/provider";
import { DEFAULT_FLASHCARD_COUNT, DEFAULT_STUDY_DIFFICULTY } from "@/modules/mind/lib/ai/study-options";
import { getDirectoryItemStudyText } from "@/modules/mind/lib/directory/item-text";
import { LEECH_LAPSES } from "@/modules/mind/lib/srs/fsrs";
import { gradeCard } from "@/modules/mind/lib/srs/grade";
import { getUserSettings } from "@/lib/settings/store";

/** The item a card is from, which has to be its owner's as well. */
const itsItem = and(eq(directoryItems.id, directoryFlashcards.itemId), eq(directoryItems.userId, directoryFlashcards.userId));

export type DueCard = {
  id: string;
  question: string;
  answer: string;
  itemId: string | null;
  itemTitle: string | null;
};

/** Optional scope so the user can "study this folder" / "study this note"
 *  instead of the whole library — review where the knowledge lives. */
export type StudyScope = { folderId?: string | null; itemId?: string | null };

/** Cards due now (oldest first), capped for a single session. Optionally scoped
 *  to one folder (cards whose source item is in it) or one item. */
export async function fetchDueCards(limit = 50, scope?: StudyScope): Promise<DueCard[]> {
  const userId = (await requireUser()).user.id;
  const conds = [eq(directoryFlashcards.userId, userId), lte(directoryFlashcards.dueDate, new Date())];
  if (scope?.itemId) conds.push(eq(directoryFlashcards.itemId, scope.itemId));
  if (scope?.folderId) conds.push(eq(directoryItems.folderId, scope.folderId));

  return db
    .select({
      id: directoryFlashcards.id,
      question: directoryFlashcards.question,
      answer: directoryFlashcards.answer,
      itemId: directoryFlashcards.itemId,
      itemTitle: directoryItems.title,
    })
    .from(directoryFlashcards)
    .leftJoin(directoryItems, itsItem)
    .where(and(...conds))
    .orderBy(asc(directoryFlashcards.dueDate))
    .limit(limit);
}

/** Total + due counts for the dashboard header. Same optional scope as above. */
export async function fetchCardStats(scope?: StudyScope): Promise<{ total: number; due: number }> {
  const userId = (await requireUser()).user.id;
  const conds = [eq(directoryFlashcards.userId, userId)];
  if (scope?.itemId) conds.push(eq(directoryFlashcards.itemId, scope.itemId));
  if (scope?.folderId) conds.push(eq(directoryItems.folderId, scope.folderId));
  const scoped = !!(scope?.itemId || scope?.folderId);

  const base = db
    .select({
      total: sql<number>`count(*)::int`,
      due: sql<number>`count(*) filter (where ${directoryFlashcards.dueDate} <= now())::int`,
    })
    .from(directoryFlashcards);
  // Only join when scoping by folder (folder lives on the item, not the card).
  const q = scoped
    ? base.leftJoin(directoryItems, itsItem)
    : base;
  const [row] = await q.where(and(...conds));
  return { total: row?.total ?? 0, due: row?.due ?? 0 };
}

/** Generate flashcards from a Directory item (manual trigger). */
export async function generateFlashcardsAction(itemId: string) {
  Id.parse(itemId);
  const { user } = await requireUser();

  try {
    const refused = await aiRefusal(user.id);
    if (refused) return { ok: false as const, error: refused };
    // Resolve the authoritative source text by kind: notes use content, documents
    // use documents.full_text, saved articles use the article body. Reading
    // directory_items.content directly produced ZERO cards for saved articles
    // (they carry no content) and partial/stale text for documents.
    const resolved = await getDirectoryItemStudyText(user.id, itemId);
    if (!resolved) return { ok: false as const, error: "Item not found" };

    const settings = await getUserSettings(user.id);
    const cards = await generateFlashcards(resolved.title, resolved.text, {
      count: settings.flashcardCount ?? DEFAULT_FLASHCARD_COUNT,
      difficulty: settings.flashcardDifficulty ?? DEFAULT_STUDY_DIFFICULTY,
    });
    if (cards.length === 0) {
      // Distinguish the (very different) reasons generation can come back
      // empty — a single "no text or AI unavailable" message left the user
      // unable to tell which one to fix.
      if (!resolved.text.trim())
        return { ok: false as const, error: "This item has no text yet to make flashcards from" };
      if (!aiAvailable())
        return { ok: false as const, error: "AI isn't configured — add an API key in Settings" };
      return { ok: false as const, error: "Couldn't generate flashcards from this text — try again" };
    }

    // Idempotent regenerate: replace this item's existing cards so retries and
    // study-plan re-seeds never duplicate. Only runs after a successful
    // generation, so a transient AI failure can't wipe an existing deck. (Resets
    // SM-2 scheduling for this item's cards — expected for a regenerate.)
    const kept = await db.transaction(async (tx) => {
      // The item is held, so two tabs don't each add a deck.
      const [item] = await tx
        .select({ id: directoryItems.id })
        .from(directoryItems)
        .where(and(eq(directoryItems.id, itemId), eq(directoryItems.userId, user.id)))
        .for("update");
      if (!item) return false;
      await tx
        .delete(directoryFlashcards)
        .where(and(eq(directoryFlashcards.userId, user.id), eq(directoryFlashcards.itemId, itemId)));
      await tx.insert(directoryFlashcards).values(
        cards.map((c) => ({ userId: user.id, itemId, question: c.question, answer: c.answer })),
      );
      return true;
    });
    if (!kept) return { ok: false as const, error: "Item not found" };

    // /review is a redirect into the Study hub — revalidate the real page so the
    // Review deck + Overview card counts pick up the new cards.
    revalidatePath("/study");
    revalidatePath("/review");
    return { ok: true as const, count: cards.length };
  } catch (err) {
    return { ok: false as const, error: await failed("generateFlashcardsAction", err, "Couldn't generate flashcards") };
  }
}

const GradeSchema = z.object({
  id: z.string().uuid(),
  quality: z.number().int().min(0).max(5),
  /** Active seconds spent on the card. Left out where they aren't measured. */
  seconds: z.number().int().min(0).max(86_400).optional(),
  /** When a review saved offline was really answered. */
  reviewedAt: z.string().datetime().optional(),
  /** The review's own, so that sending it again counts it once. */
  reviewId: z.string().uuid().optional(),
});

/** Grade a card (0-5 quality, mapped to FSRS Again/Hard/Good/Easy) and
 *  reschedule via FSRS. Cards from before migration 0018 have NULL stability;
 *  their SM-2 state seeds the FSRS state on this first FSRS review. */
export async function gradeCardAction(input: z.input<typeof GradeSchema>) {
  const parsed = GradeSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "Invalid input" };
  const { user } = await requireUser();

  // Everything below is real (non-network) work — DB reads/writes, scheduling
  // math. Catching it here means a genuine server-side failure comes back as
  // an ordinary {ok:false}, which the client already knows how to show as an
  // error. Left unguarded, it would throw across the server-action boundary,
  // and the client's offline-queue catch block would mislabel it as "offline"
  // (the queued grade would then retry forever against the same bug).
  try {
    if (!(await gradeCard(user.id, parsed.data))) return { ok: false as const, error: "Card not found" };

    // A grade reschedules the card (changes "Due now" + "Reviewed this week" on the
    // Overview). Without this the dashboard stats stayed frozen at page-load values.
    revalidatePath("/study");
    return { ok: true as const };
  } catch (err) {
    return { ok: false as const, error: await failed("gradeCardAction", err, "Couldn't save this review") };
  }
}

const CreateCardSchema = z.object({
  question: z.string().trim().min(3).max(300),
  answer: z.string().trim().min(1).max(2000),
  itemId: z.string().uuid().nullish(),
});

/** Create a single flashcard by hand (Ask answers, reader highlights). Due
 *  immediately so it enters today's queue. */
export async function createFlashcardAction(input: {
  question: string;
  answer: string;
  itemId?: string | null;
}) {
  const parsed = CreateCardSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "Question or answer is too short/long" };
  const { user } = await requireUser();

  try {
    const [row] = await db
      .insert(directoryFlashcards)
      .values({
        userId: user.id,
        itemId: ownItem(user.id, parsed.data.itemId),
        question: parsed.data.question,
        answer: parsed.data.answer,
      })
      .returning({ id: directoryFlashcards.id });

    revalidatePath("/study");
    return { ok: true as const, id: row.id };
  } catch (err) {
    return { ok: false as const, error: await failed("createFlashcardAction", err, "Couldn't create the card") };
  }
}

/** AI-generate cards from arbitrary text (e.g. an article's key takeaways) and
 *  add them to the deck. Unlike generateFlashcardsAction this appends — it
 *  never replaces an existing deck. */
export async function createCardsFromTextAction(input: { title: string; text: string }) {
  const title = (input.title ?? "").slice(0, 300);
  const text = (input.text ?? "").trim();
  if (!text) return { ok: false as const, error: "Nothing to make cards from" };
  const { user } = await requireUser();

  try {
    const refused = await aiRefusal(user.id);
    if (refused) return { ok: false as const, error: refused };
    const settings = await getUserSettings(user.id);
    const cards = await generateFlashcards(title, text.slice(0, 6000), {
      count: settings.flashcardCount ?? DEFAULT_FLASHCARD_COUNT,
      difficulty: settings.flashcardDifficulty ?? DEFAULT_STUDY_DIFFICULTY,
    });
    if (cards.length === 0) {
      return {
        ok: false as const,
        error: aiAvailable() ? "Couldn't generate cards from this text — try again" : "AI isn't configured — add an API key in Settings",
      };
    }

    await db.insert(directoryFlashcards).values(
      cards.map((c) => ({ userId: user.id, itemId: null, question: c.question, answer: c.answer })),
    );
    revalidatePath("/study");
    return { ok: true as const, count: cards.length };
  } catch (err) {
    return { ok: false as const, error: await failed("createCardsFromTextAction", err, "Couldn't generate flashcards") };
  }
}

export type LeechCard = {
  id: string;
  question: string;
  answer: string;
  lapses: number;
  itemTitle: string | null;
};

/** Cards failed LEECH_LAPSES+ times — badly formulated, eating review time. */
export async function fetchLeeches(limit = 10): Promise<LeechCard[]> {
  const userId = (await requireUser()).user.id;
  return db
    .select({
      id: directoryFlashcards.id,
      question: directoryFlashcards.question,
      answer: directoryFlashcards.answer,
      lapses: directoryFlashcards.lapses,
      itemTitle: directoryItems.title,
    })
    .from(directoryFlashcards)
    .leftJoin(directoryItems, itsItem)
    .where(and(eq(directoryFlashcards.userId, userId), gte(directoryFlashcards.lapses, LEECH_LAPSES)))
    .orderBy(desc(directoryFlashcards.lapses))
    .limit(limit);
}

/** AI-rewrite a leech into a sharper card, reset its lapse count, and put it
 *  back in the queue as (effectively) a new card. */
export async function rewriteLeechAction(cardId: string) {
  Id.parse(cardId);
  const { user } = await requireUser();

  try {
    const refused = await aiRefusal(user.id);
    if (refused) return { ok: false as const, error: refused };
    const [card] = await db
      .select({
        question: directoryFlashcards.question,
        answer: directoryFlashcards.answer,
      })
      .from(directoryFlashcards)
      .where(and(eq(directoryFlashcards.id, cardId), eq(directoryFlashcards.userId, user.id)))
      .limit(1);
    if (!card) return { ok: false as const, error: "Card not found" };

    const rewritten = await rewriteFlashcard(card.question, card.answer);
    if (!rewritten) return { ok: false as const, error: "Couldn't rewrite (AI unavailable)" };

    await db
      .update(directoryFlashcards)
      .set({
        question: rewritten.question,
        answer: rewritten.answer,
        // New formulation = new memory. Restart scheduling from scratch.
        stability: null,
        difficulty: null,
        lapses: 0,
        repetitions: 0,
        intervalDays: 0,
        lastReviewedAt: null,
        dueDate: new Date(),
        updatedAt: new Date(),
      })
      .where(and(eq(directoryFlashcards.id, cardId), eq(directoryFlashcards.userId, user.id)));
    revalidatePath("/study");
    return { ok: true as const, card: rewritten };
  } catch (err) {
    return { ok: false as const, error: await failed("rewriteLeechAction", err, "Couldn't rewrite this card") };
  }
}

export type RecallCard = { id: string; question: string; answer: string };

/**
 * A couple of due cards for surfaces that aren't the study page — the daily
 * brief in particular. `fetchDueCards` needs a userId the client doesn't have,
 * so this resolves the session itself. Returns [] rather than an error shape:
 * callers embed this in something the user came for, and a recall prompt
 * failing must never take that page down with it.
 */
export async function fetchRecallCardsAction(limit = 2): Promise<RecallCard[]> {
  try {
    const cards = await fetchDueCards(Math.max(1, Math.min(limit, 5)));
    return cards.map((c) => ({ id: c.id, question: c.question, answer: c.answer }));
  } catch (err) {
    await failed("fetchRecallCardsAction", err, "Couldn't load the list");
    return [];
  }
}

export type ProposedCard = { question: string; answer: string };

/**
 * Draft flashcards from text WITHOUT saving them. The reader shows these for
 * per-card approval — adding to someone's study deck uninvited costs them
 * review time later, so nothing is persisted here.
 */
export async function proposeCardsFromTextAction(input: { title: string; text: string }) {
  const title = (input.title ?? "").slice(0, 300);
  const text = (input.text ?? "").trim();
  if (!text) return { ok: false as const, error: "Nothing to make cards from" };
  const { user } = await requireUser();
  try {
    const refused = await aiRefusal(user.id);
    if (refused) return { ok: false as const, error: refused };
    const settings = await getUserSettings(user.id);
    const cards = await generateFlashcards(title, text.slice(0, 6000), {
      count: settings.flashcardCount ?? DEFAULT_FLASHCARD_COUNT,
      difficulty: settings.flashcardDifficulty ?? DEFAULT_STUDY_DIFFICULTY,
    });
    if (cards.length === 0) {
      return {
        ok: false as const,
        error: aiAvailable()
          ? "Couldn't draft cards from this article — try again"
          : "AI isn't configured — add an API key in Settings",
      };
    }
    return { ok: true as const, cards: cards as ProposedCard[] };
  } catch (err) {
    return { ok: false as const, error: await failed("proposeCardsFromTextAction", err, "Couldn't draft flashcards") };
  }
}
