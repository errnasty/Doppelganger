import { NextResponse } from "next/server";
import { z } from "zod";
import { getApiUser } from "@/lib/auth";
import { describe } from "@/lib/problems/describe";
import { addFromBrowser, claimProblem } from "@/lib/problems/store";

const problem = z.object({
  code: z.string().regex(/^\w{1,40}$/),
  place: z.string().min(1).max(80),
  message: z.string().min(1).max(500),
  detail: z.string().max(4000).nullable(),
  screen: z.string().max(200),
});

/** A problem this person's browser saw. Whose it is comes from the session only. */
export async function POST(req: Request) {
  const { user, error } = await getApiUser();
  if (!user) return NextResponse.json({ error: error.message }, { status: error.status });
  const parsed = problem.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid report" }, { status: 400 });
  try {
    // The server has already written down what it knows about its own failures,
    // and that's more than the browser was told: hand it to the error screen.
    const known = await claimProblem(user.id, parsed.data.code, parsed.data.screen);
    if (known) return NextResponse.json(known);
    await addFromBrowser(user.id, parsed.data);
  } catch (err) {
    console.error(`[${parsed.data.code}] ${parsed.data.place}: ${parsed.data.message} (not saved: ${describe(err).detail})`);
  }
  return new NextResponse(null, { status: 204 });
}
