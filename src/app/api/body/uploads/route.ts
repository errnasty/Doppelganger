import { NextResponse } from "next/server";
import { z } from "zod";
import { getApiUser } from "@/lib/auth";
import { failed } from "@/lib/problems/report";
import { MAX_UPLOAD_BYTES } from "@/lib/upload-limits";
import { vitals, VitalsError } from "@/lib/vitals/client";
import { uploadSchema } from "@/lib/vitals/types";

const text = (max: number) => z.string().transform((s) => s.slice(0, max)).optional();
const fields = z.object({
  file: z.instanceof(Blob).refine((f) => f.size <= MAX_UPLOAD_BYTES, "This file is too big to be a single activity.").optional(),
  name: text(1000),
  type: text(64),
  guess: text(64),
  start: z.coerce.number().int().positive().optional(),
  seconds: z.coerce.number().positive().max(604_800).optional(),
  metres: z.coerce.number().min(0).max(5_000_000).optional(),
  avg_hr: z.coerce.number().min(20).max(250).optional().catch(undefined),
  max_hr: z.coerce.number().min(20).max(250).optional().catch(undefined),
  calories: z.coerce.number().min(0).max(20_000).optional().catch(undefined),
});

/**
 * Adds one activity from a file. A route rather than an action, because actions
 * wait for each other and a Strava export holds thousands.
 *
 * 422 is about this file and the next may be fine. Anything else is about us.
 */
export async function POST(req: Request) {
  const { user, error } = await getApiUser();
  if (!user) return NextResponse.json({ error: error.message }, { status: error.status });

  const form = await req.formData().catch(() => null);
  const parsed = fields.safeParse(form && Object.fromEntries(form));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "This file didn't arrive in one piece." }, { status: 422 });
  }
  const { file, start, ...rest } = parsed.data;
  try {
    const added = await vitals("/uploads", {
      method: "POST",
      body: {
        ...rest,
        file: file && Buffer.from(await file.arrayBuffer()).toString("base64"),
        started_at: start && new Date(start * 1000).toISOString(),
      },
      schema: uploadSchema,
      timeoutMs: 60_000,
    });
    return NextResponse.json(added);
  } catch (err) {
    if (err instanceof VitalsError && !err.isFault) return NextResponse.json({ error: err.message }, { status: err.status ?? 503 });
    return NextResponse.json({ error: await failed("Body: uploading an activity", err, "Couldn't add the activity", user.id) }, { status: 500 });
  }
}
