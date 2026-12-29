import { requireUser } from "@/lib/auth";
import { loadYear, YearScreen } from "@/modules/home";

export const metadata = { title: "Your year" };

export default async function YearPage({ searchParams }: { searchParams: Promise<{ of?: string }> }) {
  const { user } = await requireUser();
  const { of } = await searchParams;
  return <YearScreen data={await loadYear(user.id, Number(of) || null)} />;
}
