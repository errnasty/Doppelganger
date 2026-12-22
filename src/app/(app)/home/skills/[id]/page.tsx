import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { loadSkill, SkillScreen } from "@/modules/home";

export const metadata = { title: "Skill" };

export default async function SkillPage({ params }: { params: Promise<{ id: string }> }) {
  const { user } = await requireUser();
  const data = await loadSkill(user.id, (await params).id);
  if (!data) notFound();
  return <SkillScreen data={data} />;
}
