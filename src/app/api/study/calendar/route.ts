import { NextResponse } from "next/server";
import { getApiUser } from "@/lib/auth";
import { fetchCalendar } from "@/modules/mind/actions/study";

export const dynamic = "force-dynamic";

/** GET /api/study/calendar?from=&to= : what is due between two moments, for the person signed in. */
export async function GET(req: Request) {
  const { user, error } = await getApiUser();
  if (!user) return NextResponse.json({ error: error?.message }, { status: error?.status });
  const asked = new URL(req.url).searchParams;
  const [from, to] = [asked.get("from") ?? "", asked.get("to") ?? ""];
  if (Number.isNaN(Date.parse(from)) || Number.isNaN(Date.parse(to))) {
    return NextResponse.json({ error: "Invalid dates" }, { status: 400 });
  }
  return NextResponse.json(await fetchCalendar(from, to));
}
