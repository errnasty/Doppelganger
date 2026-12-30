import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { STATES } from "@/lib/feedback/db";
import { pictureResponse } from "@/lib/feedback/picture-response";
import { allReports, answerReport, ownerOfKey, pictureOf } from "@/lib/feedback/store";
import { readJson } from "@/lib/net/body";
import { failed } from "@/lib/problems/report";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Answer = z.object({ id: z.uuid(), state: z.enum(STATES), reply: z.string().trim().max(1000).optional() });

/**
 * Reports for whoever fixes them, opened by the owner's key and nothing else
 * (docs/feedback.md). It reads and answers reports, and reaches nothing more.
 */
async function withKey(request: NextRequest, work: (ownerId: string) => Promise<Response>): Promise<Response> {
  try {
    const key = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
    const ownerId = await ownerOfKey(key);
    if (!ownerId) return NextResponse.json({ error: "This key isn't in use. Make one under Settings, Help, Feedback." }, { status: 401 });
    return await work(ownerId);
  } catch (err) {
    return NextResponse.json({ error: await failed("Feedback: reading reports", err, "Couldn't do that") }, { status: 500 });
  }
}

/** What's open, or everything with `?all=1`, or one picture with `?picture=<id>`. */
export const GET = (request: NextRequest) =>
  withKey(request, async (ownerId) => {
    const query = request.nextUrl.searchParams;
    const picture = query.get("picture");
    if (picture !== null) {
      const id = z.uuid().safeParse(picture);
      return pictureResponse(id.success ? await pictureOf(id.data) : null);
    }
    const reports = await allReports({ all: query.get("all") === "1" });
    // Who sent it is only "the owner" or "someone else": a fix needs no name or address.
    return NextResponse.json(
      { reports: reports.map(({ userId, email: _, ...r }) => ({ ...r, from: userId === ownerId ? "the owner" : "someone else" })) },
      { headers: { "cache-control": "no-store" } },
    );
  });

export const POST = (request: NextRequest) =>
  withKey(request, async () => {
    const answer = Answer.safeParse(await readJson(request, 10_000).catch(() => null));
    if (!answer.success) return NextResponse.json({ error: answer.error.issues[0].message }, { status: 400 });
    const { id, state, reply } = answer.data;
    if (!(await answerReport(id, state, reply))) return NextResponse.json({ error: "No such report" }, { status: 404 });
    return NextResponse.json({ ok: true });
  });
