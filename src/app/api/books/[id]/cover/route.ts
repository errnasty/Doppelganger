import { getApiUser } from "@/lib/auth";
import { pictureResponse } from "@/lib/feedback/picture-response";
import { Id } from "@/lib/ids";
import { report } from "@/lib/problems/report";
import { getCover } from "@/modules/mind/lib/books/store";

/** The cover of one of the person's own books. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { user, error } = await getApiUser();
  if (!user) return new Response(error.message, { status: error.status });
  const id = Id.safeParse((await params).id);
  if (!id.success) return pictureResponse(null);
  return pictureResponse(
    await getCover(user.id, id.data).catch((err) => {
      report("Books: reading a cover", err, { userId: user.id });
      return null;
    }),
  );
}
