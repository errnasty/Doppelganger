import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { aiSpend } from "@/lib/db/schema";
import type { Charge, Use } from "./spend";

export async function addSpend(use: Use, { cost, input, output }: Charge, questions: number, at = new Date()): Promise<void> {
  const hour = new Date(Math.floor(at.getTime() / 3_600_000) * 3_600_000);
  const plus = (column: "questions" | "input_tokens" | "output_tokens" | "cost") =>
    sql`${sql.raw(`ai_spend.${column} + excluded.${column}`)}`;
  await db
    .insert(aiSpend)
    .values({ hour, use, questions, inputTokens: input, outputTokens: output, cost })
    .onConflictDoUpdate({
      target: [aiSpend.hour, aiSpend.use],
      set: { questions: plus("questions"), inputTokens: plus("input_tokens"), outputTokens: plus("output_tokens"), cost: plus("cost") },
    });
}

export type SpendDay = { day: string; cost: number };
export type Spending = {
  /** Oldest first, from the first day anything was written down, at most `days` of them. */
  days: SpendDay[];
  uses: Record<Use, number>;
  /** An average question, with the small jobs around it. Null before the first. */
  question: { cost: number; input: number; output: number; count: number } | null;
};

/** The last `days` days, as they begin and end in `timeZone`. */
export async function loadSpending(timeZone: string, days = 30): Promise<Spending> {
  const day = sql<string>`to_char(d.day, 'YYYY-MM-DD')`;
  const from = sql`(date_trunc('day', now() at time zone ${timeZone}) - make_interval(days => ${days - 1}::int))`;
  const local = sql`(s.hour at time zone ${timeZone})`;
  const [perDay, perUse] = await Promise.all([
    db.execute<{ day: string; cost: number }>(sql`
      with kept as (select date_trunc('day', ${local}) as day, s.cost from ai_spend s where ${local} >= ${from})
      select ${day} as day, coalesce(sum(kept.cost), 0)::float8 as cost
      from generate_series((select min(kept.day) from kept), date_trunc('day', now() at time zone ${timeZone}), interval '1 day') as d(day)
      left join kept on kept.day = d.day group by d.day order by d.day`),
    db.execute<{ use: Use; cost: number; questions: number; input: number; output: number }>(sql`
      select s.use, sum(s.cost)::float8 as cost, sum(s.questions)::int as questions,
        sum(s.input_tokens)::float8 as input, sum(s.output_tokens)::float8 as output
      from ai_spend s where ${local} >= ${from} group by s.use`),
  ]);
  const uses = { ask: 0, brief: 0, other: 0 };
  for (const u of perUse) uses[u.use] = u.cost;
  const ask = perUse.find((u) => u.use === "ask");
  const count = ask?.questions ?? 0;
  return {
    days: perDay.map(({ day, cost }) => ({ day, cost })),
    uses,
    question: ask && count ? { cost: ask.cost / count, input: ask.input / count, output: ask.output / count, count } : null,
  };
}
