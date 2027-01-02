import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq, inArray, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { profiles } from "@/lib/db/schema";
import { addDays, dayIn } from "@/lib/days";
import { aboutStudy, getMindWeek, getStudyTime } from "@/modules/mind";
import { aboutPoints, aboutSkills } from "./about";
import { homeSettings, skillCheckins, statSnapshots } from "./db/schema";
import { sendReminders } from "./lib/push";
import { countHours } from "./lib/sync";
import * as store from "./store";

const [ADA, BOB] = [randomUUID(), randomUUID()];
const TODAY = dayIn("Asia/Singapore");
const none = { activities: [], tagIds: [] };
const found = (id: string, ...days: [string, number][]) => new Map([[id, new Map(days)]]);
const minutes = async (user: string, id: string) => (await store.listSkills(user)).find((s) => s.id === id)?.minutes;

beforeAll(async () => {
  await db.insert(profiles).values([{ id: ADA }, { id: BOB }]);
});
afterAll(async () => {
  await db.delete(profiles).where(inArray(profiles.id, [ADA, BOB]));
});

describe("skills and hours", () => {
  let run: string;
  let guitar: string;

  it("adds skills once per name", async () => {
    run = await store.saveSkill(ADA, null, { name: "Running", sources: { activities: ["running"], tagIds: [] } }, []);
    guitar = await store.saveSkill(ADA, null, { name: "Guitar", sources: none }, []);
    await expect(store.saveSkill(ADA, null, { name: "running", sources: none }, [])).rejects.toThrow("already track");
    await expect(store.saveSkill(ADA, null, { name: "X", sources: { activities: [], tagIds: [randomUUID()] } }, [])).rejects.toThrow("tag");
    expect((await store.listSkills(ADA)).map((s) => s.name)).toEqual(["Running", "Guitar"]);
  });

  it("follows what is detected until someone corrects it", async () => {
    const from = addDays(TODAY, -7);
    await store.storeDetected(ADA, from, TODAY, found(run, [TODAY, 45], [addDays(TODAY, -1), 30]));
    expect(await minutes(ADA, run)).toBe(75);
    // Yesterday's run was deleted on the watch.
    await store.storeDetected(ADA, from, TODAY, found(run, [TODAY, 50]));
    expect(await minutes(ADA, run)).toBe(50);

    await store.confirmDay(ADA, TODAY, TODAY, new Map([[guitar, 60]]));
    expect(await store.isConfirmed(ADA, TODAY)).toBe(true);
    // Confirmed but not corrected: a later run still counts.
    await store.storeDetected(ADA, from, TODAY, found(run, [TODAY, 80]));
    expect(await minutes(ADA, run)).toBe(80);

    await store.confirmDay(ADA, TODAY, TODAY, new Map([[run, 20]]));
    await store.storeDetected(ADA, from, TODAY, found(run, [TODAY, 90]));
    await store.storeDetected(ADA, from, TODAY, found(run));
    expect(await minutes(ADA, run)).toBe(20);
    await store.storeDetected(ADA, from, TODAY, found(run, [TODAY, 90]));
    // Back to the detected number: detection carries on.
    await store.confirmDay(ADA, TODAY, TODAY, new Map([[run, 90]]));
    await store.storeDetected(ADA, from, TODAY, found(run, [TODAY, 95]));
    expect(await minutes(ADA, run)).toBe(95);
    expect(await minutes(ADA, guitar)).toBe(60);
  });

  it("knows each skill's recent hours and its first and last day", async () => {
    const all = await store.practiceSince(ADA, "2000-01-01");
    expect(all.get(guitar)).toMatchObject({ minutes: 60 });
    // Hours from before the window don't count, but the days are still known.
    const later = await store.practiceSince(ADA, addDays(TODAY, 1));
    expect(later.get(guitar)).toEqual({ ...all.get(guitar)!, minutes: 0 });
    expect(await store.practiceSince(BOB, "2000-01-01")).toEqual(new Map());
  });

  it("only changes the last week, and never the future", async () => {
    await store.confirmDay(ADA, addDays(TODAY, -7), TODAY, new Map());
    await expect(store.confirmDay(ADA, addDays(TODAY, -8), TODAY, new Map())).rejects.toThrow("last 7 days");
    await expect(store.confirmDay(ADA, addDays(TODAY, 1), TODAY, new Map())).rejects.toThrow("last 7 days");
  });

  it("celebrates each level once, even after a correction down and up", async () => {
    await store.recordLevels(ADA, TODAY);
    expect((await store.unseenLevels(ADA)).map((l) => [l.name, l.level])).toEqual(expect.arrayContaining([["Running", 1], ["Guitar", 1]]));
    await store.markLevelsSeen(ADA);
    await store.confirmDay(ADA, TODAY, TODAY, new Map([[guitar, 30]]));
    await store.recordLevels(ADA, TODAY);
    await store.confirmDay(ADA, TODAY, TODAY, new Map([[guitar, 60]]));
    await store.recordLevels(ADA, TODAY);
    expect(await store.unseenLevels(ADA)).toEqual([]);
    await store.confirmDay(ADA, TODAY, TODAY, new Map([[guitar, 240]]));
    await store.recordLevels(ADA, TODAY);
    expect((await store.unseenLevels(ADA)).map((l) => l.level)).toEqual([2]);
  });

  it("keeps a stopped skill's hours for when it comes back", async () => {
    await store.archiveSkill(ADA, guitar);
    expect((await store.listSkills(ADA)).map((s) => s.name)).toEqual(["Running"]);
    expect(await store.saveSkill(ADA, null, { name: "guitar", sources: none }, [])).toBe(guitar);
    expect(await minutes(ADA, guitar)).toBe(240);
  });

  it("leaves a stopped skill out of the totals, and brings it back as it was", async () => {
    const total = async () => store.practiceTotal(ADA, TODAY, TODAY, await store.listSkills(ADA));
    const before = await total();
    await store.archiveSkill(ADA, guitar);
    expect(await total()).toBe(before - 240);
    expect((await store.minutesByWeek(ADA, TODAY, 1))[0]).toBeLessThan(before);
    expect(await store.listStopped(ADA)).toEqual([{ id: guitar, name: "guitar", minutes: 240 }]);
    expect(await store.listStopped(BOB)).toEqual([]);
    await expect(store.resumeSkill(BOB, guitar)).rejects.toThrow("no longer exists");
    await store.resumeSkill(ADA, guitar);
    expect(await total()).toBe(before);
    expect(await store.listStopped(ADA)).toEqual([]);
  });

  it("keeps two people apart", async () => {
    expect(await store.listSkills(BOB)).toEqual([]);
    expect(await store.unseenLevels(BOB)).toEqual([]);
    expect(await store.skillDays(BOB, run, "2000-01-01")).toEqual([]);
    expect(await store.skillLevels(BOB, run)).toEqual([]);
    await expect(store.saveSkill(BOB, run, { name: "Mine", sources: none }, [])).rejects.toThrow("no longer exists");
    await store.archiveSkill(BOB, run);
    await store.saveSkill(BOB, null, { name: "Chess", sources: none }, []);
    await expect(store.confirmDay(BOB, TODAY, TODAY, new Map([[run, 5]]))).rejects.toThrow("no longer tracked");
    // The database refuses it too, whatever the code does.
    await expect(db.insert(skillCheckins).values({ userId: BOB, skillId: run, day: "2020-01-01", minutes: 5 })).rejects.toThrow();
    expect((await store.listSkills(ADA)).map((s) => s.name)).toEqual(["Running", "guitar"]);
  });
});

