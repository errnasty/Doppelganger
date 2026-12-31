import { requireUser } from "@/lib/auth";
import { dayIn } from "@/lib/days";
import { getTimezone } from "@/lib/profile/timezone";
import { InvestmentsScreen, loadInvestments } from "@/modules/money";
import { range, type Query } from "../params";

export const metadata = { title: "Investments" };

export default async function InvestmentsPage({ searchParams }: { searchParams: Query }) {
  const { user, sampleOf } = await requireUser();
  const days = range((await searchParams).days);
  const timezone = await getTimezone(user.id);
  const today = dayIn(timezone);
  return (
    <InvestmentsScreen
      data={await loadInvestments(user.id, today, days)}
      days={days}
      today={today}
      timezone={timezone}
      owner={user.id}
      sampled={Boolean(sampleOf)}
    />
  );
}
