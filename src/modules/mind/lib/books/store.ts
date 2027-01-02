import "server-only";
import { and, desc, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { isDuplicate } from "@/lib/db/errors";
import { bookCovers, books, readingSessions } from "@/modules/mind/db/schema";
import { isPlausibleDay } from "@/modules/mind/lib/activity/reading-entry";
import { fetchCover } from "./find";

// Every function takes the owner's ID, which callers read from the session.

/** Its message is shown to people. */
export class BookError extends Error {}

export type Status = "reading" | "finished" | "want";
export type Unit = "pages" | "chapters";
export type BookDetails = {
  title: string;
  author: string | null;
  status: Status;
  unit: Unit;
  total: number | null;
  position: number;
  startedOn: string | null;
  finishedOn: string | null;
};

/** What a web novel's chapters come to in books: a light novel volume holds about sixty of them. */
export const CHAPTERS_A_BOOK = 60;

const GONE = "That book is no longer here.";
const mine = (userId: string, id: string) => and(eq(books.id, id), eq(books.userId, userId));

const columns = {
  id: books.id,
  title: books.title,
  author: books.author,
  status: books.status,
  unit: books.unit,
  total: books.total,
  position: books.position,
  startedOn: books.startedOn,
  finishedOn: books.finishedOn,
  /** Changes with the picture, so that a browser asks for the new one. Null without a cover. */
  cover: sql<string | null>`coalesce(extract(epoch from ${bookCovers.updatedAt})::bigint::text, ${books.coverId}::text)`,
};

/** Every book, those touched last first. */
export const listBooks = (userId: string) =>
  db
    .select(columns)
    .from(books)
    .leftJoin(bookCovers, eq(bookCovers.bookId, books.id))
    .where(eq(books.userId, userId))
    .orderBy(desc(books.updatedAt), books.id);
export type Book = Awaited<ReturnType<typeof listBooks>>[number];

export async function getBook(userId: string, id: string) {
  const [[book], days] = await Promise.all([
    db
      .select({ ...columns, note: books.note })
      .from(books)
      .leftJoin(bookCovers, eq(bookCovers.bookId, books.id))
      .where(mine(userId, id)),
    db
      .select({ day: readingSessions.day, seconds: readingSessions.activeSeconds, amount: readingSessions.amount })
      .from(readingSessions)
      .where(and(eq(readingSessions.userId, userId), eq(readingSessions.itemKind, "book"), eq(readingSessions.itemId, id)))
      .orderBy(desc(readingSessions.day)),
  ]);
  return book ? { ...book, days } : null;
}
export type BookPage = NonNullable<Awaited<ReturnType<typeof getBook>>>;

/** Dates and places that can't be true together are put right rather than refused. */
function settled(d: BookDetails): BookDetails {
  if (d.unit === "pages" && d.total !== null && d.position > d.total) throw new BookError(`It has ${d.total} pages.`);
  if (d.status === "finished" && d.startedOn && d.finishedOn && d.finishedOn < d.startedOn) throw new BookError("It can’t be finished before it was started.");
  return {
    ...d,
    total: d.unit === "chapters" && d.total !== null ? Math.max(d.total, d.position) : d.total,
    position: d.status === "want" ? 0 : d.status === "finished" ? (d.total ?? d.position) : d.position,
    startedOn: d.status === "want" ? null : d.startedOn,
    finishedOn: d.status === "finished" ? d.finishedOn : null,
  };
}

export async function addBook(userId: string, details: BookDetails, source: { key: string; coverId: number | null } | null): Promise<string> {
  try {
    const [{ id }] = await db
      .insert(books)
      .values({ userId, ...settled(details), sourceKey: source?.key, coverId: source?.coverId })
      .returning({ id: books.id });
    return id;
  } catch (err) {
    if (isDuplicate(err)) throw new BookError("That book is already in your library.");
    throw err;
  }
}

export async function saveBook(userId: string, id: string, details: BookDetails) {
  const saved = await db.update(books).set({ ...settled(details), updatedAt: new Date() }).where(mine(userId, id)).returning({ id: books.id });
  if (!saved.length) throw new BookError(GONE);
}

export async function saveNote(userId: string, id: string, note: string) {
  const saved = await db.update(books).set({ note, updatedAt: new Date() }).where(mine(userId, id)).returning({ id: books.id });
  if (!saved.length) throw new BookError(GONE);
}

/** The time spent reading it stays counted: it was read all the same. */
export async function removeBook(userId: string, id: string) {
  await db.delete(books).where(mine(userId, id));
}

export async function finishBook(userId: string, id: string, day: string) {
  const saved = await db
    .update(books)
    .set({ status: "finished", finishedOn: day, position: sql`coalesce(${books.total}, ${books.position})`, updatedAt: new Date() })
    .where(mine(userId, id))
    .returning({ id: books.id });
  if (!saved.length) throw new BookError(GONE);
}

/** Adds time spent in a book and moves the place reached in it. A second time on a day adds to the first. */
export async function logReading(userId: string, id: string, { to, minutes, day }: { to: number; minutes: number; day: string }, now = new Date()) {
  if (!isPlausibleDay(day, now)) throw new BookError("Choose a day in the last month.");
  await db.transaction(async (tx) => {
    // Held until the end, so two reports at once can't both count the same pages.
    const [book] = await tx.select().from(books).where(mine(userId, id)).for("update");
    if (!book) throw new BookError(GONE);
    const one = book.unit === "pages" ? "page" : "chapter";
    if (to < book.position) throw new BookError(`You were already at ${one} ${book.position}.`);
    if (book.unit === "pages" && book.total !== null && to > book.total) throw new BookError(`It has ${book.total} pages.`);
    const done = book.unit === "pages" && to === book.total;
    await tx
      .insert(readingSessions)
      .values({ userId, itemKind: "book", itemId: id, day, activeSeconds: minutes * 60, amount: to - book.position, title: book.title })
      .onConflictDoUpdate({
        target: [readingSessions.userId, readingSessions.day, readingSessions.itemKind, readingSessions.itemId],
        set: {
          activeSeconds: sql`least(86400, ${readingSessions.activeSeconds} + excluded.active_seconds)`,
          amount: sql`coalesce(${readingSessions.amount}, 0) + excluded.amount`,
          title: sql`excluded.title`,
          updatedAt: sql`now()`,
        },
      });
    await tx
      .update(books)
      .set({
        position: to,
        // A web novel goes on: reading past the last chapter it had means there are more.
        total: book.total === null ? null : Math.max(book.total, to),
        status: done ? "finished" : "reading",
        startedOn: book.startedOn ?? day,
        finishedOn: done ? day : null,
        updatedAt: new Date(),
      })
      .where(mine(userId, id));
  });
}

/** Takes a day's reading back, and the place with it. */
export async function removeReading(userId: string, id: string, day: string) {
  await db.transaction(async (tx) => {
    const [book] = await tx.select({ id: books.id }).from(books).where(mine(userId, id)).for("update");
    if (!book) throw new BookError(GONE);
    const [gone] = await tx
      .delete(readingSessions)
      .where(and(eq(readingSessions.userId, userId), eq(readingSessions.itemKind, "book"), eq(readingSessions.itemId, id), eq(readingSessions.day, day)))
      .returning({ amount: readingSessions.amount });
    if (gone?.amount) await tx.update(books).set({ position: sql`greatest(0, ${books.position} - ${gone.amount})`, updatedAt: new Date() }).where(mine(userId, id));
  });
}

/**
 * Books finished between two days. A web novel can run for years, so its
 * chapters count as they are read, never more of them than minutes spent.
 */
export async function booksFinished(userId: string, from: string, to: string): Promise<number> {
  const [row] = await db.execute<{ n: number }>(sql`
    with read as (
      select item_id, least(sum(amount), sum(active_seconds) / 60) as chapters
      from app.reading_sessions
      where user_id = ${userId} and item_kind = 'book' and day between ${from}::date and ${to}::date
      group by item_id
    )
    select coalesce(sum(greatest(
      case when b.status = 'finished' and b.finished_on between ${from}::date and ${to}::date then 1 else 0 end,
      case when b.unit = 'chapters' then floor(coalesce(r.chapters, 0) / ${CHAPTERS_A_BOOK}::numeric) else 0 end
    )), 0)::int as n
    from app.books b left join read r on r.item_id = b.id
    where b.user_id = ${userId}`);
  return row.n;
}

// ── covers ──────────────────────────────────────────────────────────────────

/** A book's cover, fetched and kept the first time it is asked for. */
export async function getCover(userId: string, id: string): Promise<Buffer | null> {
  const [row] = await db
    .select({ coverId: books.coverId, image: bookCovers.image })
    .from(books)
    .leftJoin(bookCovers, eq(bookCovers.bookId, books.id))
    .where(mine(userId, id));
  if (!row || row.image || row.coverId === null) return row?.image ?? null;
  const image = await fetchCover(row.coverId, "L");
  // There is none after all: stop asking for it.
  if (!image) await db.update(books).set({ coverId: null }).where(and(mine(userId, id), eq(books.coverId, row.coverId)));
  // One chosen by hand in the meantime stays.
  else await db.insert(bookCovers).select(db.select({ bookId: books.id, userId: books.userId, image: sql<Buffer>`${image}::bytea`.as("image"), updatedAt: sql<Date>`now()`.as("updated_at") }).from(books).where(mine(userId, id))).onConflictDoNothing();
  return image;
}

export async function saveCover(userId: string, id: string, image: Buffer) {
  await db.transaction(async (tx) => {
    const [book] = await tx.update(books).set({ coverId: null, updatedAt: new Date() }).where(mine(userId, id)).returning({ id: books.id });
    if (!book) throw new BookError(GONE);
    await tx
      .insert(bookCovers)
      .values({ bookId: id, userId, image })
      .onConflictDoUpdate({ target: bookCovers.bookId, set: { image, updatedAt: new Date() } });
  });
}
