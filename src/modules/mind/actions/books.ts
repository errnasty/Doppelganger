"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { isDay } from "@/lib/days";
import { MAX_PICTURE_BYTES, pictureType } from "@/lib/feedback/picture";
import { type Result, runAction } from "@/lib/problems/action";
import { todayFor } from "@/lib/profile/timezone";
import { checkRateLimit } from "@/lib/rate-limit";
import { type Found, findBooks } from "@/modules/mind/lib/books/find";
import * as store from "@/modules/mind/lib/books/store";

const run = <T,>(doing: string, work: (userId: string) => Promise<T>): Promise<Result<T>> =>
  runAction({ place: "Books", doing, known: (err) => (err instanceof store.BookError ? err.message : null) }, async (userId) => {
    const data = await work(userId);
    revalidatePath("/books", "layout");
    revalidatePath("/home", "layout");
    return data;
  });

const id = z.string().uuid("That book is no longer here.");
const day = z.string().refine(isDay, "That isn’t a day.");
const details = z.object({
  title: z.string().trim().min(1, "Give the book a title.").max(300, "That title is too long."),
  author: z.string().trim().max(200, "That author is too long.").transform((a) => a || null),
  status: z.enum(["reading", "finished", "want"]),
  unit: z.enum(["pages", "chapters"]),
  total: z.number().int().min(1).max(100_000).nullable(),
  position: z.number().int().min(0).max(100_000),
  startedOn: day.nullable(),
  finishedOn: day.nullable(),
});
export type BookInput = z.input<typeof details>;
const source = z.object({ key: z.string().min(1).max(100), coverId: z.number().int().positive().nullable() }).nullable();

const notAhead = async (userId: string, d: z.output<typeof details>) => {
  const today = await todayFor(userId);
  if ([d.startedOn, d.finishedOn].some((x) => x && x > today)) throw new store.BookError("That day is still to come.");
  return d;
};

export async function searchBooks(query: string): Promise<Result<Found[]>> {
  return runAction({ place: "Books", doing: "search for books", known: (err) => (err instanceof store.BookError ? err.message : null) }, async (userId) => {
    const q = z.string().trim().min(2, "Write at least two letters.").max(200, "That’s too long to search for.").parse(query);
    if (!(await checkRateLimit(userId, "books:search", 40, 60)).allowed) throw new store.BookError("That’s a lot of searches. Try again in a minute.");
    return findBooks(q);
  });
}

export async function addBook(input: BookInput, from: z.input<typeof source>): Promise<Result<string>> {
  return run("add the book", async (userId) => store.addBook(userId, await notAhead(userId, details.parse(input)), source.parse(from)));
}

export async function saveBook(bookId: string, input: BookInput): Promise<Result> {
  return run("save the book", async (userId) => {
    await store.saveBook(userId, id.parse(bookId), await notAhead(userId, details.parse(input)));
    return null;
  });
}

export async function saveBookNote(bookId: string, note: string): Promise<Result> {
  return run("save the note", async (userId) => {
    await store.saveNote(userId, id.parse(bookId), z.string().max(20_000, "That note is too long.").parse(note));
    return null;
  });
}

export async function finishBook(bookId: string): Promise<Result> {
  return run("finish the book", async (userId) => {
    await store.finishBook(userId, id.parse(bookId), await todayFor(userId));
    return null;
  });
}

export async function removeBook(bookId: string): Promise<Result> {
  return run("remove the book", async (userId) => {
    await store.removeBook(userId, id.parse(bookId));
    return null;
  });
}

const reading = z.object({
  to: z.number({ error: "Say where you got to." }).int().min(0).max(100_000),
  minutes: z.number({ error: "Say how many minutes you read." }).int().min(1, "Say how many minutes you read.").max(1_440, "A day has 1,440 minutes."),
  day,
});

export async function logReading(bookId: string, input: z.input<typeof reading>): Promise<Result> {
  return run("save your reading", async (userId) => {
    const read = reading.parse(input);
    if (read.day > (await todayFor(userId))) throw new store.BookError("That day is still to come.");
    await store.logReading(userId, id.parse(bookId), read);
    return null;
  });
}

export async function removeReading(bookId: string, on: string): Promise<Result> {
  return run("remove that reading", async (userId) => {
    await store.removeReading(userId, id.parse(bookId), day.parse(on));
    return null;
  });
}

export async function saveBookCover(bookId: string, form: FormData): Promise<Result> {
  return run("save the cover", async (userId) => {
    const file = form.get("cover");
    if (!(file instanceof Blob)) throw new store.BookError("Choose a picture.");
    if (file.size > MAX_PICTURE_BYTES) throw new store.BookError("That picture is too large.");
    const image = Buffer.from(await file.arrayBuffer());
    if (!pictureType(image)) throw new store.BookError("That file isn’t a picture.");
    await store.saveCover(userId, id.parse(bookId), image);
    return null;
  });
}
