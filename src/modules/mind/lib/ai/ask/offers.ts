import { fullDay } from "@/lib/days";
import type { Offer } from "./offer-schema";

export type { Offer };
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