describe("time in Mind", () => {
  it("counts reading, cards and quizzes by tag, once per item, on the person's own day", async () => {
    const [tag, other, item, article] = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
    const x = (q: ReturnType<typeof sql>) => db.execute(q);
    await x(sql`insert into tags (id, user_id, name, slug) values (${tag}, ${BOB}, 'Chess', 'chess'), (${other}, ${BOB}, 'Go', 'go')`);
    const [feed] = await x(sql`insert into feeds (user_id, title, url) values (${BOB}, 'F', 'https://example.com/f') returning id`);
    await x(sql`insert into articles (id, user_id, feed_id, guid, title, url) values (${article}, ${BOB}, ${feed.id}, 'g', 'A', 'https://example.com/a')`);
    await x(sql`insert into directory_items (id, user_id, kind, title, article_id) values (${item}, ${BOB}, 'saved_article', 'A', ${article})`);
    // Both tags on the item; the article it was saved from has none.
    await x(sql`insert into item_tags (tag_id, item_kind, item_id, user_id) values (${tag}, 'directory_item', ${item}, ${BOB}), (${other}, 'directory_item', ${item}, ${BOB})`);
    await x(sql`insert into reading_sessions (user_id, item_kind, item_id, day, active_seconds, title) values (${BOB}, 'article', ${article}, '2026-12-21', 600, 'A')`);
    // 17:00 UTC on the 20th is already the 21st in Singapore.
    await x(sql`insert into flashcard_reviews (user_id, item_id, rating, duration_seconds, reviewed_at) values (${BOB}, ${item}, 3, 120, '2026-12-20T17:00:00Z')`);
    const [quiz] = await x(sql`insert into quizzes (user_id, title, item_ids) values (${BOB}, 'Q', ${JSON.stringify([item])}::jsonb) returning id`);
    await x(sql`insert into quiz_attempts (user_id, quiz_id, score, total, duration_seconds, completed_at) values (${BOB}, ${quiz.id}, 1, 1, 180, '2026-12-21T02:00:00Z')`);

    const range = { from: "2026-12-21", to: "2026-12-22", timezone: "Asia/Singapore" };
    const time = await getStudyTime(BOB, range);
    expect(time.map((t) => [t.day, t.seconds]).sort()).toEqual([["2026-12-21", 120], ["2026-12-21", 180], ["2026-12-21", 600]]);
    for (const t of time) expect(t.tagIds.sort()).toEqual([tag, other].sort());
    expect(await getStudyTime(ADA, range)).toEqual([]);
    expect(await getMindWeek(BOB, "2026-12-21", "Asia/Singapore")).toEqual({ readingMinutes: 10, cardsReviewed: 1 });
    expect(await getMindWeek(BOB, "2026-12-20", "Asia/Singapore")).toEqual({ readingMinutes: 0, cardsReviewed: 0 });

    // End to end: today's reading reaches the linked skill.
    await x(sql`insert into reading_sessions (user_id, item_kind, item_id, day, active_seconds, title) values (${BOB}, 'directory_item', ${item}, ${TODAY}, 1500, 'A') on conflict do nothing`);
    const go = await store.saveSkill(BOB, null, { name: "Go", sources: { activities: [], tagIds: [other] } }, [tag, other]);
    await countHours(BOB);
    expect(await minutes(BOB, go)).toBeGreaterThanOrEqual(25);
  });
});

