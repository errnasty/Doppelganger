import { requireUser } from "@/lib/auth";
import { AppleHealthScreen, attempt, BodyProblem, loadAppleHealth } from "@/modules/body";

export const metadata = { title: "Apple Health" };

export default async function AppleHealthPage() {
  await requireUser();
  const { data, error } = await attempt(loadAppleHealth);
  return data ? <AppleHealthScreen {...data} /> : <BodyProblem message={error} />;
}
