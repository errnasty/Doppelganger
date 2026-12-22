import { requireUser } from "@/lib/auth";
import { isDay } from "@/lib/days";
import { CheckinScreen, loadCheckin, pushPublicKey } from "@/modules/home";

export const metadata = { title: "Check in" };

export default async function CheckinPage({ searchParams }: { searchParams: Promise<{ day?: string | string[] }> }) {
  const { user } = await requireUser();
  const { day } = await searchParams;
  const data = await loadCheckin(user.id, typeof day === "string" && isDay(day) ? day : null);
  // Keyed by day: what was typed for one day must not follow to the next.
  return <CheckinScreen key={data.day} data={data} canRemind={pushPublicKey() !== null} />;
}
