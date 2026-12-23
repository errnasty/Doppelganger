import { NextResponse } from "next/server";
import { getApiUser } from "@/lib/auth";
import { whenAnswered } from "@/lib/vitals/memory";

/** Answers once Body's server has answered whatever this person's screens asked it, or has failed to. */
export async function GET() {
  const { user, error } = await getApiUser();
  if (!user) return NextResponse.json({ error: error.message }, { status: error.status });
  await whenAnswered(user.id);
  return NextResponse.json({ ok: true });
}
