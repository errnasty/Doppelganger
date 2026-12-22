import { requireUser } from "@/lib/auth";
import { loadWeek, WeekScreen } from "@/modules/home";

export default async function WeekPage() {
  const { user } = await requireUser();
  return <WeekScreen data={await loadWeek(user.id)} />;
}
