import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { daysBetween } from "@/lib/days";
import { type Logged, together } from "./logged";

/** Less than this in a day is opening something, not reading it. */
const A_DAY_SECONDS = 60;
/** Someone who began last week isn't measured over the weeks before, but one good day isn't a habit. */
const FEWEST_DAYS = 14;

type Asked = { from: string; to: string; timezone: string; logged?: Logged };

/**
 * How steadily someone reads and studies from one day to another: days a week,
 * minutes on such a day, and the share of their flashcards that isn't overdue.
 * Minutes are null for someone who never did, and 0 for someone who stopped:
 * leaving a figure out would rank them higher for it.
 */
export async function getStudyHabit(userId: string, { from, to, timezone, logged }: Asked) {
  const [measured, [cards]] = await Promise.all([
    // From the very first day, which says since when to look.
    db.execute<{ day: string; seconds: number }>(sql`
      with spent as (
        select day, active_seconds as seconds from app.reading_sessions where user_id = ${userId}
        union all
        select (reviewed_at at time zone ${timezone})::date, coalesce(duration_seconds, 0) from app.flashcard_reviews where user_id = ${userId}
        union all
        select (completed_at at time zone ${timezone})::date, coalesce(duration_seconds, 0) from app.quiz_attempts where user_id = ${userId}
      )
      select day::text as day, sum(seconds)::int as seconds from spent group by day`),
    db.execute<{ total: number; late: number }>(sql`
      select count(*)::int as total, count(*) filter (where due_date < now() - interval '1 day')::int as late
      from app.directory_flashcards where user_id = ${userId}`),
  ]);
  const spent = [...together(new Map(measured.map((m) => [m.day, m.seconds])), logged)].filter(([day, s]) => s >= A_DAY_SECONDS && day <= to);
  const first = spent.reduce((least, [day]) => (day < least ? day : least), to);
  const lately = spent.filter(([day]) => day >= from);
  const over = Math.min(daysBetween(from, to) + 1, Math.max(FEWEST_DAYS, daysBetween(first, to) + 1));
  const seconds = lately.reduce((sum, [, s]) => sum + s, 0);
  return {
    days: Math.round((lately.length / over) * 70) / 10,
    minutes: lately.length ? Math.round(seconds / lately.length / 60) : spent.length ? 0 : null,
    cards: cards.total ? 1 - cards.late / cards.total : null,
  };
}
