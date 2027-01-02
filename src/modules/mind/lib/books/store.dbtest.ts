import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { profiles } from "@/lib/db/schema";
import { addDays, dayIn } from "@/lib/days";
import { bookCovers, books, readingSessions } from "@/modules/mind/db/schema";
import { getReadingDays } from "@/modules/mind/lib/activity/week";

const fetchCover = vi.hoisted(() => vi.fn());
vi.mock("./find", () => ({ fetchCover }));
import * as store from "./store";

const [ADA, BOB] = [randomUUID(), randomUUID()];
const TODAY = dayIn("UTC");
const YEAR = addDays(TODAY, -364);
const book = (change: Partial<store.BookDetails> = {}): store.BookDetails => ({ title: "Child of Shadows", author: "Guiltythree", status: "reading", unit: "pages", total: 592, position: 0, startedOn: null, finishedOn: null, ...change });
const finished = (who = ADA) => store.booksFinished(who, YEAR, TODAY);

beforeAll(async () => {
  await db.insert(profiles).values([{ id: ADA }, { id: BOB }]);
});
beforeEach(async () => {
  fetchCover.mockReset();
  await db.delete(books).where(inArray(books.userId, [ADA, BOB]));
  await db.delete(readingSessions).where(inArray(readingSessions.userId, [ADA, BOB]));
});
afterAll(async () => {
  await db.delete(profiles).where(inArray(profiles.id, [ADA, BOB]));
});

describe("reading a book", () => {
  it("adds the time to reading, moves the place and finishes on the last page", async () => {
    const id = await store.addBook(ADA, book(), null);
    await store.logReading(ADA, id, { to: 100, minutes: 90, day: addDays(TODAY, -1) });
    await store.logReading(ADA, id, { to: 130, minutes: 20, day: TODAY });
    await store.logReading(ADA, id, { to: 150, minutes: 10, day: TODAY });
    expect(await store.getBook(ADA, id)).toMatchObject({ position: 150, status: "reading", startedOn: addDays(TODAY, -1), days: [{ day: TODAY, seconds: 1800, amount: 50 }, { seconds: 5400, amount: 100 }] });
    expect(await getReadingDays(ADA, addDays(TODAY, -7), TODAY)).toEqual(new Map([[TODAY, 1800], [addDays(TODAY, -1), 5400]]));
    expect(await finished()).toBe(0);
    await store.logReading(ADA, id, { to: 592, minutes: 400, day: TODAY });
    expect(await store.getBook(ADA, id)).toMatchObject({ status: "finished", finishedOn: TODAY });
    expect(await finished()).toBe(1);
  });

  it("takes a day back with its pages", async () => {
    const id = await store.addBook(ADA, book({ position: 40 }), null);
    await store.logReading(ADA, id, { to: 100, minutes: 60, day: TODAY });
    await store.removeReading(ADA, id, TODAY);
    expect(await store.getBook(ADA, id)).toMatchObject({ position: 40, days: [] });
  });

  it("refuses to go backwards, past the end, or to days out of reach", async () => {
    const id = await store.addBook(ADA, book({ position: 40 }), null);
    const log = (to: number, day = TODAY) => store.logReading(ADA, id, { to, minutes: 5, day });
    await expect(log(39)).rejects.toThrow("already at page 40");
    await expect(log(593)).rejects.toThrow("592 pages");
    await expect(log(50, addDays(TODAY, -60))).rejects.toThrow("last month");
  });

  it("counts two reports at once one after the other", async () => {
    const id = await store.addBook(ADA, book(), null);
    await Promise.all([10, 10, 10, 10].map((to) => store.logReading(ADA, id, { to, minutes: 5, day: TODAY })));
    expect(await store.getBook(ADA, id)).toMatchObject({ position: 10, days: [{ amount: 10, seconds: 1200 }] });
  });
});

describe("a web novel", () => {
  it("goes on past its last chapter, and counts a book for every sixty chapters read here", async () => {
    const id = await store.addBook(ADA, book({ title: "Shadow Slave", unit: "chapters", total: 1800, position: 1795 }), null);
    // Where someone already was isn't counted: it may have been read years ago.
    expect(await finished()).toBe(0);
    await store.logReading(ADA, id, { to: 1855, minutes: 300, day: addDays(TODAY, -2) });
    expect(await store.getBook(ADA, id)).toMatchObject({ position: 1855, total: 1855, status: "reading" });
    expect(await finished()).toBe(1);
    // Hundreds of chapters in five minutes weren't read.
    await store.logReading(ADA, id, { to: 2855, minutes: 5, day: TODAY });
    expect(await finished()).toBe(5);
  });
  it("is one book once finished, however little of it was read here", async () => {
    await store.addBook(ADA, book({ unit: "chapters", total: 200, status: "finished", finishedOn: TODAY }), null);
    expect(await finished()).toBe(1);
  });
});

