import { requireUser } from "@/lib/auth";
import { todayFor } from "@/lib/profile/timezone";
import { InsightsScreen, isStretch, listAccounts, loadInsights, periodOf } from "@/modules/money";
import { day, type Query } from "../params";

export const metadata = { title: "Insights" };

export default async function InsightsPage({ searchParams }: { searchParams: Query }) {
  const { user } = await requireUser();
  const [q, today] = await Promise.all([searchParams, todayFor(user.id)]);
  const at = day(q.at);
  const period = periodOf(isStretch(q.by) ? q.by : "month", at && at < today ? at : today);
  const [data, accounts] = await Promise.all([loadInsights(user.id, period, today), listAccounts(user.id)]);
  return <InsightsScreen data={data} today={today} hasAccounts={accounts.length > 0} />;
}
