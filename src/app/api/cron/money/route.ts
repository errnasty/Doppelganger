import { report } from "@/lib/problems/report";
import { NextResponse, type NextRequest } from "next/server";
import { checkCronAuth } from "@/lib/cron-auth";
import { refreshRates, syncAllBrokers } from "@/modules/money";

export const runtime = "nodejs";
export const maxDuration = 300;
export const dynamic = "force-dynamic";

/**
 * Daily, from .github/workflows/money.yml: exchange rates, then everyone's IBKR
 * report. A person's own problem (an expired token) is shown to them in
 * Money → Investments and doesn't fail the job.
 */
export async function GET(request: NextRequest) {
  const denied = checkCronAuth(request);
  if (denied) return denied;
  const [rates, brokers] = await Promise.allSettled([refreshRates(), syncAllBrokers()]);
  const failed = [rates, brokers].some((r) => r.status === "rejected");
  if (rates.status === "rejected") report("Scheduled: exchange rates", rates.reason);
  if (brokers.status === "rejected") report("Scheduled: IBKR", brokers.reason);
  return NextResponse.json(
    {
      rates: rates.status === "fulfilled" ? rates.value : String(rates.reason?.message ?? "failed"),
      brokers: brokers.status === "fulfilled" ? brokers.value : "failed",
    },
    { status: failed ? 500 : 200 },
  );
}
