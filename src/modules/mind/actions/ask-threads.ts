"use server";

import { Id } from "@/lib/ids";
import type { Area } from "@/lib/about/areas";
import { failed, report } from "@/lib/problems/report";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db";
import {
  askMessages,
  askThreads,
  type AskMessage,
  type AskSourceRef,
  type AskUsage,
  type AskWebSource,
} from "@/modules/mind/db/schema";
import { requireUser } from "@/lib/auth";
import type { AnswerChart } from "@/modules/mind/lib/ai/ask/charts";
import { SETTLED, type KeptOffer } from "@/modules/mind/lib/ai/ask/offers";
import { VOTE_REASONS, VOTES, type Vote, type VoteReason } from "@/modules/mind/lib/ai/ask/vote";

export type ThreadSummary = {
  id: string;
  title: string;
  updatedAt: string;
};

export type ThreadMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources: AskSourceRef[];
  webSources: AskWebSource[];
  areas: Area[];
  notes: string[];
  offers: KeptOffer[];
  charts: AnswerChart[];
  usage: AskUsage | null;
  model: string | null;
  vote: Vote | null;
  voteReason: VoteReason | null;
};

/** Derive a thread title from the first user message (trimmed). */
function titleFrom(text: string): string {
  const t = text.trim().replace(/\s+/g, " ");
  if (!t) return "New conversation";
  return t.length > 80 ? `${t.slice(0, 80)}…` : t;
}

/** All of the user's threads, most-recently-updated first. */
export async function listThreads(): Promise<ThreadSummary[]> {
  const { user } = await requireUser();
  try {
    const rows = await db
      .select({
        id: askThreads.id,
        title: askThreads.title,
        updatedAt: sql<string>`${askThreads.updatedAt}::text`,
      })
      .from(askThreads)
      .where(eq(askThreads.userId, user.id))
      .orderBy(desc(askThreads.updatedAt))
      .limit(200);
    return rows;
  } catch (err) {
    report("Mind: Ask history", err, { userId: user.id });
    // A read hiccup / pending migration must not break the Ask page.
    return [];
  }
}

/** One thread's messages in order, or null if not found / not owned. */
export async function loadThread(
  threadId: string,
): Promise<{ id: string; title: string; messages: ThreadMessage[] } | null> {
  const { user } = await requireUser();
  try {
    const [thread] = await db
      .select({ id: askThreads.id, title: askThreads.title })
      .from(askThreads)
      .where(and(eq(askThreads.id, threadId), eq(askThreads.userId, user.id)))
      .limit(1);
    if (!thread) return null;
    const rows = await db
      .select()
      .from(askMessages)
      .where(and(eq(askMessages.threadId, threadId), eq(askMessages.userId, user.id)))
      .orderBy(asc(askMessages.createdAt));
    return { id: thread.id, title: thread.title, messages: rows.map(toThreadMessage) };
  } catch (err) {
    report("Mind: Ask history", err, { userId: user.id });
    return null;
  }
}

function toThreadMessage(m: AskMessage): ThreadMessage {
  return {
    id: m.id,
    role: m.role,
    content: m.content,
    sources: m.sources,
    webSources: m.webSources,
    areas: m.areas,
    notes: m.notes,
    offers: m.offers,
    charts: m.charts,
    usage: m.usage,
    model: m.model,
    vote: m.vote,
    voteReason: m.voteReason,
  };
}

/** Create an empty thread and return its id. */
export async function createThread(): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const { user } = await requireUser();
  try {
    const [row] = await db
      .insert(askThreads)
      .values({ userId: user.id })
      .returning({ id: askThreads.id });
    return { ok: true, id: row.id };
  } catch (err) {
    return { ok: false, error: await failed("Ask: starting a conversation", err, "Couldn't start a conversation", user.id) };
  }
}

export type AppendMessageInput = {
  /** Its own, so that sending it again keeps one copy. */
  id: string;
  threadId: string;
  role: "user" | "assistant";
  content: string;
  sources?: AskSourceRef[];
  webSources?: AskWebSource[];
  areas?: Area[];
  notes?: string[];
  offers?: KeptOffer[];
  charts?: AnswerChart[];
  usage?: AskUsage | null;
  model?: string | null;
};

const MessageBasics = z.object({ id: Id, threadId: Id, role: z.enum(["user", "assistant"]), content: z.string().max(200_000) });

/**
 * Append a message to a thread (ownership-checked). The first user message also
 * names the thread; every append bumps the thread's updatedAt so the sidebar
 * re-sorts.
 */
