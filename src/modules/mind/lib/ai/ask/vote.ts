/** What someone thought of an answer, and what was wrong with one that didn't help. */
export const VOTES = ["up", "down"] as const;
export type Vote = (typeof VOTES)[number];

export const VOTE_REASONS = { wrong: "Wrong answer", missed: "Missed something", source: "Wrong source", other: "Something else" } as const;
export type VoteReason = keyof typeof VOTE_REASONS;
