import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { addDays, daysBetween } from "@/lib/days";

/** Less than this in a day is opening something, not reading it. */
const A_DAY_SECONDS = 60;

/**
 * How steadily someone reads and studies from one day to another: days a week,
 * minutes on such a day, and the share of their flashcards that isn't overdue.
 */
export async function getStudyHabit(userId: string, { from, to, timezone }: { from: string; to: string; timezone: string }) {
  const midnight = (day: string) => sql`(${day}::date::timestamp at time zone ${timezone})`;
  const [since, until] = [midnight(from), midnight(addDays(to, 1))];
  const [[time], [cards]] = await Promise.all([
    db.execute<{ days: number; seconds: number }>(sql`
      with spent as (
        select day, active_seconds as seconds from app.reading_sessions
        where user_id = ${userId} and day between ${from} and ${to}
        union all
        select (reviewed_at at time zone ${timezone})::date, coalesce(duration_seconds, 0) from app.flashcard_reviews
        where user_id = ${userId} and reviewed_at >= ${since} and reviewed_at < ${until}
        union all
        select (completed_at at time zone ${timezone})::date, coalesce(duration_seconds, 0) from app.quiz_attempts
        where user_id = ${userId} and completed_at >= ${since} and completed_at < ${until}
      ), days as (
        select sum(seconds) as seconds from spent group by day having sum(seconds) >= ${A_DAY_SECONDS}
      )
      select count(*)::int as days, coalesce(sum(seconds), 0)::int as seconds from days`),
    db.execute<{ total: number; late: number }>(sql`
      select count(*)::int as total, count(*) filter (where due_date < now() - interval '1 day')::int as late
      from app.directory_flashcards where user_id = ${userId}`),
  ]);
  return {
    days: Math.round((time.days / (daysBetween(from, to) + 1)) * 70) / 10,
    minutes: time.days ? Math.round(time.seconds / time.days / 60) : null,
    cards: cards.total ? 1 - cards.late / cards.total : null,
  };
}
