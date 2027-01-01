import { requireUser } from "@/lib/auth";
import { listStopped, loadSkillForm, SkillForm } from "@/modules/home";

export const metadata = { title: "Add a skill" };

export default async function NewSkillPage() {
  const { user } = await requireUser();
  const [choices, stopped] = await Promise.all([loadSkillForm(user.id), listStopped(user.id)]);
  return <SkillForm skill={null} choices={choices} stopped={stopped} />;
}
