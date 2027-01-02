import { and, desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { holdOn } from "@/lib/db/hold";
import { askMemory } from "@/modules/mind/db/schema";

export const MAX_FACTS = 40;
export const FACT_CHARS = 400;

/** The user's remembered facts, newest first. Fail-soft → []. */
export async function getMemory(userId: string): Promise<{ id: string; fact: string }[]> {
  try {
    return await db
      .select({ id: askMemory.id, fact: askMemory.fact })
      .from(askMemory)
      .where(eq(askMemory.userId, userId))
      .orderBy(desc(askMemory.createdAt))
      .limit(MAX_FACTS);
  } catch {
    return [];
  }
}

/** Compact block for injecting remembered facts into a system prompt. */
export async function memoryBlock(userId: string): Promise<string> {
  const facts = await getMemory(userId);
  if (facts.length === 0) return "";
  return `\n\nWHAT YOU REMEMBER ABOUT THE USER:\n${facts.map((f) => `- ${f.fact}`).join("\n")}`;
}

/** Keeps a fact, once however often it's said. */
export async function addMemory(userId: string, fact: string): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const clean = fact.trim().slice(0, FACT_CHARS);
  if (!clean) return { ok: false, error: "Write what it should remember." };
  return db.transaction(async (tx) => {
    await holdOn(tx, `memory:${userId}`);
    const had = await tx
      .select({ id: askMemory.id, fact: askMemory.fact })
      .from(askMemory)
      .where(eq(askMemory.userId, userId));
    const same = had.find((f) => f.fact.toLowerCase() === clean.toLowerCase());
    if (same) return { ok: true, id: same.id };
    if (had.length >= MAX_FACTS) return { ok: false, error: `It already remembers ${MAX_FACTS} things. Delete one in Settings first.` };
    const [row] = await tx.insert(askMemory).values({ userId, fact: clean }).returning({ id: askMemory.id });
    return { ok: true, id: row.id };
  });
}

/** Corrects a fact. False when it's gone. */
export async function changeMemory(userId: string, id: string, fact: string): Promise<boolean> {
  const changed = await db
    .update(askMemory)
    .set({ fact: fact.trim().slice(0, FACT_CHARS) })
    .where(and(eq(askMemory.id, id), eq(askMemory.userId, userId)))
    .returning({ id: askMemory.id });
  return changed.length > 0;
}

export async function forgetMemory(userId: string, id: string): Promise<void> {
  await db.delete(askMemory).where(and(eq(askMemory.id, id), eq(askMemory.userId, userId)));
}
