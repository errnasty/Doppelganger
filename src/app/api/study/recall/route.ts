import { NextResponse } from "next/server";
import { getApiUser } from "@/lib/auth";
import { fetchRecallCardsAction } from "@/modules/mind/actions/review";

export const dynamic = "force-dynamic";

/** GET /api/study/recall : two cards that are due, for the Daily Brief. */
export async function GET() {
  const { user, error } = await getApiUser();
  if (!user) return NextResponse.json({ error: error?.message }, { status: error?.status });
  return NextResponse.json(await fetchRecallCardsAction(2));
}
