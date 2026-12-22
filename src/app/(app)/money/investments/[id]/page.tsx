import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { HoldingScreen, loadHolding } from "@/modules/money";
import { uuid } from "../../params";

export const metadata = { title: "Holding" };

/** The address is the account's ID and IBKR's own number for the holding. */
export default async function HoldingPage({ params }: { params: Promise<{ id: string }> }) {
  const { user } = await requireUser();
  const [account, external] = (await params).id.split("_");
  if (!uuid(account) || !external) notFound();
  const holding = await loadHolding(user.id, account, external);
  if (!holding) notFound();
  return <HoldingScreen holding={holding} />;
}
