import { NextResponse, type NextRequest } from "next/server";
import { checkCronAuth } from "@/lib/cron-auth";
import { sendReminders } from "@/modules/home";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Every 15 minutes, from .github/workflows/home.yml. */
export async function GET(request: NextRequest) {
  return checkCronAuth(request) ?? NextResponse.json(await sendReminders());
}
