"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { Id } from "@/lib/ids";
import { runAction, type Result } from "@/lib/problems/action";
import { addMemory, changeMemory, FACT_CHARS, forgetMemory } from "@/modules/mind/lib/ai/memory";

const Fact = z.string().trim().min(3, "Write a few words.").max(FACT_CHARS, `Keep it under ${FACT_CHARS} characters.`);
const PLACE = "Settings: what Ask remembers";
class Known extends Error {}
const known = (err: unknown) => (err instanceof Known ? err.message : null);

export async function rememberAction(fact: string): Promise<Result<{ id: string; fact: string }>> {
  return runAction({ place: PLACE, doing: "keep that", known }, async (userId) => {
    const text = Fact.parse(fact);
    const said = await addMemory(userId, text);
    if (!said.ok) throw new Known(said.error);
    revalidatePath("/settings");
    return { id: said.id, fact: text };
  });
}

export async function correctMemoryAction(id: string, fact: string): Promise<Result<string>> {
  return runAction({ place: PLACE, doing: "change that", known }, async (userId) => {
    const text = Fact.parse(fact);
    if (!(await changeMemory(userId, Id.parse(id), text))) throw new Known("It has forgotten that already.");
    revalidatePath("/settings");
    return text;
  });
}

export async function forgetAction(id: string): Promise<Result> {
  return runAction({ place: PLACE, doing: "forget that" }, async (userId) => {
    await forgetMemory(userId, Id.parse(id));
    revalidatePath("/settings");
    return null;
  });
}
