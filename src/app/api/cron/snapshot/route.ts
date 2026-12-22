import { NextResponse, type NextRequest } from "next/server";
import { checkCronAuth } from "@/lib/cron-auth";
import { snapshotEveryone } from "@/modules/home";

export const runtime = "nodejs";
export const maxDuration = 300;
export const dynamic = "force-dynamic";

/** Nightly, from .github/workflows/home.yml: hours, levels and the day's stats. */
export async function GET(request: NextRequest) {
  const denied = checkCronAuth(request);
  if (denied) return denied;
  const result = await snapshotEveryone();
  return NextResponse.json(result, { status: result.failed ? 500 : 200 });
}
