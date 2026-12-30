import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, count, desc, eq, gte, inArray, ne, or, sql } from "drizzle-orm";
import { isOwner } from "@/lib/allowed-emails";
import { db } from "@/lib/db";
import { profiles } from "@/lib/db/schema";
import { problems } from "@/lib/problems/db";
import { VERSION } from "@/lib/problems/version";
import { feedback, feedbackKeys, type Kind, type State, type Trouble } from "./db";

const OPEN: State[] = ["new", "planned"];
const RECENT_MINUTES = 30;

/** Everything about a report but the picture itself. */
const columns = {
  id: feedback.id,
  at: feedback.at,
  kind: feedback.kind,
  said: feedback.said,
  screen: feedback.screen,
  device: feedback.device,
  version: feedback.version,
  problems: feedback.problems,
  hasPicture: sql<boolean>`${feedback.picture} is not null`,
  state: feedback.state,
  reply: feedback.reply,
  answeredAt: feedback.answeredAt,
};

export type NewReport = { kind: Kind; said: string; screen: string | null; device: string | null; code: string | null; picture: Buffer | null };

/** What went wrong for them just before, and the problem they chose to report. */
async function troubles(userId: string, code: string | null): Promise<Trouble[]> {
  const recent = gte(problems.at, sql`now() - make_interval(mins => ${RECENT_MINUTES})`);
  const rows = await db
    .select()
    .from(problems)
    .where(and(eq(problems.userId, userId), code ? or(recent, eq(problems.code, code)) : recent))
    .orderBy(desc(sql`${problems.code} = ${code ?? ""}`), desc(problems.at))
    .limit(5);
  return rows.map((p) => ({ code: p.code, place: p.place, message: p.message, detail: p.detail, at: p.at.toISOString() }));
}

/** `sampleOf`: someone looking around with sample data reports as themselves, or it would go when the sample does. */
export async function addReport({ userId, sampleOf }: { userId: string; sampleOf: string | null }, r: NewReport): Promise<void> {
  await db.insert(feedback).values({
    userId: sampleOf ?? userId,
    kind: r.kind,
    said: r.said,
    screen: r.screen?.split(/[?#]/)[0].slice(0, 200) ?? null,
    device: r.device?.slice(0, 300) ?? null,
    version: VERSION,
    problems: r.kind === "bug" ? await troubles(userId, r.code) : [],
    picture: r.picture,
  });
}

export const myReports = (userId: string) =>
  db.select(columns).from(feedback).where(eq(feedback.userId, userId)).orderBy(desc(feedback.at)).limit(50);
export type Report = Awaited<ReturnType<typeof myReports>>[number];

export const removeMyReport = async (userId: string, id: string) => {
  await db.delete(feedback).where(and(eq(feedback.id, id), eq(feedback.userId, userId)));
};

/** Everyone's, for the owner: what's still open first. */
export const allReports = ({ all = true, limit = 100 } = {}) =>
  db
    .select({ ...columns, userId: feedback.userId, email: profiles.email })
    .from(feedback)
    .innerJoin(profiles, eq(profiles.id, feedback.userId))
    .where(all ? undefined : inArray(feedback.state, OPEN))
    .orderBy(sql`${feedback.state} in ('done', 'declined')`, desc(feedback.at))
    .limit(limit);

/** False when there is no such report. Without `reply`, what was said before stays. */
export async function answerReport(id: string, state: State, reply?: string | null): Promise<boolean> {
  const rows = await db
    .update(feedback)
    .set({ state, answeredAt: new Date(), ...(reply !== undefined && { reply: reply || null }) })
    .where(eq(feedback.id, id))
    .returning({ id: feedback.id });
  return rows.length > 0;
}

/** A report's picture, for whoever sent it. With no `userId`, for the owner. */
export async function pictureOf(id: string, userId?: string): Promise<Buffer | null> {
  const [row] = await db
    .select({ picture: feedback.picture })
    .from(feedback)
    .where(and(eq(feedback.id, id), userId ? eq(feedback.userId, userId) : undefined));
  return row?.picture ?? null;
}

/** For the owner: a line on Home while someone else's report hasn't been looked at. */
export async function reportsTodo(ownerId: string) {
  const [{ n }] = await db.select({ n: count() }).from(feedback).where(and(eq(feedback.state, "new"), ne(feedback.userId, ownerId)));
  return n ? { id: "feedback", text: n === 1 ? "1 new report" : `${n} new reports`, href: "/settings/feedback" } : null;
}

// ── the key Claude reads reports with ────────────────────────────────────────

const hash = (key: string) => createHash("sha256").update(key).digest("hex");

/** Makes the owner's key, in place of any before it. This is the only time it can be seen. */
export async function makeKey(userId: string): Promise<string> {
  const key = randomBytes(32).toString("base64url");
  const row = { keyHash: hash(key), createdAt: new Date(), lastAt: null };
  await db.insert(feedbackKeys).values({ userId, ...row }).onConflictDoUpdate({ target: feedbackKeys.userId, set: row });
  return key;
}

export const removeKey = async (userId: string) => {
  await db.delete(feedbackKeys).where(eq(feedbackKeys.userId, userId));
};

export async function keyState(userId: string): Promise<{ lastAt: Date | null } | null> {
  const [row] = await db.select({ lastAt: feedbackKeys.lastAt }).from(feedbackKeys).where(eq(feedbackKeys.userId, userId));
  return row ?? null;
}

/** The owner's id when the key is theirs. One made by someone who is no longer the owner opens nothing. */
export async function ownerOfKey(key: string): Promise<string | null> {
  if (key.length < 32 || key.length > 200) return null;
  const [row] = await db
    .update(feedbackKeys)
    .set({ lastAt: new Date() })
    .from(profiles)
    .where(and(eq(feedbackKeys.keyHash, hash(key)), eq(profiles.id, feedbackKeys.userId)))
    .returning({ userId: feedbackKeys.userId, email: profiles.email });
  return row && isOwner(row.email) ? row.userId : null;
}
