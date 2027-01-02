import { getApiUser } from "@/lib/auth";
import { pictureResponse } from "@/lib/feedback/picture-response";
import { checkRateLimit } from "@/lib/rate-limit";
import { fetchCover } from "@/modules/mind/lib/books/find";

/** The cover of a book that was found but not added yet. It passes through here so that Open Library never sees who is looking. */
export async function GET(_req: Request, { params }: { params: Promise<{ cover: string }> }) {
  const { user, error } = await getApiUser();
  if (!user) return new Response(error.message, { status: error.status });
  const { cover } = await params;
  if (!/^[1-9]\d{0,9}$/.test(cover)) return pictureResponse(null);
  if (!(await checkRateLimit(user.id, "books:covers", 400, 60)).allowed) return new Response("Too many", { status: 429 });
  return pictureResponse(await fetchCover(Number(cover), "M").catch(() => null));
}
