import type { Sources } from "./detect";

export type Feeds = "strength" | "stamina" | "knowledge" | null;

/** A skill about reading whose hours are put in by hand has nothing but its name to say so. */
const READING = /\b(read(ing|s)?|books?|stud(y|ies|ying)|revision|flashcards?)\b/i;

/** The stat a skill's practice belongs with. */
export function feedsOf(name: string, { activities, tagIds }: Sources): Feeds {
  if (activities.includes("strength")) return "strength";
  if (activities.length) return "stamina";
  return tagIds.length || READING.test(name) ? "knowledge" : null;
}
