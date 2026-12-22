import { and, count, desc, eq, gte, isNull, lt, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { problems } from "./db";
import { redact } from "./describe";
import { VERSION } from "./version";

const KEEP_DAYS = 30;
const PER_HOUR = 60;
const ago = (hours: number) => sql`now() - make_interval(hours => ${hours})`;

export type NewProblem = { code: string; place: string; message: string; detail?: string | null; screen?: string | null };

export async function addProblem(userId: string | null, p: NewProblem): Promise<void> {
  await db.insert(problems).values({
    userId,
    code: p.code.slice(0, 40),
    place: p.place.slice(0, 80),
    message: redact(p.message).slice(0, 500) || "Unknown",
    detail: p.detail ? redact(p.detail).slice(0, 4000) : null,
    screen: p.screen?.split(/[?#]/)[0].slice(0, 200) ?? null,
    version: VERSION,
  });
}

/** From a browser: at most PER_HOUR an hour, so a loop there can't fill the table. */
export async function addFromBrowser(userId: string, p: NewProblem): Promise<void> {
  const [{ n }] = await db
    .select({ n: count() })
    .from(problems)
    .where(and(eq(problems.userId, userId), gte(problems.at, ago(1))));
  if (n < PER_HOUR) await addProblem(userId, p);
}

/** A page failed on the server and this person's browser saw it: it's theirs. */
export async function claimProblem(userId: string, code: string, screen: string | null) {
  const [mine] = await db
    .update(problems)
    .set({ userId, screen: sql`coalesce(${screen?.split(/[?#]/)[0].slice(0, 200) ?? null}, ${problems.screen})` })
    .where(and(eq(problems.code, code), or(isNull(problems.userId), eq(problems.userId, userId)), gte(problems.at, ago(1))))
    .returning({ message: problems.message, detail: problems.detail });
  return mine ?? null;
}

export const listProblems = (userId: string) =>
  db.select().from(problems).where(eq(problems.userId, userId)).orderBy(desc(problems.at)).limit(50);

export const clearProblems = async (userId: string) => {
  await db.delete(problems).where(eq(problems.userId, userId));
};

export const pruneProblems = async () => {
  await db.delete(problems).where(lt(problems.at, ago(KEEP_DAYS * 24)));
};
