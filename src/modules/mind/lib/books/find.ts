import "server-only";
import { z } from "zod";
import { MAX_PICTURE_BYTES, pictureType } from "@/lib/feedback/picture";

// Open Library: free, no key, and it knows light novels by volume as well as print.
const SITE = () => (process.env.OPEN_LIBRARY_URL ?? "https://openlibrary.org").replace(/\/+$/, "");
const COVERS = () => (process.env.OPEN_LIBRARY_COVERS_URL ?? "https://covers.openlibrary.org").replace(/\/+$/, "");

/** It often drops the first connection, and answers the next. */
const TRIES = 3;
const TIMEOUT_MS = 8_000;
const MOST = 20;

export type Found = { key: string; title: string; author: string | null; year: number | null; coverId: number | null; pages: number | null };

const count = z.number().int().positive().nullish().catch(null);
const answer = z.object({
  docs: z.array(
    z.object({
      key: z.string(),
      title: z.string().min(1),
      author_name: z.array(z.string()).nullish(),
      first_publish_year: z.number().int().nullish().catch(null),
      cover_i: count,
      number_of_pages_median: count,
      editions: z.object({ docs: z.array(z.object({ key: z.string(), title: z.string().nullish(), cover_i: count, number_of_pages: count })) }).nullish().catch(null),
    }),
  ),
});
const FIELDS = "key,title,author_name,first_publish_year,cover_i,number_of_pages_median,editions,editions.key,editions.title,editions.cover_i,editions.number_of_pages";

async function ask(url: string): Promise<Response> {
  for (let tried = 1; ; tried++) {
    try {
      const res = await fetch(url, { headers: { "user-agent": "book-search" }, signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (res.status < 500 || tried === TRIES) return res;
      await res.body?.cancel();
    } catch (err) {
      if (tried === TRIES) throw err;
    }
  }
}

/** Books by title, author or ISBN. Each is named and pictured as its English edition is, where there is one. */
export async function findBooks(query: string): Promise<Found[]> {
  const isbn = query.replace(/[\s-]/g, "");
  const q = /^(\d{9}[\dXx]|\d{13})$/.test(isbn) ? `isbn:${isbn}` : query;
  const res = await ask(`${SITE()}/search.json?${new URLSearchParams({ q, lang: "en", limit: String(MOST), fields: FIELDS })}`);
  if (!res.ok) throw new Error(`Open Library answered ${res.status}`);
  return answer.parse(await res.json()).docs.map((d) => {
    const edition = d.editions?.docs[0];
    return {
      key: (edition?.key ?? d.key).slice(0, 100),
      title: (edition?.title || d.title).slice(0, 300),
      author: d.author_name?.slice(0, 2).join(", ").slice(0, 200) || null,
      year: d.first_publish_year ?? null,
      coverId: edition?.cover_i ?? d.cover_i ?? null,
      pages: edition?.number_of_pages ?? d.number_of_pages_median ?? null,
    };
  });
}

/** A cover's picture. Null when there is none, or what came isn't one. */
export async function fetchCover(id: number, size: "M" | "L"): Promise<Buffer | null> {
  const res = await ask(`${COVERS()}/b/id/${id}-${size}.jpg?default=false`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Open Library answered ${res.status} for a cover`);
  if (Number(res.headers.get("content-length")) > MAX_PICTURE_BYTES) return null;
  const picture = Buffer.from(await res.arrayBuffer());
  return picture.length <= MAX_PICTURE_BYTES && pictureType(picture) ? picture : null;
}
