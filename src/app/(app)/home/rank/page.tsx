import { requireUser } from "@/lib/auth";
import { loadRank, RankScreen } from "@/modules/home";

export const metadata = { title: "World rank" };

export default async function RankPage() {
  const { user } = await requireUser();
  return <RankScreen data={await loadRank(user.id)} />;
}