describe("stats and reminders", () => {
  it("keeps a day's numbers when a later run has none", async () => {
    await store.saveSnapshot(ADA, TODAY, { strength: 50, stamina: 60, knowledge: 10 });
    await store.saveSnapshot(ADA, TODAY, { strength: null, stamina: null, knowledge: 12 });
    expect(await store.snapshotAt(ADA, TODAY)).toMatchObject({ strength: 50, stamina: 60, knowledge: 12 });
    expect(await store.snapshotAt(ADA, addDays(TODAY, -1))).toBeNull();
    expect(await store.snapshotAt(BOB, TODAY)).toBeNull();
  });

  it("never compares a number from before the middle adult had 50, and replaces it the same night", async () => {
    await db.insert(statSnapshots).values([{ userId: BOB, day: TODAY, strength: 39, stamina: 63, knowledge: 26 }, { userId: BOB, day: addDays(TODAY, -20), strength: 30, stamina: 50, knowledge: 20 }]);
    expect(await store.snapshotAt(BOB, TODAY)).toBeNull();
    expect(await store.firstSnapshot(BOB, addDays(TODAY, -30), TODAY)).toBeNull();
    expect(await store.knowledgeSince(BOB, addDays(TODAY, -30))).toEqual([]);
    await store.saveSnapshot(BOB, TODAY, { strength: null, stamina: 48, knowledge: 59 });
    expect(await store.snapshotAt(BOB, TODAY)).toMatchObject({ strength: null, stamina: 48, knowledge: 59 });
    expect(await store.knowledgeSince(BOB, addDays(TODAY, -30))).toEqual([{ date: TODAY, value: 59 }]);
    await db.delete(statSnapshots).where(eq(statSnapshots.userId, BOB));
  });

  it("reminds once, only on an unconfirmed day, and retries when nothing got through", async () => {
    process.env.VAPID_PUBLIC_KEY = "p";
    process.env.VAPID_PRIVATE_KEY = "k";
    process.env.VAPID_SUBJECT = "https://example.com";
    const sent: string[] = [];
    const send = (works: boolean) => async (user: string) => {
      if (user === ADA || user === BOB) sent.push(user === ADA ? "ada" : "bob");
      return works ? 1 : 0;
    };
    // Tomorrow at 21:05 in Singapore: nobody has confirmed that day.
    const evening = new Date(`${addDays(TODAY, 1)}T13:05:00Z`);
    await store.saveSettings(ADA, { reminderMinutes: 21 * 60 });
    await sendReminders(evening, send(false));
    await sendReminders(evening, send(true));
    await sendReminders(evening, send(true));
    expect(sent).toEqual(["ada", "ada"]);

    await db.update(homeSettings).set({ lastRemindedOn: null }).where(eq(homeSettings.userId, ADA));
    await store.confirmDay(ADA, addDays(TODAY, 1), addDays(TODAY, 1), new Map());
    await sendReminders(evening, send(true));
    expect(sent).toHaveLength(2);
  });
});

