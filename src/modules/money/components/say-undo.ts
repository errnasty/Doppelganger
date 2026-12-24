import { sayWithUndo } from "@/lib/ui/undo";
import { undoPayments } from "@/modules/money/actions";

/** Says what happened to a payment, with Undo when the change gave out a note for it. */
export const sayWithNote = (done: string, note: string | null) => sayWithUndo(done, note === null ? null : () => undoPayments(note));
