import { requireUser } from "@/lib/auth";
import { todayFor } from "@/lib/profile/timezone";
import { AllocationForm, loadInvestments, loadTypes } from "@/modules/money";

export const metadata = { title: "Allocation" };

export default async function AllocationPage() {
  const { user, sampleOf } = await requireUser();
  const data = await loadInvestments(user.id, await todayFor(user.id), 30);
  return <AllocationForm allocation={data.allocation} holdings={await loadTypes(data, Boolean(sampleOf))} />;
}
