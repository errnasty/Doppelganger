import { z } from "zod";
import { fullDay, isDay } from "@/lib/days";

const id = z.string().uuid();
const day = z.string().refine(isDay, "That isn't a day.");
const title = z.string().trim().min(1).max(300);
const item = { itemId: id, itemTitle: z.string() };

/**
 * Something Ask offers to do. Nothing has happened when one is shown: the
 * person's tap on its card is what saves it (api/ask/apply), and what's saved is
 * checked against this again.
 */
export const offerSchema = z.discriminatedUnion("action", [
  z.object({ id, action: z.literal("task"), text: title, due: day.nullable(), ...item }).partial({ itemId: true, itemTitle: true }),
  z.object({ id, action: z.literal("note"), title, content: z.string().max(50_000) }),
  z.object({ id, action: z.literal("append"), text: z.string().trim().min(1).max(50_000), ...item }),
  z.object({ id, action: z.literal("card"), question: z.string().trim().min(3).max(300), answer: z.string().trim().min(1).max(2000) }),
  z.object({ id, action: z.literal("plan"), goal: title, deadline: day.nullable(), hours: z.number().int().min(1).max(40).nullable() }),
  z.object({ id, action: z.literal("practice"), skillId: id, skill: z.string(), day, minutes: z.number().int().min(1).max(480) }),
  z.object({ id, action: z.literal("remember"), fact: z.string().trim().min(3).max(400) }),
  z.object({ id, action: z.literal("forget"), factId: id, fact: z.string() }),
  z.object({ id, action: z.literal("move"), folderId: id.nullable(), folder: z.string(), ...item }),
  z.object({ id, action: z.literal("folder"), name: z.string().trim().min(1).max(60) }),
  z.object({ id, action: z.literal("tag"), ...item }),
  z.object({ id, action: z.literal("delete"), ...item }),
]);
export type Offer = z.infer<typeof offerSchema>;
/** An offer without its id, for each kind of it. */
export type NewOffer = Offer extends infer O ? (O extends Offer ? Omit<O, "id"> : never) : never;

export const SETTLED = ["done", "declined"] as const;
/** An offer as it's kept with its answer. */
export type KeptOffer = Offer & { settled?: (typeof SETTLED)[number]; /** Where to see what was saved. */ href?: string };

const hours = (minutes: number) => [Math.floor(minutes / 60) && `${Math.floor(minutes / 60)}h`, minutes % 60 && `${minutes % 60}m`].filter(Boolean).join(" ");
const start = (text: string) => (text.length > 160 ? `${text.slice(0, 160).trimEnd()}…` : text);

/** What an offer's card says: what would happen, its button, and what it says afterwards. */
export function wording(o: Offer): { title: string; detail?: string; go: string; done: string } {
  switch (o.action) {
    case "task":
      return { title: o.text, detail: [o.due && `Due ${fullDay(o.due)}`, `In your ${o.itemTitle ?? "Tasks"} note`].filter(Boolean).join(" · "), go: "Add task", done: "Task added" };
    case "note":
      return { title: o.title, detail: start(o.content) || undefined, go: "Save note", done: "Note saved" };
    case "append":
      return { title: `Add to ${o.itemTitle}`, detail: start(o.text), go: "Add it", done: "Added" };
    case "card":
      return { title: o.question, detail: o.answer, go: "Add flashcard", done: "Flashcard added" };
    case "plan":
      return { title: o.goal, detail: [`${o.hours ?? 5} hours a week`, o.deadline && `until ${fullDay(o.deadline)}`].filter(Boolean).join(", "), go: "Make study plan", done: "Study plan made" };
    case "practice":
      return { title: `${hours(o.minutes)} of ${o.skill}`, detail: `Added to ${fullDay(o.day)}`, go: "Log it", done: "Logged" };
    case "remember":
      return { title: o.fact, detail: "Kept for every conversation. You can change it in Settings.", go: "Remember", done: "Remembered" };
    case "forget":
      return { title: o.fact, go: "Forget it", done: "Forgotten" };
    case "move":
      return { title: `Move ${o.itemTitle}`, detail: `To ${o.folder}`, go: "Move it", done: "Moved" };
    case "folder":
      return { title: `A folder called ${o.name}`, go: "Make folder", done: "Folder made" };
    case "tag":
      return { title: `Tag ${o.itemTitle}`, go: "Add tags", done: "Tagged" };
    case "delete":
      return { title: `Delete ${o.itemTitle}`, detail: "This can't be undone.", go: "Delete", done: "Deleted" };
  }
}

/** What an answer said, for the model's next turn. It can't see the cards, or what became of them. */
export function withOffers(content: string, offers: KeptOffer[] = []): string {
  const lines = offers.map((o) => {
    const { title, go } = wording(o);
    const became = o.settled === "done" ? "they tapped it, and it's saved" : o.settled === "declined" ? "they said no" : "not tapped yet, so nothing is saved";
    return `[Card shown: ${go}: ${start(title)} (${became})]`;
  });
  return [content, ...lines].filter(Boolean).join("\n");
}
