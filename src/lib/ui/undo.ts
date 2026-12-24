import { toast } from "@/lib/toast";
import { explainFailure } from "@/lib/problems/browser";
import { arrive } from "@/lib/ui/arrivals";

type Result = { ok: true; data: string[] | null } | { ok: false; error: string };

/** Long enough to notice, decide and reach for it. It waits while it's pointed at. */
const UNDO_MS = 8000;

/**
 * Says what was done, with a button that takes it back. `undo` answers with the
 * rows that are back, if any, which then slide into their list.
 */
export function sayWithUndo(done: string, undo: (() => Promise<Result>) | null) {
  toast.success(done, {
    duration: undo ? UNDO_MS : undefined,
    action: undo && {
      label: "Undo",
      onClick: async () => {
        const result = await undo().catch((err) => ({ ok: false as const, error: explainFailure("Undoing that", err) }));
        if (!result.ok) return toast.error(result.error);
        arrive(...(result.data ?? []));
        toast.success("Undone");
      },
    },
  });
}
