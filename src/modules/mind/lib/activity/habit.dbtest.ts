import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { profiles } from "@/lib/db/schema";
import { addDays, dayIn } from "@/lib/days";
import { directoryFlashcards, flashcardReviews, readingSessions } from "@/modules/mind/db/schema";
import { getStudyHabit } from "./habit";
import { getKnowledge } from "./knowledge";

const [ADA, BOB] = [randomUUID(), randomUUID()];
const ZONE = "Asia/Singapore";
const TODAY = dayIn(ZONE);
const month = { from: addDays(TODAY, -27), to: TODAY, timezone: ZONE };

beforeAll(async () => {
  await db.insert(profiles).values([{ id: ADA }, { id: BOB }]);
});
afterAll(async () => {
  await db.delete(profiles).where(inArray(profiles.id, [ADA, BOB]));
});

describe("study habit", () => {
  it("knows nothing about someone who hasn't read", async () => {
    expect(await getStudyHabit(ADA, month)).toEqual({ days: 0, minutes: null, cards: null });
  });

  it("counts days with reading or cards, where the person is", async () => {
    const read = (day: string, activeSeconds: number) => ({ userId: ADA, day, itemKind: "article" as const, itemId: randomUUID(), title: "A page", activeSeconds });
    await db.insert(readingSessions).values([
      read(TODAY, 600),
      read(TODAY, 600),
      read(addDays(TODAY, -3), 1200),
      // Opened and closed, and before the four weeks.
      read(addDays(TODAY, -5), 20),
      read(addDays(TODAY, -28), 3000),
    ]);
    const card = (days: number) => ({ userId: ADA, question: "?", answer: "!", dueDate: new Date(Date.now() + days * 86_400_000) });
    const [first] = await db.insert(directoryFlashcards).values([card(3), card(0), card(-0.5), card(-4)]).returning();
    // Half past midnight in Singapore is still the day before in UTC.
    await db.insert(flashcardReviews).values({ userId: ADA, cardId: first.id, rating: 3, durationSeconds: 1200, reviewedAt: new Date(`${addDays(TODAY, -8)}T00:30:00+08:00`) });
    await db.insert(flashcardReviews).values({ userId: ADA, cardId: first.id, rating: 3, durationSeconds: 1200, reviewedAt: new Date(`${addDays(TODAY, -8)}T23:30:00+08:00`) });
    // Three days in four weeks: 20, 20 and 40 minutes.
    expect(await getStudyHabit(ADA, month)).toEqual({ days: 0.8, minutes: 27, cards: 0.75 });
    expect(await getStudyHabit(BOB, month)).toEqual({ days: 0, minutes: null, cards: null });
  });

  it("counts hours logged on a skill, and the same day only once", async () => {
    // Two hours today hold the twenty minutes the app saw; three days ago the app saw more.
    const logged = new Map([[TODAY, 120], [addDays(TODAY, -3), 10], [addDays(TODAY, -1), 60]]);
    expect(await getStudyHabit(ADA, { ...month, logged })).toEqual({ days: 1, minutes: 60, cards: 0.75 });
    // Bob began yesterday: measured over two weeks, not four.
    expect(await getStudyHabit(BOB, { ...month, logged: new Map([[TODAY, 30], [addDays(TODAY, -1), 30]]) })).toEqual({ days: 1, minutes: 30, cards: null });
    // Having stopped is a low figure, not a missing one.
    expect(await getStudyHabit(BOB, { ...month, logged: new Map([[addDays(TODAY, -60), 30]]) })).toEqual({ days: 0, minutes: 0, cards: null });
    expect((await getKnowledge(BOB)).value).toBeNull();
    expect((await getKnowledge(BOB, { logged: new Map([[TODAY, 480], [addDays(TODAY, -1), 480]]) })).value).toBe(4);
  });
});
