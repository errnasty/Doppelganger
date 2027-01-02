import "server-only";
import { listBooks } from "./store";

const MOST = 40;

/** The library for Ask, one line a book. */
export async function aboutBooks(userId: string): Promise<string[]> {
  const all = await listBooks(userId);
  return all.slice(0, MOST).map((b) => {
    const place = b.status === "reading" ? `reading, at ${b.unit === "pages" ? "page" : "chapter"} ${b.position}${b.total ? ` of ${b.total}` : ""}` : b.status === "finished" ? `finished${b.finishedOn ? ` on ${b.finishedOn}` : ""}` : "wants to read";
    return `- ${b.title}${b.author ? ` by ${b.author}` : ""}: ${place}`;
  });
}
