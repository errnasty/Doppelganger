import "server-only";
import { after } from "next/server";
import { report } from "@/lib/problems/report";
import { vitals } from "@/lib/vitals/client";
import { watchSchema } from "@/lib/vitals/types";
import * as store from "./store";

/**
 * One thing at a time for each person: adding the same session twice at once
 * would put two of it in their calendar. Kept on `globalThis` because pages and
 * routes are built apart, and good for one server, which is what this app runs on.
 */
const lines = ((globalThis as { planToGarmin?: Map<string, Promise<unknown>> }).planToGarmin ??= new Map());

function inLine<T>(userId: string, work: () => Promise<T>): Promise<T> {
  const turn = (lines.get(userId) ?? Promise.resolve()).then(work);
  const done = () => void (lines.get(userId) === over && lines.delete(userId));
  const over: Promise<void> = turn.then(done, done);
  lines.set(userId, over);
  return turn;
}

const remove = (id: string) => vitals(`/garmin/workouts/${encodeURIComponent(id)}`, { method: "DELETE", schema: watchSchema, timeoutMs: 60_000 });

export type Added = { added: number; problem: string | null };

/**
 * Puts the plan's sessions on those days in Garmin's calendar, each in place of
 * an earlier copy of it. One that's there already is left alone. Stops at the
 * first Garmin won't take, and says how far it got.
 */
export function addToGarmin(userId: string, days: string[]): Promise<Added> {
  return inLine(userId, async () => {
    let added = 0;
    const queue = [...new Set(days)].sort();
    for (const date of queue) {
      const session = await store.sessionOn(userId, date);
      if (!session || session.watch === "sent") continue;
      const { state, workout_id } = await vitals("/garmin/workouts", {
        method: "POST",
        schema: watchSchema,
        timeoutMs: 60_000,
        body: {
          date,
          name: session.title,
          minutes: session.minutes,
          exercises: session.exercises.map(({ category, exercise, sets, reps, seconds, weight_kg, rest_s }) => ({ category, exercise, sets, reps, seconds, weight_kg, rest_s })),
          ...(session.watchId && { replaces: session.watchId }),
        },
      });
      if (state === "not_connected") return { added, problem: "Garmin isn't connected. Connect it on Body, then try again." };
      if (state !== "sent" || !workout_id) return { added, problem: `${added ? `Garmin took ${added}, but not the rest` : "Garmin didn't take it"}. Wait a few minutes, then try again.` };
      // Taken out of the plan while it was on its way.
      if (!(await store.keepSent(userId, date, workout_id, session))) {
        await remove(workout_id);
        continue;
      }
      // Changed while it was on its way: Garmin gets the newer one too.
      if ((await store.sessionOn(userId, date))?.watch === "old") queue.push(date);
      else added++;
    }
    return { added, problem: null };
  });
}

/** The same once the answer has gone out. What Garmin didn't take still has its button on Plan. */
export function addToGarminLater(userId: string, days: string[]) {
  if (days.length) after(() => addToGarmin(userId, days).catch((err) => report("Training plan: adding sessions to Garmin", err, { userId })));
}

/** Garmin is slow, and whoever changed their plan needn't wait for it. */
export function takeOffGarminLater(userId: string, ids: string[]) {
  if (!ids.length) return;
  after(() =>
    inLine(userId, async () => {
      for (const id of ids) await remove(id).catch((err) => report("Training plan: taking a workout off Garmin", err, { userId }));
    }),
  );
}
