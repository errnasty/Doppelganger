import { requireUser } from "@/lib/auth";
import { getDisplayName } from "@/lib/profile/store";
import { HomeScreen } from "@/modules/home";
import { getMindWeek } from "@/modules/mind";

export default async function HomePage() {
  const { user } = await requireUser();
  const [name, mind] = await Promise.all([
    getDisplayName(user.id).catch(() => null),
    // Home still opens if Mind's numbers can't be read; they are left out.
    getMindWeek(user.id).catch((err) => {
      console.error("home: Mind's week failed to load:", err);
      return null;
    }),
  ]);
  return <HomeScreen name={name} mind={mind} />;
}
