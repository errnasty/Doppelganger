import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { profiles } from "@/lib/db/schema";
import { masterySkills as skills, skillCheckins } from "@/modules/home/db/schema";
import { appendMessage, loadThread, settleOffer } from "@/modules/mind/actions/ask-threads";
import { askMemory, askThreads, directoryItems, directoryTasks } from "@/modules/mind/db/schema";
import type { AnswerChart } from "@/modules/mind/lib/ai/ask/charts";
import type { Offer } from "@/modules/mind/lib/ai/ask/offers";
import { createSink } from "@/modules/mind/lib/ai/ask/sink";
import { addMemory, getMemory, MAX_FACTS } from "@/modules/mind/lib/ai/memory";
import { POST } from "./apply/route";
import { askTools } from "./tools";

const [ADA, BOB, NOTE, THEIRS, SKILL] = Array.from({ length: 5 }, () => randomUUID());
const who = vi.hoisted(() => ({ id: "" }));
vi.mock("@/lib/auth", () => ({ requireUser: async () => ({ user: { id: who.id } }), getApiUser: async () => ({ user: { id: who.id } }) }));
vi.mock("next/cache", () => ({ revalidatePath: () => {}, revalidateTag: () => {} }));
vi.mock("@/modules/mind/lib/embeddings", async (original) => ({ ...(await original<object>()), getEmbeddingsProvider: () => ({ embed: async () => [] }) }));
vi.mock("@/lib/profile/timezone", () => ({ todayFor: async () => "2026-12-28", getTimezone: async () => "Asia/Singapore" }));

beforeAll(async () => {
  await db.insert(profiles).values([{ id: ADA }, { id: BOB }]);
  await db.insert(directoryItems).values([
    { id: NOTE, userId: ADA, kind: "user_note", title: "Tides", content: "They rise." },
    { id: THEIRS, userId: BOB, kind: "user_note", title: "Private", content: "Mine." },
  ]);
  await db.insert(skills).values({ id: SKILL, userId: ADA, name: "Piano" });
});
beforeEach(() => {
  who.id = ADA;
});
afterAll(async () => {
  await db.delete(profiles).where(inArray(profiles.id, [ADA, BOB]));
});

function setUp(question: string, areas: Parameters<typeof askTools>[0]["areas"] = []) {
  const [offers, charts]: [Offer[], AnswerChart[]] = [[], []];
  const sink = createSink();
  const tools = askTools({
    userId: ADA,
    today: "2026-12-28",
    question,
    said: question,
    known: () => "",
    areas,
    sink,
    onSources: () => {},
    onOffer: (o) => offers.push(o),
    onChart: (c) => charts.push(c),
    onAreas: () => {},
  });
  const use = (name: string, input: unknown) => tools[name].execute!(input as never, { toolCallId: "t", messages: [], context: undefined } as never) as Promise<string>;
  return { tools, sink, offers, charts, use };
}
const apply = async (offer: Offer, messageId: string = randomUUID()) =>
  (await POST(new Request("http://app/api/ask/apply", { method: "POST", body: JSON.stringify({ messageId, offer }) }))).json() as Promise<{ ok: boolean; error?: string; href?: string }>;
const notes = (title: string) => db.select().from(directoryItems).where(and(eq(directoryItems.userId, ADA), eq(directoryItems.title, title)));

it("only offers: nothing is saved until the card is tapped, and once however often it is", async () => {
  const { use, offers } = setUp("Add a task to stretch tonight");
  await use("offer_task", { text: "Stretch", due: "2026-12-28" });
  expect(offers).toMatchObject([{ action: "task", text: "Stretch" }]);
  expect(await notes("Tasks")).toHaveLength(0);

  // Kept with its answer, as Ask does.
  const [thread] = await db.insert(askThreads).values({ userId: ADA }).returning();
  const messageId = randomUUID();
  await appendMessage({ id: messageId, threadId: thread.id, role: "assistant", content: "Ready.", offers });
  const first = await apply(offers[0], messageId);
  expect(first).toMatchObject({ ok: true, href: expect.stringMatching(/^\/directory\?item=/) });
  expect(await apply(offers[0], messageId)).toEqual(first);

  const [tasks] = await notes("Tasks");
  expect(tasks.content).toBe("- [ ] Stretch (due: 2026-12-28)");
  expect(await db.select().from(directoryTasks).where(eq(directoryTasks.itemId, tasks.id))).toHaveLength(1);
  expect((await loadThread(thread.id))?.messages[0].offers).toEqual([{ ...offers[0], settled: "done", href: first.href }]);

  // The next one joins the same note.
  await use("offer_task", { text: "Run" });
  await apply(offers[1]);
  expect((await notes("Tasks"))[0].content).toBe("- [ ] Stretch (due: 2026-12-28)\n- [ ] Run");
});

