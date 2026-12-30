import { NextResponse } from "next/server";
import { z } from "zod";
import { getApiUser } from "@/lib/auth";
import { KINDS } from "@/lib/feedback/db";
import { MAX_PICTURE_BYTES, pictureType } from "@/lib/feedback/picture";
import { addReport } from "@/lib/feedback/store";
import { failed } from "@/lib/problems/report";
import { checkRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

const PER_DAY = 20;
const Sent = z.object({
  kind: z.enum(KINDS),
  said: z.string().trim().min(1, "Say what it's about first.").max(4000, "That's too long. Keep it under 4,000 letters."),
  screen: z.string().max(200).nullable(),
  device: z.string().max(300).nullable(),
  code: z.string().regex(/^\w{1,40}$/).nullable(),
});

/** One report or idea. Whose it is comes from the session only. */
export async function POST(req: Request) {
  const { user, sampleOf, error } = await getApiUser();
  if (!user) return NextResponse.json({ error: error.message }, { status: error.status });
  if (Number(req.headers.get("content-length") ?? 0) > MAX_PICTURE_BYTES + 50_000) {
    return NextResponse.json({ error: "That picture is too big. Try a smaller one." }, { status: 413 });
  }
  const form = await req.formData().catch(() => null);
  const parsed = Sent.safeParse(Object.fromEntries(Object.keys(Sent.shape).map((name) => [name, form?.get(name) ?? null])));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 });
  const file = form!.get("picture");
  const picture = file instanceof Blob && file.size ? Buffer.from(await file.arrayBuffer()) : null;
  if (picture && (picture.length > MAX_PICTURE_BYTES || !pictureType(picture))) {
    return NextResponse.json({ error: "That picture can't be used. Try a screenshot." }, { status: 400 });
  }
  if (!(await checkRateLimit(sampleOf ?? user.id, "feedback", PER_DAY, 86_400)).allowed) {
    return NextResponse.json({ error: "That's a lot for one day. Try again tomorrow." }, { status: 429 });
  }
  try {
    await addReport({ userId: user.id, sampleOf }, { ...parsed.data, picture });
    return new NextResponse(null, { status: 204 });
  } catch (err) {
    return NextResponse.json({ error: await failed("Feedback", err, "Couldn't send it", user.id) }, { status: 500 });
  }
}
