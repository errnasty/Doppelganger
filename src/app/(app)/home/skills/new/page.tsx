import { requireUser } from "@/lib/auth";
import { loadSkillForm, SkillForm } from "@/modules/home";

export const metadata = { title: "Add a skill" };

export default async function NewSkillPage() {
  const { user } = await requireUser();
  return <SkillForm skill={null} choices={await loadSkillForm(user.id)} />;
}
