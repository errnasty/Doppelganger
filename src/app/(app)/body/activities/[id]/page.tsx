import { requireUser } from "@/lib/auth";
import { Session } from "../../session";

export const metadata = { title: "Activity" };

export default async function ActivityPage({ params }: { params: Promise<{ id: string }> }) {
  await requireUser();
  return <Session of={{ activity: (await params).id }} />;
}
