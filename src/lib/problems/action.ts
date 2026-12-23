import "server-only";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { SampleError } from "@/lib/sample/account";
import { VitalsError } from "@/lib/vitals/client";
import { describe } from "./describe";
import { reportShown } from "./report";

export type Result<T = null> = { ok: true; data: T } | { ok: false; error: string };

/**
 * Runs one change for the signed-in person. What they can fix comes back as it
 * is; anything else says what failed and why, with a code to look it up by.
 * `doing` completes "Couldn't …": "save the workout".
 */
export async function runAction<T>(
  { place, doing, known }: { place: string; doing: string; known?: (err: unknown) => string | null },
  work: (userId: string) => Promise<T>,
): Promise<Result<T>> {
  const { user } = await requireUser();
  try {
    return { ok: true, data: await work(user.id) };
  } catch (err) {
    unstable_rethrow(err);
    const said = known?.(err);
    if (said) return { ok: false, error: said };
    if (err instanceof z.ZodError) {
      return { ok: false, error: err.issues[0]?.message ?? "Check the values and try again." };
    }
    if (err instanceof SampleError) return { ok: false, error: err.message };
    // Vitals explained why it said no, such as a wrong Garmin password.
    if (err instanceof VitalsError && !err.isFault) return { ok: false, error: err.message };
    const reason = err instanceof VitalsError ? err.message : describe(err).reason;
    const message = `Couldn't ${doing}. ${reason}`;
    const code = await reportShown(place, err, { userId: user.id, message });
    return { ok: false, error: `${message} Reference ${code}.` };
  }
}
