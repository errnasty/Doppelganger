"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { isOwner } from "@/lib/allowed-emails";
import { runAction, type Result } from "@/lib/problems/action";
import { STATES } from "./db";
import { answerReport, makeKey, removeKey, removeMyReport } from "./store";

const Id = z.uuid();
const Answer = z.object({ id: Id, state: z.enum(STATES) });

class NotOwner extends Error {}
const known = (err: unknown) => (err instanceof NotOwner ? "Only the owner of this app can do that." : null);

/** Whose reports these are, also while they look around with sample data. */
async function self() {
  const { user, sampleOf } = await requireUser();
  return { id: sampleOf ?? user.id, owner: isOwner(user.email) };
}

export async function removeReportAction(id: string): Promise<Result> {
  return runAction({ place: "Feedback", doing: "delete the report" }, async () => {
    const checked = Id.parse(id);
    await removeMyReport((await self()).id, checked);
    revalidatePath("/settings/feedback");
    return null;
  });
}

export async function answerReportAction(input: z.input<typeof Answer>): Promise<Result> {
  return runAction({ place: "Feedback", doing: "save that", known }, async () => {
    const { id, state } = Answer.parse(input);
    if (!(await self()).owner) throw new NotOwner();
    await answerReport(id, state);
    revalidatePath("/settings/feedback");
    return null;
  });
}

export async function makeKeyAction(): Promise<Result<string>> {
  return runAction({ place: "Feedback", doing: "make a key", known }, async () => {
    const { id, owner } = await self();
    if (!owner) throw new NotOwner();
    return makeKey(id);
  });
}

export async function removeKeyAction(): Promise<Result> {
  return runAction({ place: "Feedback", doing: "remove the key", known }, async () => {
    await removeKey((await self()).id);
    revalidatePath("/settings/feedback");
    return null;
  });
}
