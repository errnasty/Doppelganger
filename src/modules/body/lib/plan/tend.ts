import "server-only";
import { and, eq, isNotNull, isNull, lt, or } from "drizzle-orm";
import { aiAvailable } from "@/lib/ai/provider";
import { spendOn } from "@/lib/ai/spend";
import { addDays, dayIn, dayLabel, hourIn } from "@/lib/days";
import { db } from "@/lib/db";
import { profiles } from "@/lib/db/schema";
import { report } from "@/lib/problems/report";
import { vitalsAsService, vitalsConfigured, VitalsError } from "@/lib/vitals/client";
import { planningSchema, type Planning } from "@/lib/vitals/types";
import { trainingGoals } from "@/modules/body/db/schema";
import { seenNow } from "./brief";
import { strain } from "./limits";
import { PlanError, propose } from "./planner";
import { layOut, mondayOf, weekdayOf } from "./rules";
import { chatWeek, getPlan, keepSeen, keepTalk, sessionsBetween, type Plan } from "./store";

const SUNDAY = 6;
/** An hour before the message about the week. */
const DRAFT_FROM = 17;
/** By nine the watch has usually said how the night was. */
const CHECK = { from: 9, to: 21 };

type Ask = (userId: string) => Promise<Planning>;
const askVitals: Ask = (userId) => vitalsAsService(userId, "/planning", planningSchema);

/** What happened since it was planned that a person would change their week for. */
export function noticed(planning: Planning, plan: Pick<Plan, "sessions" | "sent" | "seen">): string[] {
  const { today, garmin, done } = planning;
  const days = layOut({ today, garmin, done, sessions: plan.sessions, sent: plan.sent });
  const at = (day: string) => days.find((d) => d.day === day)?.items ?? [];
  const missed = at(addDays(today, -1)).flatMap((i) => (i.own && i.status === "missed" ? [`They missed ${i.session.title} yesterday.`] : []));
  const why = strain(planning);
  const tired = why && at(today).some((i) => i.own && i.status === null) ? [`They have a session of yours today, and today is a day to go easier: ${why}.`] : [];
  const now = seenNow(planning, plan.sent);
  const beside = new Set(plan.sessions.filter((s) => s.day >= today).flatMap((s) => [s.day, addDays(s.day, 1)]));
  // Past the last day it knew of, Garmin's plan has only come into view.
  const knownTo = Object.keys(plan.seen).sort().at(-1) ?? "";
  const moved = [...new Set([...Object.keys(now), ...Object.keys(plan.seen)])]
    .filter((day) => day >= today && day <= knownTo && beside.has(day) && now[day] !== plan.seen[day])
    .map((day) => `Garmin changed ${dayLabel(day)} from ${plan.seen[day] ?? "nothing"} to ${now[day] ?? "nothing"}.`);
  return [...missed, ...tired, ...moved];
}

type Person = { userId: string; timezone: string; draftedFor: string | null; checkedOn: string | null };

/** Takes this turn, so that a second run of the job doesn't. */
async function take(userId: string, set: { draftedFor: string } | { checkedOn: string }): Promise<boolean> {
  const [field, value] = "draftedFor" in set ? [trainingGoals.draftedFor, set.draftedFor] : [trainingGoals.checkedOn, set.checkedOn];
  const rows = await db
    .update(trainingGoals)
    .set(set)
    .where(and(eq(trainingGoals.userId, userId), or(isNull(field), lt(field, value))))
    .returning({ userId: trainingGoals.userId });
  return rows.length > 0;
}

/** Someone who has never opened Body has nothing there. */
const neverUsedBody = (err: unknown) => err instanceof VitalsError && err.status === 404;

/**
 * Has the plan looked at, once a turn. A server that is down or an AI that
 * stumbles leaves the turn for the next run, or the week would go by without it.
 */
async function inTurn(p: Person, turn: { draftedFor: string } | { checkedOn: string }, ask: Ask, work: (planning: Planning) => Promise<boolean>): Promise<boolean> {
  let planning: Planning;
  try {
    planning = await ask(p.userId);
  } catch (err) {
    if (neverUsedBody(err)) await take(p.userId, turn);
    throw err;
  }
  if (!(await take(p.userId, turn))) return false;
  try {
    return await work(planning);
  } catch (err) {
    if (!(err instanceof PlanError) || err.passing) {
      const before = "draftedFor" in turn ? { draftedFor: p.draftedFor } : { checkedOn: p.checkedOn };
      await db.update(trainingGoals).set(before).where(eq(trainingGoals.userId, p.userId));
    }
    throw err;
  }
}

async function draftWeek(p: Person, today: string, ask: Ask): Promise<boolean> {
  const next = addDays(mondayOf(today), 7);
  if ((p.draftedFor ?? "") >= next) return false;
  // Someone who has planned it already needs no other plan.
  const planned = (await sessionsBetween(p.userId, next, addDays(next, 6))).length > 0;
  if (planned) {
    await take(p.userId, { draftedFor: next });
    return false;
  }
  return inTurn(p, { draftedFor: next }, ask, async (planning) => {
    const { answer, changes, limits } = await propose(p.userId, planning, { reason: "week" });
    const week = changes.filter((c) => c.day >= next);
    // It begins the next week's conversation.
    if (week.length) await keepTalk(p.userId, next, { answer, changes: week, limits });
    return week.length > 0;
  });
}

async function lookOver(p: Person, today: string, ask: Ask): Promise<boolean> {
  if ((p.checkedOn ?? "") >= today) return false;
  // Reading the plan is cheap, and waking Body's server isn't: only when there was, or is, something to do.
  const near = await sessionsBetween(p.userId, addDays(today, -1), addDays(today, 2));
  if (!near.length) {
    await take(p.userId, { checkedOn: today });
    return false;
  }
  return inTurn(p, { checkedOn: today }, ask, async (planning) => {
    const plan = await getPlan(p.userId, today);
    const notes = noticed(planning, plan);
    if (!notes.length) {
      await keepSeen(p.userId, seenNow(planning, plan.sent));
      return false;
    }
    const found = await propose(p.userId, planning, { reason: "check", notes });
    if (found.changes.length) await keepTalk(p.userId, await chatWeek(p.userId, today), found);
    return found.changes.length > 0;
  });
}

/** Suggests what each person's plan needs. Nothing in a plan changes until they say so. One person's failure doesn't stop the rest. */
export async function tendPlans(now = new Date(), ask: Ask = askVitals): Promise<{ suggested: number }> {
  if (!vitalsConfigured() || !aiAvailable()) return { suggested: 0 };
  const people = await db
    .select({ userId: trainingGoals.userId, timezone: profiles.timezone, draftedFor: trainingGoals.draftedFor, checkedOn: trainingGoals.checkedOn })
    .from(trainingGoals)
    .innerJoin(profiles, eq(profiles.id, trainingGoals.userId))
    .where(and(isNotNull(trainingGoals.savedAt), isNull(profiles.sampleOf)));
  let suggested = 0;
  for (const p of people) {
    const [today, hour] = [dayIn(p.timezone, now), hourIn(p.timezone, now)];
    try {
      if (weekdayOf(today) === SUNDAY && hour >= DRAFT_FROM) suggested += Number(await spendOn("other", () => draftWeek(p, today, ask)));
      else if (hour >= CHECK.from && hour < CHECK.to) suggested += Number(await spendOn("other", () => lookOver(p, today, ask)));
    } catch (err) {
      // An AI limit isn't a fault.
      if (err instanceof PlanError || neverUsedBody(err)) continue;
      report("Training plan: looking it over", err, { userId: p.userId });
    }
  }
  return { suggested };
}
