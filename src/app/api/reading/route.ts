import { NextResponse } from "next/server";
import { getApiUser } from "@/lib/auth";
import { failed } from "@/lib/problems/report";
import { ReadingReportSchema } from "@/modules/mind/lib/activity/reading-entry";
import { recordReading } from "@/modules/mind/lib/activity/record";

/** Reading time reported by the reader. The user comes from the session only. */
export async function POST(req: Request) {
  const { user, error } = await getApiUser();
  if (!user) return NextResponse.json({ error: error.message }, { status: error.status });

  const parsed = ReadingReportSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid report" }, { status: 400 });

  try {
    await recordReading(user.id, parsed.data.entries);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: await failed("Mind: reading time", err, "Couldn't save reading time", user.id) }, { status: 500 });
  }
}
