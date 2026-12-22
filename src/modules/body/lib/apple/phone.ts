import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { todayFor } from "@/lib/profile/timezone";
import { vitalsAsService } from "@/lib/vitals/client";
import { appleHealthSchema } from "@/lib/vitals/types";
import { healthKeys } from "@/modules/body/db/schema";
import { fromPhone, type FromPhone } from "./from-phone";

/** The most Vitals takes at once. */
const DAYS = 400;
const WORKOUTS = 200;

const hash = (key: string) => createHash("sha256").update(key).digest("hex");

/** Makes this person's key, in place of any before it. This is the only time it can be seen. */
export async function makeHealthKey(userId: string): Promise<string> {
  const key = randomBytes(24).toString("base64url");
  const row = { keyHash: hash(key), createdAt: new Date(), lastAt: null, lastProblem: null };
  await db.insert(healthKeys).values({ userId, ...row }).onConflictDoUpdate({ target: healthKeys.userId, set: row });
  return key;
}

export const removeHealthKey = (userId: string) => db.delete(healthKeys).where(eq(healthKeys.userId, userId));

export type PhoneLink = { lastAt: Date | null; problem: string | null };
export async function phoneLink(userId: string): Promise<PhoneLink | null> {
  const [row] = await db
    .select({ lastAt: healthKeys.lastAt, problem: healthKeys.lastProblem })
    .from(healthKeys)
    .where(eq(healthKeys.userId, userId));
  return row ?? null;
}

export async function keyOwner(key: string): Promise<string | null> {
  if (key.length < 16 || key.length > 200) return null;
  const [row] = await db.select({ userId: healthKeys.userId }).from(healthKeys).where(eq(healthKeys.keyHash, hash(key)));
  return row?.userId ?? null;
}

const note = (userId: string, set: { lastAt?: Date; lastProblem: string | null }) =>
  db.update(healthKeys).set(set).where(eq(healthKeys.userId, userId));

export type Delivered = { ok: true; days: number; nights: number; workouts: number } | { ok: false; error: string };

/** Takes one delivery from the phone of someone `keyOwner` has already named. */
export async function deliver(userId: string, body: unknown): Promise<Delivered> {
  const sent = fromPhone(body, await todayFor(userId));
  if (!sent) {
    const error = "The last delivery wasn't in a form this app knows. Check that the format is JSON.";
    await note(userId, { lastProblem: error });
    return { ok: false, error };
  }
  const total = { days: sent.days.length, nights: sent.nights.length, workouts: 0 };
  const parts = inParts(sent);
  try {
    for (const [i, part] of parts.entries()) {
      total.workouts += (await vitalsAsService(userId, "/apple-health", appleHealthSchema, { ...part, finish: i === parts.length - 1 })).workouts;
    }
  } catch (err) {
    await note(userId, { lastProblem: "The last delivery arrived but couldn't be saved. The next one tries again." });
    throw err;
  }
  await note(userId, { lastAt: new Date(), lastProblem: null });
  return { ok: true, ...total };
}

export function inParts({ days, nights, workouts }: FromPhone): FromPhone[] {
  const count = Math.max(Math.ceil(days.length / DAYS), Math.ceil(nights.length / DAYS), Math.ceil(workouts.length / WORKOUTS));
  return Array.from({ length: count }, (_, i) => ({
    days: days.slice(i * DAYS, (i + 1) * DAYS),
    nights: nights.slice(i * DAYS, (i + 1) * DAYS),
    workouts: workouts.slice(i * WORKOUTS, (i + 1) * WORKOUTS),
  }));
}