describe("the library", () => {
  it("counts only what was finished in the last twelve months", async () => {
    await store.addBook(ADA, book({ status: "finished", finishedOn: addDays(TODAY, -400) }), null);
    await store.addBook(ADA, book({ status: "finished", finishedOn: null }), null);
    await store.addBook(ADA, book({ status: "want" }), null);
    await store.addBook(ADA, book({ status: "finished", finishedOn: addDays(TODAY, -300) }), null);
    expect(await finished()).toBe(1);
  });

  it("holds a book found online once", async () => {
    const source = { key: "/books/OL1M", coverId: 15173101 };
    await store.addBook(ADA, book(), source);
    await expect(store.addBook(ADA, book(), source)).rejects.toThrow("already in your library");
    await store.addBook(BOB, book(), source);
  });

  it("keeps the time spent in a book that is removed", async () => {
    const id = await store.addBook(ADA, book(), null);
    await store.logReading(ADA, id, { to: 10, minutes: 30, day: TODAY });
    await store.removeBook(ADA, id);
    expect(await store.listBooks(ADA)).toEqual([]);
    expect((await getReadingDays(ADA, TODAY, TODAY)).get(TODAY)).toBe(1800);
  });
});

describe("covers", () => {
  const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
  it("are fetched once and kept", async () => {
    fetchCover.mockResolvedValue(PNG);
    const id = await store.addBook(ADA, book(), { key: "k", coverId: 7 });
    expect(await store.getCover(ADA, id)).toEqual(PNG);
    expect(await store.getCover(ADA, id)).toEqual(PNG);
    expect(fetchCover).toHaveBeenCalledTimes(1);
  });
  it("aren't asked for again when there is none, but are when the site was down", async () => {
    const id = await store.addBook(ADA, book(), { key: "k", coverId: 7 });
    fetchCover.mockRejectedValueOnce(new Error("down"));
    await expect(store.getCover(ADA, id)).rejects.toThrow("down");
    fetchCover.mockResolvedValue(null);
    expect(await store.getCover(ADA, id)).toBeNull();
    expect(await store.getCover(ADA, id)).toBeNull();
    expect(fetchCover).toHaveBeenCalledTimes(2);
  });
  it("leave one chosen by hand alone", async () => {
    const own = Buffer.from([0xff, 0xd8, 0xff, 9]);
    const id = await store.addBook(ADA, book(), { key: "k", coverId: 7 });
    fetchCover.mockImplementation(async () => (await store.saveCover(ADA, id, own), PNG));
    await store.getCover(ADA, id);
    expect(await store.getCover(ADA, id)).toEqual(own);
  });
});

it("is nobody else's to see or change", async () => {
  const id = await store.addBook(ADA, book(), null);
  await store.saveCover(ADA, id, Buffer.from([0xff, 0xd8, 0xff]));
  await store.logReading(ADA, id, { to: 60, minutes: 60, day: TODAY });
  const before = await store.getBook(ADA, id);
  expect(await store.getBook(BOB, id)).toBeNull();
  expect(await store.listBooks(BOB)).toEqual([]);
  expect(await store.getCover(BOB, id)).toBeNull();
  for (const change of [
    () => store.saveBook(BOB, id, book({ title: "Mine" })),
    () => store.saveNote(BOB, id, "hello"),
    () => store.finishBook(BOB, id, TODAY),
    () => store.logReading(BOB, id, { to: 99, minutes: 9, day: TODAY }),
    () => store.removeReading(BOB, id, TODAY),
    () => store.saveCover(BOB, id, Buffer.from([0xff, 0xd8, 0xff, 1])),
  ])
    await expect(change()).rejects.toThrow("no longer here");
  await store.removeBook(BOB, id);
  expect(await store.getBook(ADA, id)).toEqual(before);
  expect(await db.select({ id: bookCovers.bookId }).from(bookCovers).where(and(eq(bookCovers.bookId, id), eq(bookCovers.userId, ADA)))).toHaveLength(1);
});
