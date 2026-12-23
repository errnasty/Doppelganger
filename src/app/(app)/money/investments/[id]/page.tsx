import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { dayIn } from "@/lib/days";
import { getTimezone } from "@/lib/profile/timezone";
import { HoldingScreen, isSpan, loadHolding } from "@/modules/money";
import { uuid } from "../../params";

export const metadata = { title: "Holding" };

/** The address is the account's ID and IBKR's own number for the holding. */
export default async function HoldingPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ span?: string | string[] }>;
}) {
  const { user, sampleOf } = await requireUser();
  const [account, external] = (await params).id.split("_");
  if (!uuid(account) || !external) notFound();
  const [holding, timezone, { span }] = await Promise.all([loadHolding(user.id, account, external), getTimezone(user.id), searchParams]);
  if (!holding) notFound();
  return <HoldingScreen holding={holding} market={sampleOf ? undefined : { span: isSpan(span) ? span : "1y", today: dayIn(timezone), timezone }} />;
}
