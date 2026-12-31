import "server-only";
import { aiRefusal } from "@/lib/ai/allowance";
import { generateJson } from "@/lib/ai/generate-json";
import { aiAvailable } from "@/lib/ai/provider";
import { userSmartModel } from "@/lib/ai/user-model";
import { isDay } from "@/lib/days";
import type { Planning } from "@/lib/vitals/types";
import { briefing, eventsOf, seenNow, SYSTEM, type Reason } from "./brief";
import { changesFrom, mondayOf, replySchema } from "./rules";
import type { Change } from "./schema";
import { getPlan, keepOutline, keepSeen } from "./store";

/** `limits`: what the app held back, whatever the AI wrote. */
export type Proposal = { answer: string; changes: Change[]; limits: string[] };
/** Something to tell the person as it is, such as having asked too often. */
export class PlanError extends Error {
  /** `passing`: asking the same again a little later may well work. */
  constructor(message: string, readonly passing = false) {
    super(message);
  }
}

const MAX_TOKENS = 6000;

/**
 * Asks the AI how the plan should change. Nothing in the plan changes here: what
 * comes back was checked (rules.ts) and waits for the person's tap. `anyDay`: they
 * said themselves what they want, so a day they usually rest is fine too.
 */
export async function propose(userId: string, planning: Planning, { text, reason, notes, pending, anyDay = false }: { text?: string; reason: Reason; notes?: string[]; pending?: Change[]; anyDay?: boolean }): Promise<Proposal> {
  const refused = await aiRefusal(userId, "plan", 10);
  if (refused) throw new PlanError(refused);
  if (!aiAvailable()) throw new PlanError("No AI provider is set up on this server.");
  const { goals, sessions, outline, sent, suggestion } = await getPlan(userId, planning.today);
  // What the app thinks of by itself takes the place of what still waits, so it has to hold that too.
  const waiting = pending ?? (reason === "asked" ? undefined : suggestion?.changes);
  const facts = briefing({ planning, goals, sessions, outline, sent, reason, notes, pending: waiting });
  const model = await userSmartModel();
  const reply = await generateJson({ model, schema: replySchema, system: SYSTEM, prompt: text ? `${facts}\n\n"""${text}"""` : facts, maxTokens: MAX_TOKENS });
  if (!reply) throw new PlanError("The AI didn't answer in a form the plan can use. Try again, or say it another way.", true);
  const { changes, limits } = changesFrom(reply, {
    today: planning.today,
    known: planning.exercises,
    garmin: planning.garmin.filter((g) => !(g.workout_id && sent.includes(g.workout_id))),
    now: new Map(sessions.map((s) => [s.day, s])),
    longest: goals.longestMinutes,
    load: planning.load,
    readiness: planning.readiness,
    equipment: goals.equipment,
    days: anyDay ? null : goals.days,
    events: eventsOf(planning, goals),
  });
  // Garmin's plan has been looked at, whatever comes of it: the same change isn't news tomorrow.
  await keepSeen(userId, seenNow(planning, sent));
  // A limit that left a day as it was is an answer too.
  if (reply.days.length && !changes.length && !limits.length) throw new PlanError("That leaves your plan as it is. Say which day you mean and what you'd like to train.");
  const weeks = (reply.outline ?? []).filter((w) => isDay(w.week) && w.week >= mondayOf(planning.today)).map((w) => ({ week: mondayOf(w.week), focus: w.focus.trim().slice(0, 120) }));
  if (reason === "week" && weeks.length) await keepOutline(userId, weeks);
  return { answer: reply.answer.trim(), changes, limits };
}
