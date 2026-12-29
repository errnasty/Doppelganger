import "server-only";
import { tool, type ToolSet } from "ai";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { AREA_IDS, AREAS, changesFor, mayTidy, type Area } from "@/lib/about/areas";
import { addDays, fullDay, isDay } from "@/lib/days";
import { db } from "@/lib/db";
import { report } from "@/lib/problems/report";
import { listSkills } from "@/modules/home/store";
import { directoryFolders } from "@/modules/mind/db/schema";
import { CHART_IDS, CHARTS, type AnswerChart } from "@/modules/mind/lib/ai/ask/charts";
import type { NewOffer, Offer } from "@/modules/mind/lib/ai/ask/offers";
import type { Sink } from "@/modules/mind/lib/ai/ask/sink";
import { refuseQuery, searchTheWeb } from "@/modules/mind/lib/ai/ask/web";
import { getMemory } from "@/modules/mind/lib/ai/memory";
import { buildDirectoryMap, fetchItemContents } from "@/modules/mind/lib/ai/rag";
import { searchLibrary } from "@/modules/mind/lib/ai/retrieval/library";
import { aboutYou } from "./about-you";
import { changeTools } from "./changes";
import { loadChart } from "./charts";

const MOST_SEARCHES = 3;
const MOST_CHARTS = 2;
const MOST_OFFERS = 5;

export type AskTools = {
  userId: string;
  today: string;
  question: string;
  /** What the person typed in this conversation. */
  said: string;
  /** What the model has been told about them. */
  known: () => string;
  /** The areas already read for this question, by fixed rules (lib/about/areas). */
  areas: Area[];
  sink: Sink;
  onSources: () => void;
  onOffer: (offer: Offer) => void;
  onChart: (chart: AnswerChart) => void;
  onAreas: (areas: Area[], text: string) => void;
};

/** What each tool is doing, for the person waiting, and the tab it's looking in. */
export function doing(name: string, input: unknown): { label: string; tab: "body" | "mind" | "money" | "ask" } {
  const { areas = [], chart } = (input ?? {}) as { areas?: Area[]; chart?: keyof typeof CHARTS };
  const tabOf = (area?: Area) => (area === "body" ? "body" : area === "money" ? "money" : area === "study" ? "mind" : "ask") as "body" | "mind" | "money" | "ask";
  if (name === "search_web") return { label: "Searching the web…", tab: "ask" };
  if (name === "look_at") return { label: `Looking at your ${areas.map((a) => AREAS[a]?.label.toLowerCase()).filter(Boolean).join(" and ") || "figures"}…`, tab: tabOf(areas[0]) };
  if (name === "show_chart") return { label: "Drawing a chart…", tab: tabOf(chart && CHARTS[chart]) };
  if (name.startsWith("offer_")) return { label: "Getting that ready…", tab: "ask" };
  return { label: name === "read_items" ? "Reading more of it…" : "Searching your library…", tab: "mind" };
}

/**
 * What Ask can reach for by itself, on top of what was looked up before it began.
 *
 * Reading is free to use. Everything that would change something only makes an
 * offer: a card the person taps (api/ask/apply). Money is only read when the
 * question itself is about money, so the model can't ask for it here.
 */
