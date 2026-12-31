import { and, count, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { isEmailAllowed, isOwner, parseAllowedEmails } from "@/lib/allowed-emails";
import { db } from "@/lib/db";
import { people, profiles } from "@/lib/db/schema";

/**
 * Who may use the app: the addresses in ALLOWED_EMAILS, whose first is the
 * owner, and everyone the owner has let in from Settings. Someone who signs up
 * and is neither waits here for the owner to answer.
 */
const KEEP_MS = 30_000;
/** More than this waiting is somebody playing. */
const MOST_WAITING = 50;

// On globalThis: the proxy and the pages each load their own copy of this file.
const shared = globalThis as { letIn?: { emails: Set<string>; until: number } };
const forget = () => void delete shared.letIn;

const tidy = (email: string) => email.trim().toLowerCase();

async function letIn(): Promise<Set<string>> {
  const known = shared.letIn;
  if (known && known.until > Date.now()) return known.emails;
  const rows = await db.select({ email: people.email }).from(people).where(isNotNull(people.letInAt));
  const emails = new Set(rows.map((r) => r.email));
  shared.letIn = { emails, until: Date.now() + KEEP_MS };
  return emails;
}

export async function mayUseApp(email: string | null | undefined): Promise<boolean> {
  if (isEmailAllowed(email)) return true;
  return !!email && (await letIn()).has(tidy(email));
}

/** Someone with a working account who isn't let in: the owner sees them in Settings. */
export async function askToBeLetIn(email: string | null | undefined): Promise<void> {
  if (!email) return;
  const [{ waiting }] = await db.select({ waiting: count() }).from(people).where(isNull(people.letInAt));
  if (waiting < MOST_WAITING) await db.insert(people).values({ email: tidy(email) }).onConflictDoNothing();
}

/** For the owner: a line on Home while anyone waits for an answer. */
export async function waitingTodo() {
  const [{ waiting }] = await db.select({ waiting: count() }).from(people).where(isNull(people.letInAt));
  if (!waiting) return null;
  return {
    id: "people-waiting",
    text: waiting === 1 ? "Someone is asking to join" : `${waiting} people are asking to join`,
    href: "/settings?section=account&setting=people",
  };
}

/** Whether one person looks after this app for the others. */
export const hasOwner = () => parseAllowedEmails(process.env.ALLOWED_EMAILS).length > 0;

/** Only the owner, and only where there is a list to add to. */
export const managesPeople = (email: string | null | undefined) =>
  hasOwner() && isOwner(email);

export type Person = {
  email: string;
  state: "waiting" | "in";
  /** Has opened the app at least once. */
  joined: boolean;
  /** Named in ALLOWED_EMAILS, so only taken out there. */
  fixed: boolean;
};

export async function listPeople(): Promise<Person[]> {
  const [rows, accounts] = await Promise.all([
    db.select().from(people).orderBy(people.createdAt),
    db.select({ email: sql<string>`lower(${profiles.email})` }).from(profiles).where(and(isNull(profiles.sampleOf), isNotNull(profiles.email))),
  ]);
  const joined = new Set(accounts.map((a) => a.email));
  const [, ...fixed] = parseAllowedEmails(process.env.ALLOWED_EMAILS);
  return [
    ...fixed.map((email) => ({ email, state: "in" as const, joined: joined.has(email), fixed: true })),
    ...rows
      .filter((r) => !isEmailAllowed(r.email))
      .map((r) => ({ email: r.email, state: r.letInAt ? ("in" as const) : ("waiting" as const), joined: joined.has(r.email), fixed: false })),
  ];
}

export async function letPersonIn(email: string): Promise<void> {
  await db
    .insert(people)
    .values({ email: tidy(email), letInAt: new Date() })
    .onConflictDoUpdate({ target: people.email, set: { letInAt: sql`coalesce(${people.letInAt}, now())` } });
  forget();
}

/** Shuts them out, or turns down someone waiting. What they kept in the app stays. */
export async function takePersonOut(email: string): Promise<void> {
  await db.delete(people).where(eq(people.email, tidy(email)));
  forget();
}
