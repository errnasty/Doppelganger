import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { profiles } from "@/lib/db/schema";
import { directoryFlashcards, flashcardReviews } from "@/modules/mind/db/schema";
import { gradeCard } from "./grade";

const [ADA, BOB, CARD] = [randomUUID(), randomUUID(), randomUUID()];
const card = async () => (await db.select().from(directoryFlashcards).where(eq(directoryFlashcards.id, CARD)))[0];
const reviews = () => db.select().from(flashcardReviews).where(eq(flashcardReviews.cardId, CARD));

beforeAll(async () => {
  await db.insert(profiles).values([{ id: ADA }, { id: BOB }]);
  await db.insert(directoryFlashcards).values({ id: CARD, userId: ADA, question: "Question", answer: "Answer" });
});
afterAll(async () => {
  await db.delete(profiles).where(eq(profiles.id, ADA));
  await db.delete(profiles).where(eq(profiles.id, BOB));
});

it("counts a review once, however often it is sent", async () => {
  const review = { id: CARD, quality: 4, reviewId: randomUUID() };
  expect(await Promise.all([gradeCard(ADA, review), gradeCard(ADA, review)])).toEqual([true, true]);
  const once = await card();
  expect(await gradeCard(ADA, review)).toBe(true);
  expect(await card()).toEqual(once);
  expect(once.repetitions).toBe(1);
  expect(await reviews()).toHaveLength(1);
});

it("counts two different reviews at once as two", async () => {
  await Promise.all([1, 2].map(() => gradeCard(ADA, { id: CARD, quality: 4 })));
  expect((await card()).repetitions).toBe(3);
  expect(await reviews()).toHaveLength(3);
});

it("leaves someone else's card alone", async () => {
  const before = await card();
  expect(await gradeCard(BOB, { id: CARD, quality: 0 })).toBe(false);
  expect(await card()).toEqual(before);
});
