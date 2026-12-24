import { NextResponse } from "next/server";
import { z } from "zod";
import { getApiUser } from "@/lib/auth";
import { failed } from "@/lib/problems/report";
import { vitals, VitalsError } from "@/lib/vitals/client";
import { appleHealthSchema } from "@/lib/vitals/types";

/** Vitals checks each figure; this only keeps one request to a sensible size. */
const part = z.object({ days: z.array(z.record(z.string(), z.unknown())).max(500), nights: z.array(z.record(z.string(), z.unknown())).max(500) });

/** One part of an export, already read in the browser. `finishUploads` does the sums after the last. */
export async function POST(req: Request) {
  const { user, error } = await getApiUser();
  if (!user) return NextResponse.json({ error: error.message }, { status: error.status });
  const parsed = part.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "This part of the export didn't arrive in one piece." }, { status: 422 });
  try {
    const body = { ...parsed.data, finish: false };
    return NextResponse.json(await vitals("/apple-health", { method: "POST", body, schema: appleHealthSchema, timeoutMs: 60_000 }));
  } catch (err) {
    if (err instanceof VitalsError && !err.isFault) return NextResponse.json({ error: err.message }, { status: err.status ?? 503 });
    return NextResponse.json({ error: await failed("Body: reading an Apple Health export", err, "Couldn't add your Apple Health data", user.id) }, { status: 500 });
  }
}
