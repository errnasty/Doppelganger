import { NextResponse, type NextRequest } from "next/server";
import { checkCronAuth } from "@/lib/cron-auth";
import { report } from "@/lib/problems/report";
import { pruneProblems } from "@/lib/problems/store";
import { snapshotEveryone } from "@/modules/home";

export const runtime = "nodejs";
export const maxDuration = 300;
export const dynamic = "force-dynamic";

/** Nightly, from .github/workflows/home.yml: hours, levels and the day's stats. */
export async function GET(request: NextRequest) {
  const denied = checkCronAuth(request);
  if (denied) return denied;
  await pruneProblems().catch((err) => void report("Scheduled: clearing old problems", err));
  const result = await snapshotEveryone();
  return NextResponse.json(result, { status: result.failed ? 500 : 200 });
}
