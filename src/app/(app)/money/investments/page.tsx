import { requireUser } from "@/lib/auth";
import { todayFor } from "@/lib/profile/timezone";
import { InvestmentsScreen, loadInvestments } from "@/modules/money";
import { range, type Query } from "../params";

export const metadata = { title: "Investments" };

export default async function InvestmentsPage({ searchParams }: { searchParams: Query }) {
  const { user } = await requireUser();
  const days = range((await searchParams).days);
  const today = await todayFor(user.id);
  return <InvestmentsScreen data={await loadInvestments(user.id, today, days)} days={days} today={today} />;
}
