import { NextResponse } from "next/server";
import { z } from "zod";
import { getApiUser } from "@/lib/auth";
import { report } from "@/lib/problems/report";
import { noteVisit, VISIT_TABS } from "@/lib/visits/store";

const Visit = z.strictObject({ tab: z.enum(VISIT_TABS) });

/** A tab was opened this week. Who by comes from the session only. */
export async function POST(req: Request) {
  const { user, sampleOf, error } = await getApiUser();
  if (!user) return NextResponse.json({ error: error.message }, { status: error.status });
  const parsed = Visit.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid visit" }, { status: 400 });
  // Looking around in made-up data says nothing about anyone.
  if (sampleOf === null) {
    try {
      await noteVisit(user.id, parsed.data.tab);
    } catch (err) {
      report("Visits: noting a tab", err, { userId: user.id });
      return NextResponse.json({ error: "Not saved" }, { status: 500 });
    }
  }
  return new NextResponse(null, { status: 204 });
}
