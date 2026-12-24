import { requireUser } from "@/lib/auth";
import { Session } from "../../session";

export const metadata = { title: "Workout" };

export default async function WorkoutPage({ params }: { params: Promise<{ id: string }> }) {
  await requireUser();
  return <Session of={{ workout: (await params).id }} />;
}
