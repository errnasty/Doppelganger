import { NextResponse, type NextRequest } from "next/server";
import { BodyTooLargeError, readJson } from "@/lib/net/body";
import { report } from "@/lib/problems/report";
import { deliver, keyOwner } from "@/modules/body";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BYTES = 20_000_000;

/** Apple Health, posted by an app or a Shortcut on someone's iPhone. Their key says whose it is. */
export async function POST(request: NextRequest) {
  const key = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  const userId = await keyOwner(key);
  if (!userId) return NextResponse.json({ error: "This key isn't in use. Make a new one under Body, Apple Health." }, { status: 401 });
  try {
    const done = await deliver(userId, await readJson(request, MAX_BYTES));
    return done.ok ? NextResponse.json(done) : NextResponse.json({ error: done.error }, { status: 422 });
  } catch (err) {
    if (err instanceof BodyTooLargeError) {
      return NextResponse.json({ error: "Too much at once. Send one figure a day, or fewer days." }, { status: 413 });
    }
    report("Apple Health: a delivery from the phone", err, { userId });
    return NextResponse.json({ error: "Try again later." }, { status: 500 });
  }
}
