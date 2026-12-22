import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getDisplayName } from "@/lib/profile/store";
import { FirstRun, getSettings, loadSkillForm } from "@/modules/home";

export const metadata = { title: "Create your double" };

export default async function SetupPage() {
  const { user } = await requireUser();
  const [settings, name, choices] = await Promise.all([
    getSettings(user.id),
    getDisplayName(user.id),
    loadSkillForm(user.id),
  ]);
  if (settings.setUpAt) redirect("/home");
  return <FirstRun name={name} choices={choices} />;
}
