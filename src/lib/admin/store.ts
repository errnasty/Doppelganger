import "server-only";
import { and, desc, gte, isNotNull, isNull, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { people, profiles, visits } from "@/lib/db/schema";
import { addDays, dayIn } from "@/lib/days";
import { isOwner } from "@/lib/allowed-emails";
import { listPeople } from "@/lib/people/list";
import { problems } from "@/lib/problems/db";
import { SEEN_WEEKS } from "./status";

/** Everyone let in besides the owner, with the account they signed in to, if they have. */
export async function everyoneElse(): Promise<{ email: string; name: string; userId: string | null; invitedOn: string | null; joinedOn: string | null }[]> {
  const [listed, accounts, invited] = await Promise.all([
    listPeople(),
    db
      .select({ id: profiles.id, email: sql<string>`lower(${profiles.email})`, name: profiles.displayName, createdAt: profiles.createdAt })
      .from(profiles)
      .where(and(isNull(profiles.sampleOf), isNotNull(profiles.email))),
    db.select({ email: people.email, at: people.letInAt }).from(people).where(isNotNull(people.letInAt)),
  ]);
  return listed
    .filter((p) => p.state === "in" && !isOwner(p.email))
    .map(({ email }) => {
      const account = accounts.find((a) => a.email === email);
      const at = invited.find((i) => i.email === email)?.at;
      return { email, name: account?.name?.trim() || email, userId: account?.id ?? null, invitedOn: at ? dayIn("UTC", at) : null, joinedOn: account ? dayIn("UTC", account.createdAt) : null };
    });
}

export const visitsSince = (thisWeek: string) =>
  db.select().from(visits).where(gte(visits.week, addDays(thisWeek, -7 * (SEEN_WEEKS - 1))));

/** Each person's errors, counted. */
export async function errorCounts(): Promise<Map<string, { week: number; month: number }>> {
  const rows = await db
    .select({ userId: problems.userId, month: sql<number>`count(*)::int`, week: sql<number>`(count(*) filter (where ${problems.at} > now() - interval '7 days'))::int` })
    .from(problems)
    .where(isNotNull(problems.userId))
    .groupBy(problems.userId);
  return new Map(rows.map(({ userId, ...n }) => [userId!, n]));
}

export type Failing = { place: string; times: number; people: number; day: string };

/** What failed most, by the part of the app that did. The messages stay with whoever saw them. */
export const failingMost = (timezone: string, most = 8): Promise<Failing[]> =>
  db
    .select({
      place: problems.place,
      times: sql<number>`count(*)::int`,
      people: sql<number>`count(distinct ${problems.userId})::int`,
      day: sql<string>`(max(${problems.at}) at time zone ${timezone})::date::text`,
    })
    .from(problems)
    .groupBy(problems.place)
    .orderBy(desc(sql`count(*)`), problems.place)
    .limit(most);

export async function errorsThisWeek(): Promise<number> {
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(problems).where(gte(problems.at, sql`now() - interval '7 days'`));
  return n;
}
