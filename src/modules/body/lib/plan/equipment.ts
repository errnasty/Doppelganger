/** What they have at home, kept as words: nothing, a full gym, or a list of their own. */
export const EQUIPMENT = [
  { value: "none", label: "No equipment" },
  { value: "some", label: "Some equipment" },
  { value: "gym", label: "Full gym" },
] as const;
export type Equipment = (typeof EQUIPMENT)[number]["value"];

export const FULL_GYM = "Full gym";

/** Typed by hand before there was a choice, "Gym equipment" says the same as a full gym. */
export const equipmentOf = (kept: string): Equipment => (!kept.trim() ? "none" : /^(a |my )?(full |home )?gym( equipment)?\.?$/i.test(kept.trim()) ? "gym" : "some");

/** The same for the AI. */
export function equipmentLine(kept: string): string {
  const has = equipmentOf(kept);
  if (has === "none") return "At home they have nothing but the floor, so a home session only has exercises that need no equipment at all.";
  return has === "gym" ? "At home they have a full gym, so a home session can use the same weights and machines as one at the gym." : `At home they have: ${kept}.`;
}

/** Can be done anywhere with a floor. */
const FLOOR = new Set([
  "PUSH_UP", "PIKE_PUSH_UP", "SIT_UP", "PLANK", "SIDE_PLANK", "MOUNTAIN_CLIMBER", "BICYCLE_CRUNCH", "DEAD_BUG", "SUPERMAN_FROM_FLOOR",
  "AIR_SQUAT", "LUNGE", "HIP_RAISE", "SINGLE_LEG_HIP_RAISE", "STANDING_CALF_RAISE",
]);
/** Needs a bar or a step, but no weight. */
const OWN_WEIGHT = new Set(["PULL_UP", "CHIN_UP", "INVERTED_ROW", "BODY_WEIGHT_DIP", "HANGING_LEG_RAISE", "STEP_UP"]);

type Named = { exercise: string; weight_kg: number | null; reps: number | null };
export const needsNothing = (e: Named) => FLOOR.has(e.exercise) && !e.weight_kg;
/** Lifted with a weight that nobody has written down yet. */
export const isWeightOpen = (e: Named) => Boolean(e.exercise && e.reps) && !e.weight_kg && !FLOOR.has(e.exercise) && !OWN_WEIGHT.has(e.exercise);
