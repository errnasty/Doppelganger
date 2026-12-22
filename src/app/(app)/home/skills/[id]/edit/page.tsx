import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { listSkills, loadSkillForm, SkillForm } from "@/modules/home";

export const metadata = { title: "Edit skill" };

export default async function EditSkillPage({ params }: { params: Promise<{ id: string }> }) {
  const { user } = await requireUser();
  const [{ id }, skills, choices] = await Promise.all([params, listSkills(user.id), loadSkillForm(user.id)]);
  const skill = skills.find((s) => s.id === id);
  if (!skill) notFound();
  return <SkillForm skill={skill} choices={choices} />;
}
