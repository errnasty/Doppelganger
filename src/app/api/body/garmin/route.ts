import { NextResponse } from "next/server";
import { z } from "zod";
import { runAction } from "@/lib/problems/action";
import { getApiUser } from "@/lib/auth";
import { todayFor } from "@/lib/profile/timezone";
import { addToGarmin } from "@/modules/body";

export const maxDuration = 300;

const Body = z.object({ days: z.array(z.string().date()).min(1).max(14) });

/**
 * Adds the plan's sessions on these days to Garmin. A route, not an action:
 * Garmin takes some seconds for each, and nothing else they tap should wait
 * behind it. It carries on when the page is closed.
 */
export async function POST(req: Request) {
  const { user, error } = await getApiUser();
  if (!user) return NextResponse.json({ ok: false, error: error.message }, { status: error.status });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, error: "Those days can't be read. Reload the page and try again." }, { status: 400 });
  return NextResponse.json(
    await runAction({ place: "Training plan", doing: "add it to Garmin" }, async (userId) => {
      const today = await todayFor(userId);
      return addToGarmin(userId, parsed.data.days.filter((d) => d >= today));
    }),
  );
}
