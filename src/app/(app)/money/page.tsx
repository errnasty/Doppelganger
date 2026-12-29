import { requireUser } from "@/lib/auth";
import { todayFor } from "@/lib/profile/timezone";
import { forwardingAddress, getAlerts, getBrokers, getSettings, loadOverview, OverviewScreen } from "@/modules/money";
import { range, type Query } from "./params";

export const metadata = { title: "Money" };

export default async function MoneyPage({ searchParams }: { searchParams: Query }) {
  const { user } = await requireUser();
  const days = range((await searchParams).days);
  const today = await todayFor(user.id);
  const [data, settings, alerts, brokers] = await Promise.all([
    loadOverview(user.id, today, days),
    getSettings(user.id),
    getAlerts(user.id),
    getBrokers(user.id),
  ]);
  const step = (id: string, done: boolean) =>
    done ? ("done" as const) : settings.skipped.includes(id) ? ("skipped" as const) : ("todo" as const);
  return (
    <OverviewScreen
      data={data}
      days={days}
      today={today}
      setup={{
        accounts: step("accounts", data.accounts.length > 0),
        import: step("import", data.review > 0 || data.months.some((m) => m.into || m.out || m.given)),
        alerts: forwardingAddress("x") ? step("alerts", !!alerts?.lastReceivedAt) : "unavailable",
        broker: step("broker", brokers.connected),
      }}
    />
  );
}
