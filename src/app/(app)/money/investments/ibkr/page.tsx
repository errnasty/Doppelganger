import { requireUser } from "@/lib/auth";
import { dayIn } from "@/lib/days";
import { getTimezone } from "@/lib/profile/timezone";
import { getBrokers, IbkrConnect } from "@/modules/money";

export const metadata = { title: "Connect IBKR" };

export default async function ConnectIbkrPage() {
  const { user } = await requireUser();
  const [{ ibkr }, timezone] = await Promise.all([getBrokers(user.id), getTimezone(user.id)]);
  return <IbkrConnect queryId={ibkr?.queryId ?? null} today={dayIn(timezone)} />;
}
