import { requireUser } from "@/lib/auth";
import { loadSkillForm, SkillForm } from "@/modules/home";

export default async function NewSkillPage() {
  const { user } = await requireUser();
  return <SkillForm skill={null} choices={await loadSkillForm(user.id)} />;
}
