import { requireUser } from "@/lib/auth";
import { loadPlanChats, PlanChatsScreen } from "@/modules/body";

export const metadata = { title: "Earlier training chats" };

export default async function PlanChatsPage() {
  await requireUser();
  return <PlanChatsScreen {...await loadPlanChats()} />;
}