it("keeps a no with the answer, and only for whoever's it is", async () => {
  const [thread] = await db.insert(askThreads).values({ userId: ADA }).returning();
  const messageId = randomUUID();
  const offer: Offer = { id: randomUUID(), action: "folder", name: "Sea" };
  await appendMessage({ id: messageId, threadId: thread.id, role: "assistant", content: "Ready.", offers: [offer, { ...offer, id: randomUUID() }] });
  who.id = BOB;
  await settleOffer({ messageId, offerId: offer.id, settled: "declined" });
  who.id = ADA;
  expect((await loadThread(thread.id))?.messages[0].offers.map((o) => o.settled)).toEqual([undefined, undefined]);
  await settleOffer({ messageId, offerId: offer.id, settled: "declined" });
  expect((await loadThread(thread.id))?.messages[0].offers.map((o) => o.settled)).toEqual(["declined", undefined]);
});

it("can't touch what belongs to someone else, whatever the card says", async () => {
  const theirs = { itemId: THEIRS, itemTitle: "Private" };
  expect(await apply({ id: randomUUID(), action: "append", text: "Hello", ...theirs })).toMatchObject({ ok: false });
  expect(await apply({ id: randomUUID(), action: "task", text: "Hello", due: null, ...theirs })).toMatchObject({ ok: false });
  expect(await apply({ id: randomUUID(), action: "move", folderId: null, folder: "Unsorted", ...theirs })).toMatchObject({ ok: false });
  await apply({ id: randomUUID(), action: "delete", ...theirs });
  const [bobs] = await db.select().from(directoryItems).where(eq(directoryItems.id, THEIRS));
  expect(bobs.content).toBe("Mine.");
});

it("offers changes only to items it was shown, and tidying only when the library is the subject", async () => {
  const { use, sink, offers, tools } = setUp("Move my tides note to Sea");
  expect(await use("offer_addition", { source: 7, text: "More" })).toMatch(/isn't one/);
  const n = sink.item({ itemId: NOTE, title: "Tides", kind: "user_note", score: 1, text: "They rise." });
  await use("offer_addition", { source: n, text: "They fall." });
  expect(offers).toMatchObject([{ action: "append", itemId: NOTE, itemTitle: "Tides" }]);
  await apply(offers[0]);
  expect((await notes("Tides"))[0].content).toBe("They rise.\n\nThey fall.");
  expect(await use("offer_move", { source: n, folder: "Sea" })).toMatch(/no folder called that/);
  expect(tools).toHaveProperty("offer_delete");
  expect(setUp("How did I sleep?").tools).not.toHaveProperty("offer_delete");
});

it("remembers and forgets with a tap, up to a point", async () => {
  const { use, offers } = setUp("Remember that I train in the morning");
  await use("offer_remember", { fact: "Trains in the morning." });
  expect(await getMemory(ADA)).toEqual([]);
  await apply(offers[0]);
  expect(await getMemory(ADA)).toMatchObject([{ fact: "Trains in the morning." }]);
  await use("offer_forget", { fact: "trains in the morning." });
  await apply(offers[1]);
  expect(await getMemory(ADA)).toEqual([]);
  expect(await use("offer_forget", { fact: "Likes tea" })).toMatch(/nothing to forget/);

  await db.insert(askMemory).values(Array.from({ length: MAX_FACTS }, (_, i) => ({ userId: ADA, fact: `Fact ${i}` })));
  expect(await addMemory(ADA, "One more")).toMatchObject({ ok: false, error: expect.stringContaining("Delete one") });
  expect(await addMemory(ADA, "FACT 3")).toMatchObject({ ok: true });
});

it("logs practice on top of the day's, and draws it by week", async () => {
  const { use, offers, charts } = setUp("I played piano for 30 minutes");
  expect(await use("offer_practice", { skill: "Violin", minutes: 30 })).toContain("Piano");
  expect(await use("offer_practice", { skill: "piano", minutes: 30, day: "2026-11-01" })).toMatch(/last 7 days/);
  await use("offer_practice", { skill: "piano", minutes: 30 });
  await apply(offers[0]);
  await apply({ ...offers[0], id: randomUUID() });
  const [day] = await db.select().from(skillCheckins).where(eq(skillCheckins.skillId, SKILL));
  expect(day).toMatchObject({ day: "2026-12-28", minutes: 60, corrected: true });

  expect(await use("show_chart", { chart: "practice", of: "Piano" })).toMatch(/isn't enough/);
  await db.insert(skillCheckins).values({ userId: ADA, skillId: SKILL, day: "2026-12-10", minutes: 45 });
  await use("show_chart", { chart: "practice", of: "Piano" });
  expect(charts).toMatchObject([{ title: "Piano by week", area: "skills", bars: true }]);
  expect(charts[0].points.map((p) => p.value)).toEqual([0, 0, 0, 0, 0, 45, 0, 60]);
  expect(charts[0].points.at(-1)).toMatchObject({ name: "Last 7 days", label: "1h" });
});

it("draws nothing about money, and can't ask to read it, unless the question is about money", async () => {
  const { use, tools, charts } = setUp("How did I sleep?", ["body"]);
  expect(await use("show_chart", { chart: "spending" })).toMatch(/isn't about money/);
  expect(charts).toEqual([]);
  expect(tools.look_at.description).not.toContain("money");
  expect(await use("look_at", { areas: ["skills"] })).toContain("Piano");
});
