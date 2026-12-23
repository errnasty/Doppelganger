import { NextResponse } from "next/server";
import { getApiUser } from "@/lib/auth";
import { listThreads } from "@/modules/mind/actions/ask-threads";

export const dynamic = "force-dynamic";

/** GET /api/ask/threads : the conversations of the person signed in, newest first. */
export async function GET() {
  const { user, error } = await getApiUser();
  if (!user) return NextResponse.json({ error: error?.message }, { status: error?.status });
  return NextResponse.json(await listThreads());
}
