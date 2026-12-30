import { z } from "zod";
import { isOwner } from "@/lib/allowed-emails";
import { getApiUser } from "@/lib/auth";
import { pictureResponse } from "@/lib/feedback/picture-response";
import { pictureOf } from "@/lib/feedback/store";

export const runtime = "nodejs";

/** The picture with a report: for whoever sent it, and the owner. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { user, sampleOf, error } = await getApiUser();
  if (!user) return new Response(error.message, { status: error.status });
  const id = z.uuid().safeParse((await params).id);
  return pictureResponse(id.success ? await pictureOf(id.data, isOwner(user.email) ? undefined : (sampleOf ?? user.id)) : null);
}
