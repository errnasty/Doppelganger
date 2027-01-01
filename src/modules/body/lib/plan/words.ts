import { addDays, dayLabel, shortDay } from "@/lib/days";
import { restSaid } from "./rest";
import type { Item, Status } from "./rules";
import type { Exercise, Session } from "./schema";

/** Requests about the whole plan, as they are written in the chat. */
export const WHOLE = { week: "Plan my week", goals: "Fit my plan to these goals" } as const;

/** "1h 13m", "45m" */
export const lasting = (minutes: number) => (minutes < 60 ? `${minutes}m` : `${Math.floor(minutes / 60)}h${minutes % 60 ? ` ${minutes % 60}m` : ""}`);
/** "3 × 6 · 72.5 kg", "2 × 1 min" */
export const amount = (e: Exercise) => `${e.sets} × ${e.reps ?? restSaid(e.seconds!)}${e.weight_kg ? ` · ${e.weight_kg} kg` : ""}`;
/** "2 min rest". Nothing after a single set. */
export const restOf = (e: Exercise) => (e.sets > 1 ? `${restSaid(e.rest_s)} rest` : null);

const WHERE: Record<Session["kind"], string> = { gym: "Gym", home: "Home", run: "Run" };
const STATUS: Record<NonNullable<Status>, string> = { done: "Done", missed: "Missed" };
export const sourceOf = (item: Item) => [item.status && STATUS[item.status], item.own ? WHERE[item.session.kind] : "Garmin"].filter(Boolean).join(" · ");
export const titleOf = (item: Item) => (item.own ? item.session.title : (item.planned.name ?? "Workout"));
export const sizesOf = (item: Item) => (item.own ? [lasting(item.session.minutes)] : [item.planned.distance, item.planned.duration].filter((s): s is string => Boolean(s)));

/** "29 Dec to 4 Jan" */
export const weekOf = (monday: string) => `${shortDay(monday)} to ${shortDay(addDays(monday, 6))}`;
export const whenIs = (day: string, today: string) => (day === today ? "Today" : day === addDays(today, 1) ? "Tomorrow" : dayLabel(day));
