"use server";

import { failed } from "@/lib/problems/report";
import { z } from "zod";
import { aiRefusal } from "@/lib/ai/allowance";
import { requireUser } from "@/lib/auth";
import { editAssist, type EditAssistMode } from "@/modules/mind/lib/ai/edit-assist";

const EditAssistSchema = z.object({
  mode: z.enum(["rewrite", "summarize", "continue"]),
  selection: z.string().max(4000),
  title: z.string().max(300),
  before: z.string().max(4000),
  after: z.string().max(4000),
});

/**
 * Rewrite/summarize the selected text, or continue writing from the cursor,
 * inside a note being edited. The caller splices the returned text into the
 * textarea itself — this action does not touch the database.
 */
export async function editAssistAction(input: {
  mode: EditAssistMode;
  selection: string;
  title: string;
  before: string;
  after: string;
}) {
  const parsed = EditAssistSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "Invalid request" };
  const { user } = await requireUser();

  try {
    const refused = await aiRefusal(user.id);
    if (refused) return { ok: false as const, error: refused };
    const text = await editAssist(parsed.data.mode, parsed.data.selection, {
      title: parsed.data.title,
      before: parsed.data.before,
      after: parsed.data.after,
    });
    if (!text) return { ok: false as const, error: "Couldn't generate a suggestion" };
    return { ok: true as const, text };
  } catch (err) {
    return { ok: false as const, error: await failed("editAssistAction", err, "Couldn't generate a suggestion") };
  }
}
