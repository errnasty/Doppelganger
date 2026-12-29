import { requireUser } from "@/lib/auth";
import { isDay } from "@/lib/days";
import { DayScreen, loadDay } from "@/modules/home";

export const metadata = { title: "Your day" };

export default async function DayPage({ searchParams }: { searchParams: Promise<{ day?: string }> }) {
  const { user } = await requireUser();
  const { day } = await searchParams;
  return <DayScreen data={await loadDay(user.id, day && isDay(day) ? day : null)} />;
}