describe("hours that count as study", () => {
  it("are those of reading skills, tracked or not, and only this person's", async () => {
    const [EVE, SAM] = [randomUUID(), randomUUID()];
    await db.insert(profiles).values([{ id: EVE }, { id: SAM }]);
    try {
      expect((await store.studyByDay(EVE)).size).toBe(0);
      const add = (user: string, name: string, activities: string[] = []) => store.saveSkill(user, null, { name, sources: { activities, tagIds: [] } }, []);
      const [reading, books, cello, run] = [await add(EVE, "Reading"), await add(EVE, "Old books"), await add(EVE, "Cello"), await add(EVE, "Book club run", ["running"])];
      await store.addPractice(EVE, reading, TODAY, TODAY, 90);
      await store.addPractice(EVE, books, TODAY, TODAY, 30);
      for (const other of [cello, run]) await store.addPractice(EVE, other, addDays(TODAY, -1), TODAY, 60);
      await store.addPractice(SAM, await add(SAM, "Reading"), TODAY, TODAY, 45);
      await store.archiveSkill(EVE, books);
      expect([...(await store.studyByDay(EVE))]).toEqual([[TODAY, 120]]);
      expect((await store.getDay(EVE, TODAY)).rows.map((r) => [r.name, r.feeds])).toEqual([["Reading", "knowledge"], ["Cello", null], ["Book club run", "stamina"]]);
    } finally {
      await db.delete(profiles).where(inArray(profiles.id, [EVE, SAM]));
    }
  });
});

describe("what Ask reads", () => {
  it("says each skill's level, hours and pace, and only this person's", async () => {
    const EVE = randomUUID();
    await db.insert(profiles).values({ id: EVE });
    try {
      expect((await aboutSkills(EVE))[0].lines[0]).toMatch(/^No skills set up yet/);
      const id = await store.saveSkill(EVE, null, { name: "Cello", sources: none }, []);
      await store.storeDetected(EVE, addDays(TODAY, -9), TODAY, found(id, [addDays(TODAY, -8), 180], [addDays(TODAY, -2), 90]));
      const [skills] = await aboutSkills(EVE);
      expect(skills.lines).toHaveLength(1);
      expect(skills.lines[0]).toMatch(/^- Cello: level 2 \(Novice\), 4h 30m in total; last 7 days 1h 30m, the 7 before 3h; last practised .*\(2 days ago\); 4h 30m to level 3, about \d+ days/);
      expect((await aboutSkills(ADA)).flatMap((s) => s.lines).join()).not.toContain("Cello");
      const study = (await aboutStudy(EVE)).flatMap((s) => s.lines).join("\n");
      // No number, and no word of one, until it's known who to compare with.
      expect(await aboutPoints(EVE, ["knowledge"])).toEqual([]);
      await store.saveSettings(EVE, { birthYear: 1990, sex: "female" });
      expect((await aboutPoints(EVE, ["knowledge"]))[0].lines).toEqual(["- Knowledge: no number yet. Needs a day of reading or flashcards"]);
      await db.execute(sql`insert into app.reading_sessions (user_id, item_kind, item_id, day, active_seconds, title) values (${EVE}, 'article', ${randomUUID()}, ${TODAY}, 2400, 'A page')`);
      expect((await aboutPoints(EVE, ["knowledge"]))[0].lines[0]).toMatch(/^- Knowledge \(.*\): [1-9]\d of 100; top \d+% of adults, estimated/);
      expect(study).toContain("Last 7 days: 0 minutes read, 0 flashcards reviewed");
    } finally {
      await db.delete(profiles).where(eq(profiles.id, EVE));
    }
  });
});