export function askTools({ userId, today, question, said, known, areas, sink, onSources, onOffer, onChart, onAreas }: AskTools): ToolSet {
  let [searches, charts, offers] = [0, 0, 0];
  const or = async (what: string, work: () => Promise<string>) => {
    try {
      return await work();
    } catch (err) {
      report(`Ask: ${what}`, err, { userId });
      return `That didn't work just now (${what}). Go on without it, and say so if it matters.`;
    }
  };
  const offer = (o: NewOffer) => {
    if (offers++ >= MOST_OFFERS) return "That's enough cards for one answer.";
    onOffer({ ...o, id: crypto.randomUUID() } as Offer);
    return "A card with a button is under your answer. Nothing is saved until they tap it. Mention it in a few words; don't repeat what it says.";
  };
  const unread = AREA_IDS.filter((a) => a !== "money" && !areas.includes(a));
  const source = z.number().int().describe("The [n] of an item you were given or found");
  const day = z.string().refine(isDay).describe("YYYY-MM-DD");
  const missing = "There is no library item with that number. Search the library for it first.";

  const reading: ToolSet = {
    search_library: tool({
      description: "Search their notes, saved articles and documents again, in other words or for something else. Use it when what you were given isn't enough, or to find the item a request is about.",
      inputSchema: z.object({ query: z.string().min(1).max(300) }),
      execute: ({ query }) =>
        or("searching the library", async () => {
          const { found } = await searchLibrary(userId, [query]);
          if (!found.length) return "Nothing in their library bears on that.";
          const said = found.map((f) => `[${sink.item(f)}] ${f.title} (${f.kind})\n${f.text.slice(0, 2500)}`);
          onSources();
          return said.join("\n\n");
        }),
    }),
    read_items: tool({
      description: "Read more of up to 3 library items by their [n], when passages aren't enough, for example to summarise one.",
      inputSchema: z.object({ sources: z.array(z.number().int()).min(1).max(3) }),
      execute: ({ sources }) =>
        or("reading an item", async () => {
          const items = sources.flatMap((n) => sink.find(n) ?? []);
          if (!items.length) return missing;
          const contents = await fetchItemContents(userId, items.map((i) => i.directoryItemId));
          return contents.map((c) => `[${items.find((i) => i.directoryItemId === c.directoryItemId)?.n}] ${c.title}\n${c.content.slice(0, 8000)}`).join("\n\n");
        }),
    }),
    list_library: tool({
      description: "The folders and titles in their library, without content.",
      inputSchema: z.object({}),
      execute: () => or("listing the library", async () => (await buildDirectoryMap(userId)).slice(0, 6000)),
    }),
    search_web: tool({
      description:
        "Search the public web. Use it for news, prices, opening hours, recent events and other facts that change or that you aren't sure of. Not for anything about the person or their library. The search leaves this app: never put their figures, names or private details in it.",
      inputSchema: z.object({ query: z.string().min(2) }),
      execute: ({ query }) =>
        or("searching the web", async () => {
          const no = refuseQuery(query, said, known());
          if (no) return no;
          if (searches++ >= MOST_SEARCHES) return "That's enough searches for one answer. Use what you have.";
          const found = await searchTheWeb(userId, query);
          if (!found) return "The web search found nothing. Say you couldn't look it up, rather than guessing.";
          const pages = found.pages.map((p) => `[${sink.page(p)}] ${p.title}\n${p.url}${p.text ? `\n${p.text.slice(0, 1500)}` : ""}`);
          onSources();
          return [found.text, ...pages].filter(Boolean).join("\n\n");
        }),
    }),
    show_chart: tool({
      description:
        "Put a small chart of the person's own figures under your answer. Use it when they ask how something has gone, changed or compares over time, and it says more than a sentence. The app draws it from their records. `of` narrows practice to one skill, or spending to one category.",
      inputSchema: z.object({ chart: z.enum(CHART_IDS), of: z.string().max(80).optional() }),
      execute: ({ chart, of }) =>
        or("drawing a chart", async () => {
          if (CHARTS[chart] === "money" && !areas.includes("money")) return "This question isn't about money, so no money chart.";
          if (charts >= MOST_CHARTS) return "That's enough charts for one answer.";
          const drawn = await loadChart(userId, today, chart, of);
          if (!drawn) return "There isn't enough recorded to draw that. Don't mention a chart.";
          charts++;
          onChart({ ...drawn, id: crypto.randomUUID() });
          return `Shown under your answer: "${drawn.title}". Say what it means; don't read it out.`;
        }),
    }),
    ...(unread.length && {
      look_at: tool({
        description: `Read figures about the person you weren't given: ${unread.join(", ")} (body: training, sleep, heart, weight; skills: levels and hours practised; study: flashcards, reading, open tasks).`,
        inputSchema: z.object({ areas: z.array(z.enum(unread as [Area, ...Area[]])).min(1) }),
        execute: ({ areas: wanted }) =>
          or("reading their figures", async () => {
            const about = await aboutYou(userId, wanted);
            onAreas(about.used, about.text);
            return about.text;
          }),
      }),
    }),
  };

  const offering: ToolSet = {
    offer_task: tool({
      description: "Offer to add a to-do, with a due date if they gave or implied one. Goes in their Tasks note, or in the note with this [n].",
      inputSchema: z.object({ text: z.string().min(1).max(300), due: day.optional(), source: source.optional() }),
      execute: async ({ text, due, source: n }) => {
        const note = n === undefined ? undefined : sink.find(n);
        if (n !== undefined && note?.kind !== "user_note") return "That number isn't one of their notes. Leave it out, or search for the note first.";
        return offer({ action: "task", text, due: due ?? null, ...(note && { itemId: note.directoryItemId, itemTitle: note.title }) });
      },
    }),
    offer_note: tool({
      description: "Offer to save a new note, written out in full in Markdown.",
      inputSchema: z.object({ title: z.string().min(1).max(300), content: z.string().min(1).max(20_000) }),
      execute: async ({ title, content }) => offer({ action: "note", title, content }),
    }),
    offer_addition: tool({
      description: "Offer to add text to the end of one of their notes, by its [n].",
      inputSchema: z.object({ source, text: z.string().min(1).max(20_000) }),
      execute: async ({ source: n, text }) => {
        const note = sink.find(n);
        if (note?.kind !== "user_note") return "Only a note can be added to, and that number isn't one. Search for the note first.";
        return offer({ action: "append", itemId: note.directoryItemId, itemTitle: note.title, text });
      },
    }),
    offer_flashcard: tool({
      description: "Offer one flashcard. The question asks for one thing; the answer is short.",
      inputSchema: z.object({ question: z.string().min(3).max(300), answer: z.string().min(1).max(2000) }),
      execute: async ({ question: front, answer }) => offer({ action: "card", question: front, answer }),
    }),
    offer_study_plan: tool({
      description: "Offer to make a dated study plan, with sessions that go into their tasks. Only when they want a plan to learn something. Don't write the plan out yourself: the card makes it.",
      inputSchema: z.object({ goal: z.string().min(3).max(300), deadline: day.optional(), hours_per_week: z.number().int().min(1).max(40).optional() }),
      execute: async ({ goal, deadline, hours_per_week }) => offer({ action: "plan", goal, deadline: deadline ?? null, hours: hours_per_week ?? null }),
    }),
    offer_practice: tool({
      description: "Offer to log time they say they practised a skill they track. Workouts from their watch and reading are counted already.",
      inputSchema: z.object({ skill: z.string().min(1).max(80), minutes: z.number().int().min(1).max(480), day: day.optional() }),
      execute: ({ skill, minutes, day: on = today }) =>
        or("finding the skill", async () => {
          const skills = await listSkills(userId);
          const it = skills.find((s) => s.name.toLowerCase() === skill.trim().toLowerCase());
          if (!it) return skills.length ? `They track no skill called that. They track: ${skills.map((s) => s.name).join(", ")}.` : "They track no skills yet. Skills are added on Home.";
          if (on > today || on < addDays(today, -7)) return `Only the last 7 days can be changed. Today is ${fullDay(today)}.`;
          return offer({ action: "practice", skillId: it.id, skill: it.name, day: on, minutes });
        }),
    }),
    offer_remember: tool({
      description: "Offer to keep one lasting fact about them for every later conversation: a goal, a preference, a circumstance. Use it when they ask you to remember something, or tell you something that should change later answers. Never for passing remarks, or for what the app records already.",
      inputSchema: z.object({ fact: z.string().min(3).max(400).describe('In the third person: "Prefers to run in the morning."') }),
      execute: async ({ fact }) => offer({ action: "remember", fact }),
    }),
    offer_forget: tool({
      description: "Offer to forget a fact you remember about them. Give it exactly as you know it.",
      inputSchema: z.object({ fact: z.string().min(3).max(400) }),
      execute: ({ fact }) =>
        or("finding what you remember", async () => {
          const it = (await getMemory(userId)).find((f) => f.fact.toLowerCase() === fact.trim().toLowerCase());
          return it ? offer({ action: "forget", factId: it.id, fact: it.fact }) : "You don't remember that, so there is nothing to forget.";
        }),
    }),
  };

  const tidying: ToolSet = {
    offer_move: tool({
      description: 'Offer to move an item, by its [n], to a folder by its name. "Unsorted" takes it out of its folder.',
      inputSchema: z.object({ source, folder: z.string().min(1).max(60) }),
      execute: ({ source: n, folder }) =>
        or("finding the folder", async () => {
          const it = sink.find(n);
          if (!it) return missing;
          const to = { itemId: it.directoryItemId, itemTitle: it.title };
          if (/^unsorted$/i.test(folder.trim())) return offer({ action: "move", ...to, folderId: null, folder: "Unsorted" });
          const [found] = await db
            .select({ id: directoryFolders.id, name: directoryFolders.name })
            .from(directoryFolders)
            .where(and(eq(directoryFolders.userId, userId), sql`lower(${directoryFolders.name}) = ${folder.trim().toLowerCase()}`))
            .limit(1);
          return found ? offer({ action: "move", ...to, folderId: found.id, folder: found.name }) : "They have no folder called that. Offer to make it first.";
        }),
    }),
    offer_folder: tool({
      description: "Offer to make a new folder in their library.",
      inputSchema: z.object({ name: z.string().min(1).max(60) }),
      execute: async ({ name }) => offer({ action: "folder", name }),
    }),
    offer_tags: tool({
      description: "Offer to tag an item, by its [n]. The app picks the tags.",
      inputSchema: z.object({ source }),
      execute: async ({ source: n }) => {
        const it = sink.find(n);
        return it ? offer({ action: "tag", itemId: it.directoryItemId, itemTitle: it.title }) : missing;
      },
    }),
    offer_delete: tool({
      description: "Offer to delete an item, by its [n]. Only when they clearly asked for exactly that.",
      inputSchema: z.object({ source }),
      execute: async ({ source: n }) => {
        const it = sink.find(n);
        return it ? offer({ action: "delete", itemId: it.directoryItemId, itemTitle: it.title }) : missing;
      },
    }),
  };

  return {
    ...reading,
    ...offering,
    ...(mayTidy(question) ? tidying : {}),
    ...changeTools({ userId, today, sink, offer, or }, changesFor(question, said)),
  };
}
