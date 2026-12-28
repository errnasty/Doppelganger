import { appendMessage, type AppendMessageInput } from "@/modules/mind/actions/ask-threads";
import { explainFailure } from "@/lib/problems/browser";
import { toast } from "@/lib/toast";

const AGAIN_MS = 1_500;
/** One at a time, so that a question sent twice is still kept before its answer. */
let last: Promise<unknown> = Promise.resolve();

async function tryToSave(message: AppendMessageInput) {
  return appendMessage(message).catch((err) => ({ ok: false as const, error: explainFailure("Ask: saving a message", err), gone: undefined }));
}

/**
 * Keeps one part of a conversation, trying once more before saying it couldn't.
 * Nothing waits for it: what was said is on the screen either way.
 */
export function saveMessage(message: AppendMessageInput): Promise<boolean> {
  const job = last.then(async () => {
    let said = await tryToSave(message);
    if (!said.ok && !said.gone) {
      await new Promise((resolve) => setTimeout(resolve, AGAIN_MS));
      said = await tryToSave(message);
    }
    // Deleted while the answer was being written: there is nowhere to keep it.
    if (!said.ok && !said.gone) {
      toast.error("Part of this conversation wasn't saved", { id: "ask-unsaved", description: `${said.error} Copy anything you want to keep.` });
    }
    return said.ok;
  });
  last = job;
  return job;
}

/** Once everything said so far has been kept, or couldn't be. */
export const afterSaving = () => last;