export async function appendMessage(
  input: AppendMessageInput,
): Promise<{ ok: true } | { ok: false; error: string; gone?: true }> {
  MessageBasics.parse(input);
  const { user } = await requireUser();
  try {
    const [thread] = await db
      .select({ id: askThreads.id, title: askThreads.title })
      .from(askThreads)
      .where(and(eq(askThreads.id, input.threadId), eq(askThreads.userId, user.id)))
      .limit(1);
    if (!thread) return { ok: false, error: "That conversation was deleted.", gone: true };

    await db
      .insert(askMessages)
      .values({
        id: input.id,
        threadId: input.threadId,
        userId: user.id,
        role: input.role,
        content: input.content,
        sources: input.sources ?? [],
        webSources: input.webSources ?? [],
        areas: input.areas ?? [],
        notes: input.notes ?? [],
        offers: input.offers ?? [],
        charts: input.charts ?? [],
        usage: input.usage ?? null,
        model: input.model ?? null,
      })
      .onConflictDoNothing();

    // First user message names an untitled thread; always bump updatedAt.
    const shouldTitle =
      input.role === "user" && thread.title === "New conversation" && input.content.trim().length > 0;
    await db
      .update(askThreads)
      .set({ updatedAt: new Date(), ...(shouldTitle ? { title: titleFrom(input.content) } : {}) })
      .where(eq(askThreads.id, input.threadId));

    return { ok: true };
  } catch (err) {
    return { ok: false, error: await failed("Ask: saving a message", err, "Couldn't save this message", user.id) };
  }
}

const Settling = z.object({ messageId: Id, offerId: Id, settled: z.enum(SETTLED), href: z.string().startsWith("/").max(300).optional() });

/** Keeps what became of something Ask offered, so its card says so next time. */
export async function settleOffer(input: z.infer<typeof Settling>) {
  const { messageId, offerId, settled, href } = Settling.parse(input);
  const { user } = await requireUser();
  const change = JSON.stringify({ settled, ...(href && { href }) });
  await db
    .update(askMessages)
    .set({
      offers: sql`(select coalesce(jsonb_agg(case when o->>'id' = ${offerId} then o || ${change}::jsonb else o end order by i), '[]'::jsonb)
        from jsonb_array_elements(${askMessages.offers}) with ordinality as x(o, i))`,
    })
    .where(and(eq(askMessages.id, messageId), eq(askMessages.userId, user.id)));
}

const Voting = z.object({
  messageId: Id,
  vote: z.enum(VOTES).nullable(),
  reason: z.enum(Object.keys(VOTE_REASONS) as [VoteReason, ...VoteReason[]]).nullable(),
});

/** Keeps what someone thought of an answer, or forgets it again. */
export async function voteOnAnswer(input: z.infer<typeof Voting>): Promise<{ ok: true } | { ok: false; error: string }> {
  const { messageId, vote, reason } = Voting.parse(input);
  const { user } = await requireUser();
  try {
    const kept = await db
      .update(askMessages)
      .set({ vote, voteReason: vote === "down" ? reason : null })
      .where(and(eq(askMessages.id, messageId), eq(askMessages.userId, user.id), eq(askMessages.role, "assistant")))
      .returning({ id: askMessages.id });
    return kept.length ? { ok: true } : { ok: false, error: "This answer wasn't saved, so there is nothing to add that to." };
  } catch (err) {
    return { ok: false, error: await failed("Ask: rating an answer", err, "Couldn't save that", user.id) };
  }
}

export async function renameThread(threadId: string, title: string) {
  Id.parse(threadId);
  const { user } = await requireUser();
  const clean = title.trim().slice(0, 120) || "New conversation";
  try {
    await db
      .update(askThreads)
      .set({ title: clean, updatedAt: new Date() })
      .where(and(eq(askThreads.id, threadId), eq(askThreads.userId, user.id)));
    return { ok: true as const };
  } catch (err) {
    return { ok: false as const, error: await failed("Ask: renaming a conversation", err, "Couldn't rename this conversation", user.id) };
  }
}

export async function deleteThread(threadId: string) {
  Id.parse(threadId);
  const { user } = await requireUser();
  try {
    await db
      .delete(askThreads)
      .where(and(eq(askThreads.id, threadId), eq(askThreads.userId, user.id)));
    return { ok: true as const };
  } catch (err) {
    return { ok: false as const, error: await failed("Ask: deleting a conversation", err, "Couldn't delete this conversation", user.id) };
  }
}
