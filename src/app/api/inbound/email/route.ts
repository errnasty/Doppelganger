import { NextResponse, type NextRequest } from "next/server";
import { equalsConstantTime } from "@/lib/cron-auth";
import { BodyTooLargeError, readJson } from "@/lib/net/body";
import { report } from "@/lib/problems/report";
import { ingestEmail, readInbound } from "@/modules/money";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BYTES = 5_000_000;

/** The secret comes as a bearer token, or as the password of a basic login. */
function presented(request: NextRequest): string {
  const header = request.headers.get("authorization") ?? "";
  const basic = header.match(/^Basic\s+(.+)$/i)?.[1];
  if (basic) return Buffer.from(basic, "base64").toString("utf8").split(":").slice(1).join(":");
  return header.replace(/^Bearer\s+/i, "").trim();
}

/**
 * Forwarded bank alerts, posted by an email-to-webhook service. Answers 200 for
 * every email it has dealt with, including ones it ignores, so the service
 * doesn't send them again; the outcome never says whose address exists.
 */
export async function POST(request: NextRequest) {
  const secret = process.env.INBOUND_EMAIL_SECRET?.trim() ?? "";
  if (secret.length < 16 || !equalsConstantTime(presented(request), secret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  let body: unknown = null;
  try {
    body = await readJson(request, MAX_BYTES);
  } catch (err) {
    if (err instanceof BodyTooLargeError) return NextResponse.json({ error: "Too large" }, { status: 413 });
  }
  const email = readInbound(body);
  if (!email) return NextResponse.json({ error: "Not an email" }, { status: 400 });
  try {
    const outcome = await ingestEmail(email);
    console.log(`inbound email: ${outcome}`);
    return NextResponse.json({ ok: true });
  } catch (err) {
    // A 500 makes the service try again later. Only the kind of error is kept,
    // never its text, which could repeat what was in the email.
    const cause = err instanceof Error ? ((err.cause as { code?: string } | undefined) ?? (err as { code?: string })) : null;
    report("Bank alerts: storing an email", Object.assign(new Error(err instanceof Error ? err.name : "unknown"), { code: cause?.code }));
    return NextResponse.json({ error: "Try again" }, { status: 500 });
  }
}
