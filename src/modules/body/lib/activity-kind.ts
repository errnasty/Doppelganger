/** The first match in Garmin's name for a sport decides, so the more exact ones come first. */
const WORDS = [
  ["snow", /ski|snow|skat/],
  ["water", /swim|surf|div/],
  ["boat", /row|kayak|paddl|sail|boat/],
  ["run", /run/],
  ["ride", /cycl|bik|ride|riding|bmx/],
  ["climb", /hik|climb|boulder|mountain/],
  ["walk", /walk|ruck|stair|step/],
  ["lift", /strength|weight/],
  ["calm", /yoga|pilates|breath|stretch|mobility/],
  ["disc", /disc/],
  ["field", /soccer|football|hockey|rugby/],
  ["ball", /ball|tennis|badminton|padel|squash/],
  ["aim", /golf|archery|shoot/],
  ["cardio", /hiit|cardio|elliptical|box|fitness/],
] as const;

export type Kind = (typeof WORDS)[number][0] | "other";

/** What sort of activity a type is, for its icon. */
export const kindOf = (type: string): Kind => WORDS.find(([, words]) => words.test(type))?.[0] ?? "other";
